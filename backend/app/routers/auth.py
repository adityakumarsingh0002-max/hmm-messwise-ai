from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Membership, Profile
from ..security import (
    check_rate_limit,
    create_access_token,
    get_current_user,
    hash_password,
    log_audit,
    require_roles,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=120)
    hostel_block: str = Field(default="Block A", max_length=50)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class UserRoleUpdateRequest(BaseModel):
    role: str = Field(..., pattern="^(student|manager|kitchen)$")
    is_active: Optional[bool] = None


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_student(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, max_requests=20, window_seconds=60)
    email = payload.email.strip().lower()
    if "@" not in email:
        raise HTTPException(status_code=400, detail="Valid email address is required")

    if db.query(Profile).filter(Profile.email == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists")

    # Security: Self-registration always assigns 'student' role; never trust client-supplied privileged roles.
    user = Profile(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role="student",
        hostel_block=payload.hostel_block.strip(),
    )
    db.add(user)
    db.flush()
    db.add(Membership(profile_id=user.id, mess_code="MAIN-MESS", dietary_preference="veg", status="active"))
    db.commit()
    db.refresh(user)

    log_audit(db, user, "REGISTER", "profiles", f"Registered student {email}")
    token = create_access_token(user.id, user.role, user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role,
            "hostel_block": user.hostel_block,
        },
    }


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, max_requests=30, window_seconds=60)
    email = payload.email.strip().lower()
    user = db.query(Profile).filter(Profile.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated")

    token = create_access_token(user.id, user.role, user.email)
    log_audit(db, user, "LOGIN", "auth", f"User logged in ({user.role})")
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role,
            "hostel_block": user.hostel_block,
        },
    }


@router.get("/me")
def get_me(current_user: Profile = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "role": current_user.role,
        "hostel_block": current_user.hostel_block,
    }


@router.get("/users")
def list_users(
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    users = db.query(Profile).order_by(Profile.id.asc()).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role,
            "hostel_block": u.hostel_block,
            "is_active": u.is_active,
            "created_at": u.created_at.isoformat(),
        }
        for u in users
    ]


@router.patch("/users/{user_id}")
def update_user_role(
    user_id: int,
    payload: UserRoleUpdateRequest,
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    user = db.query(Profile).filter(Profile.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active
    db.commit()
    log_audit(db, current_user, "UPDATE_USER_ROLE", "profiles", f"Updated user {user.email} role={user.role}")
    return {"message": "User updated", "id": user.id, "role": user.role, "is_active": user.is_active}

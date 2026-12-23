from datetime import date, datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    Announcement,
    EligiblePopulation,
    FeedbackAggregate,
    IntentionAggregate,
    MealIntention,
    Menu,
    Profile,
)
from ..security import get_current_user, log_audit, require_roles

router = APIRouter(prefix="/api/student", tags=["Student"])


class IntentionRequest(BaseModel):
    meal_date: date
    session_code: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    intention: str = Field(..., pattern="^(eating|skipping)$")
    dining_mode: str = Field(default="onsite", pattern="^(onsite|takeaway)$")


class FeedbackRequest(BaseModel):
    meal_date: date
    session_code: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    quality_rating: int = Field(..., ge=1, le=5)
    quantity_rating: int = Field(..., ge=1, le=5)
    menu_rating: int = Field(..., ge=1, le=5)


def _recompute_intention_aggregate(db: Session, meal_date: date, session_code: str) -> None:
    rows = (
        db.query(MealIntention)
        .filter(MealIntention.meal_date == meal_date, MealIntention.session_code == session_code)
        .all()
    )
    pop_row = db.query(EligiblePopulation).order_by(EligiblePopulation.effective_date.desc()).first()
    pop = pop_row.total_students if pop_row else 128

    total = len(rows)
    eating = sum(1 for r in rows if r.intention == "eating")
    skipping = sum(1 for r in rows if r.intention == "skipping")
    onsite = sum(1 for r in rows if r.intention == "eating" and r.dining_mode == "onsite")
    takeaway = sum(1 for r in rows if r.intention == "eating" and r.dining_mode == "takeaway")

    agg = (
        db.query(IntentionAggregate)
        .filter(IntentionAggregate.meal_date == meal_date, IntentionAggregate.session_code == session_code)
        .first()
    )
    if not agg:
        agg = IntentionAggregate(meal_date=meal_date, session_code=session_code)
        db.add(agg)

    agg.total_declarations = total
    agg.eating_count = eating
    agg.skipping_count = skipping
    agg.onsite_count = onsite
    agg.takeaway_count = takeaway
    agg.participation_rate = round((total / max(1, pop)) * 100.0, 2)
    agg.computed_at = datetime.utcnow()
    db.commit()


@router.get("/menus")
def get_published_menus(
    start_date: Optional[date] = Query(default=None),
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target_start = start_date or date.today()
    menus = (
        db.query(Menu)
        .filter(Menu.is_published == True, Menu.meal_date >= target_start)
        .order_by(Menu.meal_date.asc(), Menu.id.asc())
        .all()
    )
    # Only attach the current student's own intention (never other students')
    my_intentions = (
        db.query(MealIntention)
        .filter(MealIntention.student_id == current_user.id, MealIntention.meal_date >= target_start)
        .all()
    )
    intent_map = {(i.meal_date, i.session_code): i for i in my_intentions}

    result = []
    now = datetime.now()
    for m in menus:
        mine = intent_map.get((m.meal_date, m.session_code))
        is_locked = now > m.declaration_deadline
        result.append({
            "id": m.id,
            "meal_date": m.meal_date.isoformat(),
            "session_code": m.session_code,
            "menu_category": m.menu_category,
            "declaration_deadline": m.declaration_deadline.isoformat(),
            "is_locked": is_locked,
            "items": [
                {"id": it.id, "item_name": it.item_name, "dietary_type": it.dietary_type, "calories_approx": it.calories_approx}
                for it in m.items
            ],
            "my_intention": {
                "intention": mine.intention,
                "dining_mode": mine.dining_mode,
                "updated_at": mine.updated_at.isoformat(),
            } if mine else None,
        })
    return result


@router.get("/intentions")
def get_my_intentions(
    current_user: Profile = Depends(require_roles(["student", "manager"])),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(MealIntention)
        .filter(MealIntention.student_id == current_user.id)
        .order_by(MealIntention.meal_date.desc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": r.id,
            "meal_date": r.meal_date.isoformat(),
            "session_code": r.session_code,
            "intention": r.intention,
            "dining_mode": r.dining_mode,
            "updated_at": r.updated_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/intentions")
def submit_or_update_intention(
    payload: IntentionRequest,
    current_user: Profile = Depends(require_roles(["student", "manager"])),
    db: Session = Depends(get_db),
):
    menu = (
        db.query(Menu)
        .filter(Menu.meal_date == payload.meal_date, Menu.session_code == payload.session_code, Menu.is_published == True)
        .first()
    )
    if menu and datetime.now() > menu.declaration_deadline:
        raise HTTPException(
            status_code=400,
            detail=f"Declaration deadline ({menu.declaration_deadline.strftime('%Y-%m-%d %H:%M')}) has passed for this meal.",
        )

    existing = (
        db.query(MealIntention)
        .filter(
            MealIntention.student_id == current_user.id,
            MealIntention.meal_date == payload.meal_date,
            MealIntention.session_code == payload.session_code,
        )
        .first()
    )
    if existing:
        existing.intention = payload.intention
        existing.dining_mode = payload.dining_mode if payload.intention == "eating" else "onsite"
        existing.updated_at = datetime.utcnow()
        action = "UPDATE_INTENTION"
    else:
        existing = MealIntention(
            student_id=current_user.id,
            meal_date=payload.meal_date,
            session_code=payload.session_code,
            intention=payload.intention,
            dining_mode=payload.dining_mode if payload.intention == "eating" else "onsite",
        )
        db.add(existing)
        action = "CREATE_INTENTION"

    db.commit()
    db.refresh(existing)
    _recompute_intention_aggregate(db, payload.meal_date, payload.session_code)
    log_audit(db, current_user, action, "meal_intentions", f"{payload.meal_date} {payload.session_code}: {payload.intention}")

    return {
        "message": "Meal intention saved successfully",
        "id": existing.id,
        "meal_date": existing.meal_date.isoformat(),
        "session_code": existing.session_code,
        "intention": existing.intention,
        "dining_mode": existing.dining_mode,
        "updated_at": existing.updated_at.isoformat(),
    }


@router.post("/feedback")
def submit_feedback(
    payload: FeedbackRequest,
    current_user: Profile = Depends(require_roles(["student", "manager"])),
    db: Session = Depends(get_db),
):
    agg = (
        db.query(FeedbackAggregate)
        .filter(FeedbackAggregate.meal_date == payload.meal_date, FeedbackAggregate.session_code == payload.session_code)
        .first()
    )
    overall = round((payload.quality_rating + payload.quantity_rating + payload.menu_rating) / 3.0, 2)
    if not agg:
        agg = FeedbackAggregate(
            meal_date=payload.meal_date,
            session_code=payload.session_code,
            quality_avg=float(payload.quality_rating),
            quantity_avg=float(payload.quantity_rating),
            menu_avg=float(payload.menu_rating),
            overall_avg=overall,
            response_count=1,
        )
        db.add(agg)
    else:
        n = agg.response_count
        agg.quality_avg = round((agg.quality_avg * n + payload.quality_rating) / (n + 1), 2)
        agg.quantity_avg = round((agg.quantity_avg * n + payload.quantity_rating) / (n + 1), 2)
        agg.menu_avg = round((agg.menu_avg * n + payload.menu_rating) / (n + 1), 2)
        agg.overall_avg = round((agg.quality_avg + agg.quantity_avg + agg.menu_avg) / 3.0, 2)
        agg.response_count = n + 1

    db.commit()
    return {"message": "Thank you! Your anonymous aggregate feedback has been recorded."}


@router.get("/announcements")
def get_announcements(
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(Announcement).order_by(Announcement.published_at.desc()).limit(20).all()
    return [
        {
            "id": a.id,
            "title": a.title,
            "message": a.message,
            "priority": a.priority,
            "published_at": a.published_at.isoformat(),
        }
        for a in rows
    ]

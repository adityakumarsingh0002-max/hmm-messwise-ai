from datetime import date, datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Menu, PreparationLog, PreparationPlan, Profile, Recipe
from ..security import log_audit, require_roles

router = APIRouter(prefix="/api/kitchen", tags=["Kitchen"])


class KitchenStatusUpdate(BaseModel):
    meal_date: date
    session_code: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    status: str = Field(..., pattern="^(approved|in_progress|completed)$")


class ActualPreparedLog(BaseModel):
    meal_date: date
    session_code: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    actual_prepared_qty: int = Field(..., ge=0, le=10000)


@router.get("/dashboard")
def get_kitchen_dashboard(
    target_date: Optional[date] = Query(default=None),
    current_user: Profile = Depends(require_roles(["kitchen", "manager"])),
    db: Session = Depends(get_db),
):
    d = target_date or date.today()
    menus = db.query(Menu).filter(Menu.meal_date == d, Menu.is_published == True).all()
    menu_map = {m.session_code: m for m in menus}

    plans = db.query(PreparationPlan).filter(PreparationPlan.meal_date == d).all()
    plan_map = {p.session_code: p for p in plans}

    recipes = db.query(Recipe).all()
    recipe_map = {r.session_code: r for r in recipes}

    cards = []
    for sess in ("breakfast", "lunch", "snacks", "dinner"):
        menu = menu_map.get(sess)
        plan = plan_map.get(sess)
        recipe = recipe_map.get(sess)

        # Fallback sensible defaults if manager hasn't approved yet
        approved_qty = plan.approved_quantity if plan else 0
        buffer_qty = plan.buffer_quantity if plan else 0
        expected_onsite = plan.expected_onsite if plan else 0
        expected_takeaway = plan.expected_takeaway if plan else 0
        total_expected = expected_onsite + expected_takeaway

        latest_log = None
        if plan:
            latest_log = (
                db.query(PreparationLog)
                .filter(PreparationLog.plan_id == plan.id)
                .order_by(PreparationLog.logged_at.desc())
                .first()
            )

        ingredients_req = []
        if recipe and approved_qty > 0:
            scale = approved_qty / float(recipe.base_servings or 100)
            for ri in recipe.ingredients:
                ingredients_req.append({
                    "name": ri.ingredient.name,
                    "required_qty": round(ri.qty_per_100_servings * scale, 2),
                    "unit": ri.ingredient.unit,
                })

        cards.append({
            "session_code": sess,
            "meal_name": sess.capitalize(),
            "menu_items": [it.item_name for it in menu.items] if menu else [],
            "expected_onsite": expected_onsite,
            "expected_takeaway": expected_takeaway,
            "total_expected_demand": total_expected,
            "recommended_preparation": approved_qty,
            "buffer_quantity": buffer_qty,
            "status": plan.status if plan else "awaiting_approval",
            "actual_prepared_qty": latest_log.actual_prepared_qty if latest_log else None,
            "ingredients_required": ingredients_req,
        })

    return {"date": d.isoformat(), "sessions": cards}


@router.post("/status")
def update_preparation_status(
    payload: KitchenStatusUpdate,
    current_user: Profile = Depends(require_roles(["kitchen", "manager"])),
    db: Session = Depends(get_db),
):
    plan = (
        db.query(PreparationPlan)
        .filter(PreparationPlan.meal_date == payload.meal_date, PreparationPlan.session_code == payload.session_code)
        .first()
    )
    if not plan:
        raise HTTPException(status_code=404, detail="No approved preparation plan found for this meal session")
    plan.status = payload.status
    db.commit()
    log_audit(db, current_user, "KITCHEN_STATUS", "preparation_plans", f"{payload.meal_date} {payload.session_code} -> {payload.status}")
    return {"message": f"Preparation status updated to {payload.status}", "status": plan.status}


@router.post("/actual-prepared")
def log_actual_prepared(
    payload: ActualPreparedLog,
    current_user: Profile = Depends(require_roles(["kitchen", "manager"])),
    db: Session = Depends(get_db),
):
    plan = (
        db.query(PreparationPlan)
        .filter(PreparationPlan.meal_date == payload.meal_date, PreparationPlan.session_code == payload.session_code)
        .first()
    )
    if not plan:
        raise HTTPException(status_code=404, detail="No approved preparation plan found for this meal session")

    entry = PreparationLog(
        plan_id=plan.id,
        actual_prepared_qty=payload.actual_prepared_qty,
        logged_by=current_user.id,
    )
    db.add(entry)
    db.commit()
    log_audit(db, current_user, "LOG_ACTUAL_PREPARED", "preparation_logs", f"{payload.meal_date} {payload.session_code}: {payload.actual_prepared_qty}")
    return {"message": "Actual prepared quantity logged", "actual_prepared_qty": payload.actual_prepared_qty}

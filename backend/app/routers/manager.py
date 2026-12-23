from datetime import date, datetime, timedelta
import csv
import io
import json
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..ml.forecaster import generate_forecast_for_session, train_and_evaluate_models
from ..models import (
    Announcement,
    AttendanceTotal,
    AuditLog,
    EligiblePopulation,
    FeedbackAggregate,
    FoodOutcome,
    Forecast,
    IntentionAggregate,
    Menu,
    MenuItem,
    ModelVersion,
    PreparationPlan,
    Profile,
)
from ..security import log_audit, require_roles

router = APIRouter(prefix="/api/manager", tags=["Manager"])


class PopulationUpdate(BaseModel):
    total_students: int = Field(..., ge=10, le=10000)
    notes: str = Field(default="", max_length=300)


class MenuItemInput(BaseModel):
    item_name: str = Field(..., min_length=2, max_length=120)
    dietary_type: str = Field(default="veg", pattern="^(veg|non_veg|vegan)$")
    calories_approx: int = Field(default=250, ge=0, le=3000)


class MenuUpsertRequest(BaseModel):
    meal_date: date
    session_code: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    menu_category: str = Field(default="regular", pattern="^(regular|special|light|festive)$")
    declaration_deadline: datetime
    is_published: bool = True
    items: List[MenuItemInput] = Field(..., min_length=1)


class ForecastRequest(BaseModel):
    meal_date: date
    session_code: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    is_holiday: bool = False
    is_exam_period: bool = False
    is_special_event: bool = False


class ApprovePlanRequest(BaseModel):
    forecast_id: Optional[int] = None
    meal_date: date
    session_code: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    approved_quantity: int = Field(..., ge=0, le=10000)
    buffer_quantity: int = Field(..., ge=0, le=2000)
    expected_onsite: int = Field(..., ge=0, le=10000)
    expected_takeaway: int = Field(..., ge=0, le=10000)


class FoodOutcomeRequest(BaseModel):
    meal_date: date
    session_code: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    food_prepared: int = Field(..., ge=0, le=10000)
    food_served: int = Field(..., ge=0, le=10000)
    actual_onsite: Optional[int] = Field(default=None, ge=0)
    actual_takeaway: Optional[int] = Field(default=None, ge=0)
    food_wasted: int = Field(default=0, ge=0, le=10000)
    food_shortage: int = Field(default=0, ge=0, le=10000)
    reason: str = Field(default="", max_length=300)


class AnnouncementRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    message: str = Field(..., min_length=5, max_length=1000)
    priority: str = Field(default="normal", pattern="^(normal|important|urgent)$")


@router.get("/dashboard")
def get_manager_dashboard(
    target_date: Optional[date] = Query(default=None),
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    d = target_date or date.today()
    pop_row = db.query(EligiblePopulation).order_by(EligiblePopulation.effective_date.desc()).first()
    eligible_pop = pop_row.total_students if pop_row else 128

    aggs = db.query(IntentionAggregate).filter(IntentionAggregate.meal_date == d).all()
    agg_map = {a.session_code: a for a in aggs}

    forecasts = db.query(Forecast).filter(Forecast.meal_date == d).order_by(Forecast.id.desc()).all()
    fc_map = {}
    for f in forecasts:
        if f.session_code not in fc_map:
            fc_map[f.session_code] = f

    plans = db.query(PreparationPlan).filter(PreparationPlan.meal_date == d).all()
    plan_map = {p.session_code: p for p in plans}

    recent_outcomes = (
        db.query(FoodOutcome)
        .order_by(FoodOutcome.meal_date.desc(), FoodOutcome.id.desc())
        .limit(28)
        .all()
    )
    total_surplus = sum(o.remaining_food for o in recent_outcomes)
    total_shortage = sum(o.food_shortage for o in recent_outcomes)
    total_wasted = sum(o.food_wasted for o in recent_outcomes)

    sessions_summary = []
    total_declarations_today = 0
    total_predicted_today = 0
    total_recommended_today = 0

    for sess in ("breakfast", "lunch", "snacks", "dinner"):
        agg = agg_map.get(sess)
        fc = fc_map.get(sess)
        plan = plan_map.get(sess)
        decl_eating = agg.eating_count if agg else 0
        decl_total = agg.total_declarations if agg else 0
        cov = agg.participation_rate if agg else 0.0
        total_declarations_today += decl_total

        if fc:
            pred = fc.coverage_adjusted_estimate
            rec = fc.recommended_preparation
            buf = fc.adaptive_buffer
            onsite = fc.expected_onsite
            takeaway = fc.expected_takeaway
        else:
            pred = 0
            rec = 0
            buf = 0
            onsite = 0
            takeaway = 0

        total_predicted_today += pred
        total_recommended_today += rec

        sessions_summary.append({
            "session_code": sess,
            "declarations_total": decl_total,
            "declared_eating": decl_eating,
            "participation_pct": cov,
            "predicted_demand": pred,
            "adaptive_buffer": buf,
            "recommended_preparation": rec,
            "expected_onsite": onsite,
            "expected_takeaway": takeaway,
            "plan_status": plan.status if plan else "not_approved",
            "approved_quantity": plan.approved_quantity if plan else None,
        })

    avg_participation = round(
        sum(s["participation_pct"] for s in sessions_summary) / 4.0, 2
    )

    return {
        "date": d.isoformat(),
        "eligible_population": eligible_pop,
        "today_declarations": total_declarations_today,
        "avg_participation_pct": avg_participation,
        "today_predicted_demand": total_predicted_today,
        "today_recommended_prep": total_recommended_today,
        "recent_7d_surplus": total_surplus,
        "recent_7d_shortage": total_shortage,
        "recent_7d_wasted": total_wasted,
        "sessions": sessions_summary,
    }


@router.get("/population")
def get_population(
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    rows = db.query(EligiblePopulation).order_by(EligiblePopulation.effective_date.desc()).limit(10).all()
    return [
        {
            "id": r.id,
            "effective_date": r.effective_date.isoformat(),
            "total_students": r.total_students,
            "notes": r.notes,
        }
        for r in rows
    ]


@router.post("/population")
def update_population(
    payload: PopulationUpdate,
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    today = date.today()
    row = db.query(EligiblePopulation).filter(EligiblePopulation.effective_date == today).first()
    if row:
        row.total_students = payload.total_students
        row.notes = payload.notes
        row.updated_by = current_user.id
        row.updated_at = datetime.utcnow()
    else:
        row = EligiblePopulation(
            effective_date=today,
            total_students=payload.total_students,
            notes=payload.notes,
            updated_by=current_user.id,
        )
        db.add(row)
    db.commit()
    log_audit(db, current_user, "UPDATE_POPULATION", "eligible_population", f"Set to {payload.total_students}")
    return {"message": "Eligible population updated", "total_students": row.total_students}


@router.get("/menus")
def list_all_menus(
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    menus = db.query(Menu).order_by(Menu.meal_date.desc(), Menu.id.asc()).limit(60).all()
    return [
        {
            "id": m.id,
            "meal_date": m.meal_date.isoformat(),
            "session_code": m.session_code,
            "menu_category": m.menu_category,
            "declaration_deadline": m.declaration_deadline.isoformat(),
            "is_published": m.is_published,
            "items": [
                {"id": it.id, "item_name": it.item_name, "dietary_type": it.dietary_type, "calories_approx": it.calories_approx}
                for it in m.items
            ],
        }
        for m in menus
    ]


@router.post("/menus")
def upsert_menu(
    payload: MenuUpsertRequest,
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    menu = db.query(Menu).filter(Menu.meal_date == payload.meal_date, Menu.session_code == payload.session_code).first()
    if menu:
        menu.menu_category = payload.menu_category
        menu.declaration_deadline = payload.declaration_deadline
        menu.is_published = payload.is_published
        db.query(MenuItem).filter(MenuItem.menu_id == menu.id).delete()
    else:
        menu = Menu(
            meal_date=payload.meal_date,
            session_code=payload.session_code,
            menu_category=payload.menu_category,
            declaration_deadline=payload.declaration_deadline,
            is_published=payload.is_published,
            created_by=current_user.id,
        )
        db.add(menu)
        db.flush()

    for it in payload.items:
        db.add(MenuItem(menu_id=menu.id, item_name=it.item_name, dietary_type=it.dietary_type, calories_approx=it.calories_approx))

    db.commit()
    log_audit(db, current_user, "UPSERT_MENU", "menus", f"{payload.meal_date} {payload.session_code}")
    return {"message": "Menu saved successfully", "id": menu.id}


@router.delete("/menus/{menu_id}")
def delete_menu(
    menu_id: int,
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    menu = db.query(Menu).filter(Menu.id == menu_id).first()
    if not menu:
        raise HTTPException(status_code=404, detail="Menu not found")
    db.delete(menu)
    db.commit()
    log_audit(db, current_user, "DELETE_MENU", "menus", f"Deleted menu #{menu_id}")
    return {"message": "Menu deleted"}


@router.post("/forecast")
def run_forecast(
    payload: ForecastRequest,
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    pop_row = db.query(EligiblePopulation).order_by(EligiblePopulation.effective_date.desc()).first()
    eligible_pop = pop_row.total_students if pop_row else 128

    agg = (
        db.query(IntentionAggregate)
        .filter(IntentionAggregate.meal_date == payload.meal_date, IntentionAggregate.session_code == payload.session_code)
        .first()
    )
    menu = (
        db.query(Menu)
        .filter(Menu.meal_date == payload.meal_date, Menu.session_code == payload.session_code)
        .first()
    )
    menu_cat = menu.menu_category if menu else "regular"

    declared_eating = agg.eating_count if agg else 0
    total_declarations = agg.total_declarations if agg else 0
    declared_onsite = agg.onsite_count if agg else 0
    declared_takeaway = agg.takeaway_count if agg else 0

    fc = generate_forecast_for_session(
        db=db,
        meal_date=payload.meal_date,
        session_code=payload.session_code,
        eligible_population=eligible_pop,
        declared_eating=declared_eating,
        total_declarations=total_declarations,
        declared_onsite=declared_onsite,
        declared_takeaway=declared_takeaway,
        menu_category=menu_cat,
        is_holiday=payload.is_holiday,
        is_exam_period=payload.is_exam_period,
        is_special_event=payload.is_special_event,
    )
    log_audit(db, current_user, "GENERATE_FORECAST", "forecasts", f"{payload.meal_date} {payload.session_code}: rec={fc.recommended_preparation}")
    return {
        "id": fc.id,
        "meal_date": fc.meal_date.isoformat(),
        "session_code": fc.session_code,
        "eligible_population": fc.eligible_population,
        "total_declarations": total_declarations,
        "declared_eating": fc.declared_eating,
        "participation_coverage": fc.participation_coverage,
        "baseline_forecast": fc.baseline_forecast,
        "ml_forecast": fc.ml_forecast,
        "coverage_adjusted_estimate": fc.coverage_adjusted_estimate,
        "adaptive_buffer": fc.adaptive_buffer,
        "recommended_preparation": fc.recommended_preparation,
        "expected_onsite": fc.expected_onsite,
        "expected_takeaway": fc.expected_takeaway,
        "is_provisional": fc.is_provisional,
        "explanation": fc.explanation,
    }


@router.post("/ml/retrain")
def retrain_models(
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    res = train_and_evaluate_models(db)
    log_audit(db, current_user, "RETRAIN_ML", "model_versions", f"Selected: {res.get('selected_model')}")
    return res


@router.get("/ml/models")
def get_model_versions(
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    rows = db.query(ModelVersion).order_by(ModelVersion.trained_at.desc()).limit(10).all()
    return [
        {
            "id": m.id,
            "version_tag": m.version_tag,
            "algorithm_name": m.algorithm_name,
            "mae": m.mae,
            "rmse": m.rmse,
            "mape": m.mape,
            "operational_cost": m.operational_cost,
            "training_rows": m.training_rows,
            "is_active": m.is_active,
            "comparison": json.loads(m.metrics_json or "[]"),
            "trained_at": m.trained_at.isoformat(),
        }
        for m in rows
    ]


@router.post("/plans/approve")
def approve_preparation_plan(
    payload: ApprovePlanRequest,
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    plan = (
        db.query(PreparationPlan)
        .filter(PreparationPlan.meal_date == payload.meal_date, PreparationPlan.session_code == payload.session_code)
        .first()
    )
    if plan:
        plan.forecast_id = payload.forecast_id
        plan.approved_quantity = payload.approved_quantity
        plan.buffer_quantity = payload.buffer_quantity
        plan.expected_onsite = payload.expected_onsite
        plan.expected_takeaway = payload.expected_takeaway
        plan.status = "approved"
        plan.approved_by = current_user.id
        plan.approved_at = datetime.utcnow()
    else:
        plan = PreparationPlan(
            forecast_id=payload.forecast_id,
            meal_date=payload.meal_date,
            session_code=payload.session_code,
            approved_quantity=payload.approved_quantity,
            buffer_quantity=payload.buffer_quantity,
            expected_onsite=payload.expected_onsite,
            expected_takeaway=payload.expected_takeaway,
            status="approved",
            approved_by=current_user.id,
            approved_at=datetime.utcnow(),
        )
        db.add(plan)
    db.commit()
    db.refresh(plan)
    log_audit(db, current_user, "APPROVE_PLAN", "preparation_plans", f"{payload.meal_date} {payload.session_code}: {payload.approved_quantity}")
    return {"message": "Preparation plan approved and sent to kitchen", "id": plan.id, "status": plan.status}


@router.post("/outcomes")
def record_food_outcome(
    payload: FoodOutcomeRequest,
    current_user: Profile = Depends(require_roles(["manager", "kitchen"])),
    db: Session = Depends(get_db),
):
    remaining = max(0, payload.food_prepared - payload.food_served)
    outcome = (
        db.query(FoodOutcome)
        .filter(FoodOutcome.meal_date == payload.meal_date, FoodOutcome.session_code == payload.session_code)
        .first()
    )
    if outcome:
        outcome.food_prepared = payload.food_prepared
        outcome.food_served = payload.food_served
        outcome.remaining_food = remaining
        outcome.food_wasted = payload.food_wasted
        outcome.food_shortage = payload.food_shortage
        outcome.reason = payload.reason
        outcome.recorded_by = current_user.id
        outcome.recorded_at = datetime.utcnow()
    else:
        outcome = FoodOutcome(
            meal_date=payload.meal_date,
            session_code=payload.session_code,
            food_prepared=payload.food_prepared,
            food_served=payload.food_served,
            remaining_food=remaining,
            food_wasted=payload.food_wasted,
            food_shortage=payload.food_shortage,
            reason=payload.reason,
            recorded_by=current_user.id,
        )
        db.add(outcome)
    db.commit()
    log_audit(db, current_user, "RECORD_OUTCOME", "food_outcomes", f"{payload.meal_date} {payload.session_code}: served={payload.food_served}")
    return {"message": "Food outcome recorded", "remaining_food": remaining}


@router.get("/outcomes")
def list_food_outcomes(
    days: int = Query(default=30, ge=1, le=365),
    session_code: Optional[str] = Query(default=None),
    current_user: Profile = Depends(require_roles(["manager", "kitchen"])),
    db: Session = Depends(get_db),
):
    cutoff = date.today() - timedelta(days=days)
    q = db.query(FoodOutcome).filter(FoodOutcome.meal_date >= cutoff)
    if session_code:
        q = q.filter(FoodOutcome.session_code == session_code)
    rows = q.order_by(FoodOutcome.meal_date.desc()).all()
    return [
        {
            "id": r.id,
            "meal_date": r.meal_date.isoformat(),
            "session_code": r.session_code,
            "food_prepared": r.food_prepared,
            "food_served": r.food_served,
            "remaining_food": r.remaining_food,
            "food_wasted": r.food_wasted,
            "food_shortage": r.food_shortage,
            "reason": r.reason,
        }
        for r in rows
    ]


@router.get("/analytics")
def get_analytics(
    days: int = Query(default=30, ge=7, le=365),
    session_code: Optional[str] = Query(default=None),
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    cutoff = date.today() - timedelta(days=days)
    att_q = db.query(AttendanceTotal).filter(AttendanceTotal.meal_date >= cutoff)
    if session_code:
        att_q = att_q.filter(AttendanceTotal.session_code == session_code)
    att_rows = att_q.order_by(AttendanceTotal.meal_date.asc()).all()

    daily_map = {}
    session_totals = {"breakfast": 0, "lunch": 0, "snacks": 0, "dinner": 0}
    session_counts = {"breakfast": 0, "lunch": 0, "snacks": 0, "dinner": 0}

    for r in att_rows:
        d_str = r.meal_date.isoformat()
        if d_str not in daily_map:
            daily_map[d_str] = {"date": d_str, "actual_total": 0, "declared_eating": 0, "onsite": 0, "takeaway": 0, "coverage_sum": 0, "n": 0}
        daily_map[d_str]["actual_total"] += r.actual_total
        daily_map[d_str]["declared_eating"] += r.declared_eating
        daily_map[d_str]["onsite"] += r.actual_onsite
        daily_map[d_str]["takeaway"] += r.actual_takeaway
        daily_map[d_str]["coverage_sum"] += r.participation_coverage
        daily_map[d_str]["n"] += 1

        session_totals[r.session_code] = session_totals.get(r.session_code, 0) + r.actual_total
        session_counts[r.session_code] = session_counts.get(r.session_code, 0) + 1

    daily_series = []
    for d_str, v in sorted(daily_map.items()):
        daily_series.append({
            "date": d_str,
            "actual_total": v["actual_total"],
            "declared_eating": v["declared_eating"],
            "onsite": v["onsite"],
            "takeaway": v["takeaway"],
            "avg_coverage": round(v["coverage_sum"] / max(1, v["n"]), 1),
        })

    meal_wise = [
        {
            "session": s.capitalize(),
            "avg_demand": round(session_totals[s] / max(1, session_counts[s]), 1),
            "total_demand": session_totals[s],
        }
        for s in ("breakfast", "lunch", "snacks", "dinner")
    ]

    outcomes = db.query(FoodOutcome).filter(FoodOutcome.meal_date >= cutoff).order_by(FoodOutcome.meal_date.asc()).all()
    waste_series = [
        {
            "date": o.meal_date.isoformat(),
            "session": o.session_code,
            "prepared": o.food_prepared,
            "served": o.food_served,
            "wasted": o.food_wasted,
            "shortage": o.food_shortage,
        }
        for o in outcomes
    ]

    feedback = db.query(FeedbackAggregate).order_by(FeedbackAggregate.meal_date.desc()).limit(16).all()
    feedback_list = [
        {
            "meal_date": f.meal_date.isoformat(),
            "session_code": f.session_code,
            "quality_avg": f.quality_avg,
            "quantity_avg": f.quantity_avg,
            "menu_avg": f.menu_avg,
            "overall_avg": f.overall_avg,
            "response_count": f.response_count,
        }
        for f in feedback
    ]

    return {
        "daily_series": daily_series,
        "meal_wise": meal_wise,
        "waste_series": waste_series,
        "feedback": feedback_list,
    }


@router.get("/analytics/export-csv")
def export_analytics_csv(
    days: int = Query(default=30, ge=1, le=365),
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    cutoff = date.today() - timedelta(days=days)
    rows = (
        db.query(AttendanceTotal)
        .filter(AttendanceTotal.meal_date >= cutoff)
        .order_by(AttendanceTotal.meal_date.desc())
        .all()
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Date", "Session", "EligiblePop", "DeclaredEating", "CoveragePct", "ActualTotal", "ActualOnsite", "ActualTakeaway", "Synthetic"])
    for r in rows:
        writer.writerow([
            r.meal_date.isoformat(),
            r.session_code,
            r.eligible_population,
            r.declared_eating,
            r.participation_coverage,
            r.actual_total,
            r.actual_onsite,
            r.actual_takeaway,
            r.is_synthetic,
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=messwise_attendance_report.csv"},
    )


@router.post("/announcements")
def publish_announcement(
    payload: AnnouncementRequest,
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    ann = Announcement(
        title=payload.title,
        message=payload.message,
        priority=payload.priority,
        published_by=current_user.id,
    )
    db.add(ann)
    db.commit()
    db.refresh(ann)
    log_audit(db, current_user, "PUBLISH_ANNOUNCEMENT", "announcements", payload.title)
    return {"message": "Announcement published", "id": ann.id}


@router.get("/audit-logs")
def get_audit_logs(
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(50).all()
    return [
        {
            "id": a.id,
            "actor_role": a.actor_role,
            "action": a.action,
            "resource": a.resource,
            "details": a.details,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]

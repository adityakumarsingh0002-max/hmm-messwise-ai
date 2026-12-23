import json
import random
from typing import Any, Dict, List, Set
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Profile, Recipe, SimulationRun
from ..security import log_audit, require_roles

router = APIRouter(prefix="/api/simulation", tags=["Simulation Suite"])

_SIM_CONSUMED_KEYS: Set[str] = set()


class SimulationRequest(BaseModel):
    random_seed: int = Field(default=12, ge=1, le=99999)
    eligible_population: int = Field(default=128, ge=20, le=2000)
    participation_pct: float = Field(default=48.44, ge=0.0, le=100.0)
    historical_demand: int = Field(default=62, ge=5, le=2000)
    meal_type: str = Field(default="lunch", pattern="^(breakfast|lunch|snacks|dinner)$")
    buffer_pct: float = Field(default=8.0, ge=0.0, le=40.0)
    surplus_cost: float = Field(default=1.0, ge=0.1, le=50.0)
    shortage_cost: float = Field(default=3.0, ge=0.1, le=50.0)


class LayoutSaveRequest(BaseModel):
    objects: List[Dict[str, Any]]


class SimInventoryPreviewRequest(BaseModel):
    session_code: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    prepared_servings: int = Field(..., ge=1, le=2000)
    idempotency_key: str = Field(..., min_length=4, max_length=100)


@router.post("/run")
def run_simulation(
    payload: SimulationRequest,
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    rng = random.Random(payload.random_seed)
    pop = payload.eligible_population
    hist_rate = payload.historical_demand / max(1.0, float(pop))

    actual_demand = max(5, min(pop, int(round(payload.historical_demand + rng.gauss(0, 4.5)))))
    onsite_ratio = {"breakfast": 0.80, "lunch": 0.74, "snacks": 0.65, "dinner": 0.78}[payload.meal_type]
    expected_onsite = int(round(actual_demand * onsite_ratio))
    expected_takeaway = max(0, actual_demand - expected_onsite)

    def evaluate_method(name: str, forecast_val: int, prep_val: int):
        surplus = max(0, prep_val - actual_demand)
        shortage = max(0, actual_demand - prep_val)
        cost = round(surplus * payload.surplus_cost + shortage * payload.shortage_cost, 2)
        error = abs(forecast_val - actual_demand)
        return {
            "method": name,
            "forecast_demand": forecast_val,
            "recommended_preparation": prep_val,
            "actual_simulated_demand": actual_demand,
            "surplus": surplus,
            "shortage": shortage,
            "operational_cost": cost,
            "model_error": error,
        }

    cov = payload.participation_pct / 100.0
    total_declarers = int(round(pop * cov))
    declared_eating = int(round(actual_demand * cov + rng.gauss(0, 1.5))) if cov > 0 else 0
    declared_eating = max(0, min(total_declarers, declared_eating))

    nonrespondents = max(0, pop - total_declarers)
    cov_adjusted = int(round(declared_eating + nonrespondents * hist_rate))
    ml_est = int(round(0.55 * cov_adjusted + 0.45 * payload.historical_demand + rng.gauss(0, 1.2)))
    ml_est = max(0, min(pop, ml_est))
    adaptive_buf = max(2, int(round(ml_est * (payload.buffer_pct / 100.0) * (1.0 + (1.0 - cov) * 0.4))))

    current_comparison = [
        evaluate_method("1. Declaration-Only", declared_eating, declared_eating),
        evaluate_method("2. Historical Baseline", payload.historical_demand, payload.historical_demand),
        evaluate_method("3. Coverage-Adjusted", cov_adjusted, cov_adjusted),
        evaluate_method("4. Machine Learning Forecast", ml_est, ml_est),
        evaluate_method("5. Adaptive Buffer Approach", ml_est, min(pop + adaptive_buf, ml_est + adaptive_buf)),
    ]

    scenarios = []
    for pct in (0, 20, 40, 60, 80, 95, 100):
        c = pct / 100.0
        decl = int(round(actual_demand * c))
        nonresp = max(0, pop - int(round(pop * c)))
        c_adj = int(round(decl + nonresp * hist_rate))
        ml_s = int(round(0.6 * c_adj + 0.4 * payload.historical_demand))
        buf_s = max(2, int(round(ml_s * (payload.buffer_pct / 100.0) * (1.0 + (1.0 - c) * 0.4))))
        prep_s = min(pop + buf_s, ml_s + buf_s)

        decl_cost = max(0, decl - actual_demand) * payload.surplus_cost + max(0, actual_demand - decl) * payload.shortage_cost
        base_cost = max(0, payload.historical_demand - actual_demand) * payload.surplus_cost + max(0, actual_demand - payload.historical_demand) * payload.shortage_cost
        adapt_cost = max(0, prep_s - actual_demand) * payload.surplus_cost + max(0, actual_demand - prep_s) * payload.shortage_cost

        scenarios.append({
            "participation_pct": pct,
            "declaration_only_prep": decl,
            "baseline_prep": payload.historical_demand,
            "coverage_adjusted_prep": c_adj,
            "adaptive_ml_prep": prep_s,
            "actual_simulated_demand": actual_demand,
            "declaration_only_cost": round(decl_cost, 2),
            "baseline_cost": round(base_cost, 2),
            "adaptive_ml_cost": round(adapt_cost, 2),
        })

    result = {
        "is_synthetic": True,
        "notice": "All results below are synthetic simulation outputs generated for academic demonstration.",
        "inputs": payload.model_dump(),
        "simulated_actual_demand": actual_demand,
        "expected_onsite": expected_onsite,
        "expected_takeaway": expected_takeaway,
        "method_comparison": current_comparison,
        "participation_scenarios": scenarios,
    }

    db.add(
        SimulationRun(
            parameters_json=json.dumps(payload.model_dump()),
            results_json=json.dumps(result),
            is_synthetic=True,
            created_by=current_user.id,
        )
    )
    db.commit()
    return result


@router.post("/inventory-preview")
def simulated_inventory_consumption(
    payload: SimInventoryPreviewRequest,
    current_user: Profile = Depends(require_roles(["manager", "kitchen"])),
    db: Session = Depends(get_db),
):
    # Idempotency check prevents duplicate consumption on scenario replay
    already_processed = payload.idempotency_key in _SIM_CONSUMED_KEYS
    _SIM_CONSUMED_KEYS.add(payload.idempotency_key)

    recipe = db.query(Recipe).filter(Recipe.session_code == payload.session_code).first()
    if not recipe:
        raise HTTPException(status_code=404, detail="No recipe found for session")

    scale = payload.prepared_servings / float(recipe.base_servings or 100)
    items = []
    for ri in recipe.ingredients:
        ing = ri.ingredient
        consumed = round(ri.qty_per_100_servings * scale, 2)
        sim_remaining = round(max(0.0, ing.available_stock - consumed), 2)
        low_stock = sim_remaining <= ing.min_threshold
        rec_purchase = round(max(0.0, (ing.min_threshold * 1.5) - sim_remaining), 2) if low_stock else 0.0
        items.append({
            "ingredient_name": ing.name,
            "unit": ing.unit,
            "previous_stock": round(ing.available_stock, 2),
            "simulated_consumption": consumed,
            "simulated_remaining": sim_remaining,
            "min_threshold": round(ing.min_threshold, 2),
            "is_low_stock": low_stock,
            "recommended_purchase": rec_purchase,
        })

    return {
        "is_synthetic": True,
        "idempotent_replay": already_processed,
        "session_code": payload.session_code,
        "prepared_servings": payload.prepared_servings,
        "items": items,
    }


@router.post("/layout/save")
def save_3d_layout(
    payload: LayoutSaveRequest,
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    run = SimulationRun(
        parameters_json=json.dumps({"type": "3d_layout"}),
        results_json=json.dumps({"objects": payload.objects}),
        is_synthetic=True,
        created_by=current_user.id,
    )
    db.add(run)
    db.commit()
    log_audit(db, current_user, "SAVE_3D_LAYOUT", "simulation_runs", f"Saved {len(payload.objects)} 3D objects")
    return {"message": "3D layout saved", "count": len(payload.objects)}


@router.get("/layout/load")
def load_3d_layout(
    current_user: Profile = Depends(require_roles(["manager", "kitchen"])),
    db: Session = Depends(get_db),
):
    runs = (
        db.query(SimulationRun)
        .filter(SimulationRun.parameters_json.contains("3d_layout"))
        .order_by(SimulationRun.created_at.desc())
        .first()
    )
    if not runs:
        return {"objects": None}
    return json.loads(runs.results_json)

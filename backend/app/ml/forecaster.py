from datetime import date, datetime
import json
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sqlalchemy.orm import Session

from ..models import AttendanceTotal, Forecast, ModelVersion

SESSION_MAP = {"breakfast": 0, "lunch": 1, "snacks": 2, "dinner": 3}
MENU_CAT_MAP = {"regular": 0, "light": 1, "special": 2, "festive": 3}

# In-memory cache of the latest trained model pipeline
_TRAINED_CACHE: Dict[str, Any] = {
    "model": None,
    "model_name": "Historical Baseline",
    "version_id": None,
    "val_rmse": 6.0,
    "metrics": {},
}


def _safe_mape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    mask = y_true > 0
    if not np.any(mask):
        return 0.0
    return float(np.mean(np.abs((y_true[mask] - y_pred[mask]) / y_true[mask])) * 100.0)


def _operational_cost(y_true: np.ndarray, y_pred: np.ndarray, surplus_cost: float = 1.0, shortage_cost: float = 3.0) -> Tuple[int, int, float]:
    surplus = np.maximum(0, y_pred - y_true)
    shortage = np.maximum(0, y_true - y_pred)
    total_surplus = int(np.sum(surplus))
    total_shortage = int(np.sum(shortage))
    cost = float(total_surplus * surplus_cost + total_shortage * shortage_cost)
    return total_surplus, total_shortage, cost


def _prepare_dataframe(rows: List[AttendanceTotal]) -> pd.DataFrame:
    records = []
    for r in rows:
        records.append({
            "meal_date": pd.to_datetime(r.meal_date),
            "session_code": r.session_code,
            "session_num": SESSION_MAP.get(r.session_code, 1),
            "menu_cat_num": MENU_CAT_MAP.get(r.menu_category, 0),
            "day_of_week": r.meal_date.weekday(),
            "eligible_population": float(r.eligible_population or 128),
            "declared_eating": float(r.declared_eating or 0),
            "participation_coverage": float(r.participation_coverage or 0.0),
            "is_weekend": int(bool(r.is_weekend)),
            "is_holiday": int(bool(r.is_holiday)),
            "is_exam_period": int(bool(r.is_exam_period)),
            "is_special_event": int(bool(r.is_special_event)),
            "actual_total": float(r.actual_total),
            "actual_onsite": float(r.actual_onsite),
            "actual_takeaway": float(r.actual_takeaway),
        })
    df = pd.DataFrame(records)
    if df.empty:
        return df

    df = df.sort_values(["meal_date", "session_num"]).reset_index(drop=True)
    # Leakage-safe lag & rolling features computed strictly from prior rows per session
    df["lag_1_actual"] = df.groupby("session_code")["actual_total"].shift(1)
    df["rolling_7_actual"] = (
        df.groupby("session_code")["actual_total"]
        .transform(lambda s: s.shift(1).rolling(7, min_periods=1).mean())
    )
    df["rolling_14_actual"] = (
        df.groupby("session_code")["actual_total"]
        .transform(lambda s: s.shift(1).rolling(14, min_periods=1).mean())
    )
    # Fill initial NaNs with session expanding/overall median
    for col in ("lag_1_actual", "rolling_7_actual", "rolling_14_actual"):
        df[col] = df[col].fillna(df.groupby("session_code")["actual_total"].transform("median")).fillna(60.0)
    return df


FEATURE_COLS = [
    "session_num",
    "menu_cat_num",
    "day_of_week",
    "eligible_population",
    "declared_eating",
    "participation_coverage",
    "is_weekend",
    "is_holiday",
    "is_exam_period",
    "is_special_event",
    "lag_1_actual",
    "rolling_7_actual",
    "rolling_14_actual",
]


def train_and_evaluate_models(db: Session) -> Dict[str, Any]:
    rows = db.query(AttendanceTotal).order_by(AttendanceTotal.meal_date.asc()).all()
    df = _prepare_dataframe(rows)

    if len(df) < 30:
        return {
            "status": "provisional",
            "reason": "Fewer than 30 historical records available; using baseline fallback.",
            "training_rows": len(df),
            "models": [],
        }

    # Chronological 70% / 15% / 15% split
    n = len(df)
    train_end = int(n * 0.70)
    val_end = int(n * 0.85)

    train_df = df.iloc[:train_end]
    val_df = df.iloc[train_end:val_end]
    test_df = df.iloc[val_end:]

    X_train, y_train = train_df[FEATURE_COLS], train_df["actual_total"].values
    X_val, y_val = val_df[FEATURE_COLS], val_df["actual_total"].values
    X_test, y_test = test_df[FEATURE_COLS], test_df["actual_total"].values

    candidates = {
        "Linear Regression": LinearRegression(),
        "Random Forest": RandomForestRegressor(n_estimators=80, max_depth=8, random_state=12),
        "Gradient Boosting": GradientBoostingRegressor(n_estimators=80, max_depth=4, learning_rate=0.08, random_state=12),
    }

    results = []
    # 1. Baseline: rolling_14_actual
    base_val_pred = np.round(val_df["rolling_14_actual"].values)
    base_test_pred = np.round(test_df["rolling_14_actual"].values)
    b_sur, b_sho, b_cost = _operational_cost(y_test, base_test_pred)
    results.append({
        "name": "Historical Baseline (14d Rolling)",
        "val_mae": round(float(mean_absolute_error(y_val, base_val_pred)), 3),
        "test_mae": round(float(mean_absolute_error(y_test, base_test_pred)), 3),
        "test_rmse": round(float(np.sqrt(mean_squared_error(y_test, base_test_pred))), 3),
        "test_mape": round(_safe_mape(y_test, base_test_pred), 2),
        "test_surplus": b_sur,
        "test_shortage": b_sho,
        "test_operational_cost": b_cost,
    })

    best_model = None
    best_name = "Historical Baseline"
    best_val_mae = results[0]["val_mae"]
    best_val_rmse = float(np.sqrt(mean_squared_error(y_val, base_val_pred)))
    best_metrics = results[0]

    for name, clf in candidates.items():
        clf.fit(X_train, y_train)
        val_pred = np.maximum(0, np.round(clf.predict(X_val)))
        test_pred = np.maximum(0, np.round(clf.predict(X_test)))

        val_mae = float(mean_absolute_error(y_val, val_pred))
        val_rmse = float(np.sqrt(mean_squared_error(y_val, val_pred)))
        test_mae = float(mean_absolute_error(y_test, test_pred))
        test_rmse = float(np.sqrt(mean_squared_error(y_test, test_pred)))
        test_mape = _safe_mape(y_test, test_pred)
        sur, sho, cost = _operational_cost(y_test, test_pred)

        entry = {
            "name": name,
            "val_mae": round(val_mae, 3),
            "test_mae": round(test_mae, 3),
            "test_rmse": round(test_rmse, 3),
            "test_mape": round(test_mape, 2),
            "test_surplus": sur,
            "test_shortage": sho,
            "test_operational_cost": cost,
        }
        results.append(entry)

        if val_mae < best_val_mae:
            best_val_mae = val_mae
            best_val_rmse = val_rmse
            best_model = clf
            best_name = name
            best_metrics = entry

    # Deactivate old versions and save new active model version
    db.query(ModelVersion).update({ModelVersion.is_active: False})
    tag = f"v-{datetime.utcnow().strftime('%Y%m%d%H%M%S')}"
    mv = ModelVersion(
        version_tag=tag,
        algorithm_name=best_name,
        mae=best_metrics["test_mae"],
        rmse=best_metrics["test_rmse"],
        mape=best_metrics["test_mape"],
        operational_cost=best_metrics["test_operational_cost"],
        training_rows=len(train_df),
        is_active=True,
        metrics_json=json.dumps(results),
    )
    db.add(mv)
    db.commit()
    db.refresh(mv)

    _TRAINED_CACHE["model"] = best_model
    _TRAINED_CACHE["model_name"] = best_name
    _TRAINED_CACHE["version_id"] = mv.id
    _TRAINED_CACHE["val_rmse"] = max(2.0, best_val_rmse)
    _TRAINED_CACHE["metrics"] = results

    return {
        "status": "trained",
        "selected_model": best_name,
        "version_tag": tag,
        "training_rows": len(train_df),
        "validation_rows": len(val_df),
        "test_rows": len(test_df),
        "models": results,
    }


def generate_forecast_for_session(
    db: Session,
    meal_date: date,
    session_code: str,
    eligible_population: int,
    declared_eating: int,
    total_declarations: int,
    declared_onsite: int,
    declared_takeaway: int,
    menu_category: str = "regular",
    is_holiday: bool = False,
    is_exam_period: bool = False,
    is_special_event: bool = False,
) -> Forecast:
    # Ensure model is trained if historical data exists
    if _TRAINED_CACHE["model"] is None:
        train_and_evaluate_models(db)

    hist = (
        db.query(AttendanceTotal)
        .filter(AttendanceTotal.session_code == session_code, AttendanceTotal.meal_date < meal_date)
        .order_by(AttendanceTotal.meal_date.desc())
        .limit(14)
        .all()
    )

    is_provisional = len(hist) < 5 or _TRAINED_CACHE["model"] is None
    if hist:
        rolling_14 = float(np.mean([h.actual_total for h in hist]))
        rolling_7 = float(np.mean([h.actual_total for h in hist[:7]]))
        lag_1 = float(hist[0].actual_total)
        hist_onsite_ratio = float(np.mean([h.actual_onsite / max(1, h.actual_total) for h in hist]))
        hist_rate = rolling_14 / max(1.0, float(np.mean([h.eligible_population for h in hist])))
    else:
        default_rates = {"breakfast": 0.50, "lunch": 0.65, "snacks": 0.42, "dinner": 0.60}
        hist_rate = default_rates.get(session_code, 0.55)
        rolling_14 = eligible_population * hist_rate
        rolling_7 = rolling_14
        lag_1 = rolling_14
        hist_onsite_ratio = 0.76

    baseline_forecast = int(round(rolling_14))
    coverage = round((total_declarations / max(1, eligible_population)) * 100.0, 2)
    is_weekend = meal_date.weekday() >= 5

    if not is_provisional and _TRAINED_CACHE["model"] is not None:
        X_pred = pd.DataFrame([{
            "session_num": SESSION_MAP.get(session_code, 1),
            "menu_cat_num": MENU_CAT_MAP.get(menu_category, 0),
            "day_of_week": meal_date.weekday(),
            "eligible_population": float(eligible_population),
            "declared_eating": float(declared_eating),
            "participation_coverage": float(coverage),
            "is_weekend": int(is_weekend),
            "is_holiday": int(is_holiday),
            "is_exam_period": int(is_exam_period),
            "is_special_event": int(is_special_event),
            "lag_1_actual": lag_1,
            "rolling_7_actual": rolling_7,
            "rolling_14_actual": rolling_14,
        }])
        ml_raw = float(_TRAINED_CACHE["model"].predict(X_pred)[0])
        ml_forecast = max(0, min(eligible_population, int(round(ml_raw))))
    else:
        ml_forecast = baseline_forecast

    # Coverage-aware nonresponse estimation
    nonrespondents = max(0, eligible_population - total_declarations)
    if coverage >= 99.0:
        coverage_adjusted = declared_eating
    else:
        # Estimate nonrespondent eating using historical session attendance rate
        est_nonrespondent_eating = nonrespondents * hist_rate
        direct_plus_nonresp = declared_eating + est_nonrespondent_eating
        # Blend with ML forecast (weights shift toward direct declarations as coverage rises)
        decl_weight = min(0.85, max(0.20, coverage / 100.0))
        coverage_adjusted = int(round(decl_weight * direct_plus_nonresp + (1.0 - decl_weight) * ml_forecast))
    coverage_adjusted = max(0, min(eligible_population, coverage_adjusted))

    # Adaptive preparation buffer
    val_rmse = float(_TRAINED_CACHE.get("val_rmse", 5.0))
    uncertainty_factor = 1.0 + (1.0 - min(100.0, coverage) / 100.0) * 0.6
    raw_buffer = int(round(0.65 * val_rmse * uncertainty_factor))
    max_buffer = max(6, int(round(0.22 * max(10, coverage_adjusted))))
    adaptive_buffer = max(2, min(max_buffer, raw_buffer))

    recommended_prep = min(eligible_population + adaptive_buffer, coverage_adjusted + adaptive_buffer)

    # On-site vs Takeaway split
    if declared_eating > 0:
        decl_onsite_ratio = declared_onsite / declared_eating
        onsite_ratio = 0.6 * decl_onsite_ratio + 0.4 * hist_onsite_ratio
    else:
        onsite_ratio = hist_onsite_ratio

    expected_onsite = int(round(coverage_adjusted * onsite_ratio))
    expected_takeaway = max(0, coverage_adjusted - expected_onsite)

    explanation = (
        f"Eligible population: {eligible_population}. Declarations: {total_declarations} "
        f"({coverage:.1f}% coverage, {declared_eating} eating). "
        f"Because {nonrespondents} students did not declare, nonrespondent demand was estimated using "
        f"historical {session_code} attendance rate ({hist_rate*100:.1f}%) and blended with "
        f"{'provisional baseline' if is_provisional else _TRAINED_CACHE['model_name']} ({ml_forecast}). "
        f"Coverage-adjusted demand = {coverage_adjusted} + Adaptive buffer ({adaptive_buffer}, based on "
        f"RMSE={val_rmse:.1f} and coverage uncertainty) -> Recommended preparation = {recommended_prep} servings."
    )

    fc = Forecast(
        meal_date=meal_date,
        session_code=session_code,
        eligible_population=eligible_population,
        declared_eating=declared_eating,
        participation_coverage=coverage,
        baseline_forecast=baseline_forecast,
        ml_forecast=ml_forecast,
        coverage_adjusted_estimate=coverage_adjusted,
        adaptive_buffer=adaptive_buffer,
        recommended_preparation=recommended_prep,
        expected_onsite=expected_onsite,
        expected_takeaway=expected_takeaway,
        is_provisional=is_provisional,
        model_version_id=_TRAINED_CACHE.get("version_id"),
        explanation=explanation,
    )
    db.add(fc)
    db.commit()
    db.refresh(fc)
    return fc

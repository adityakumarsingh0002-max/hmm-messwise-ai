from contextlib import asynccontextmanager
from datetime import date

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import CORS_ORIGINS
from .database import Base, SessionLocal, engine
from .ml.forecaster import generate_forecast_for_session, train_and_evaluate_models
from .models import EligiblePopulation, Forecast, IntentionAggregate, PreparationPlan
from .routers import auth, hardware, inventory, kitchen, manager, simulation, student
from .seed import seed_database


def _bootstrap_today_forecasts(db):
    today = date.today()
    if db.query(Forecast).filter(Forecast.meal_date == today).count() > 0:
        return
    pop_row = db.query(EligiblePopulation).order_by(EligiblePopulation.effective_date.desc()).first()
    pop = pop_row.total_students if pop_row else 128

    for sess in ("breakfast", "lunch", "snacks", "dinner"):
        agg = (
            db.query(IntentionAggregate)
            .filter(IntentionAggregate.meal_date == today, IntentionAggregate.session_code == sess)
            .first()
        )
        fc = generate_forecast_for_session(
            db=db,
            meal_date=today,
            session_code=sess,
            eligible_population=pop,
            declared_eating=agg.eating_count if agg else 0,
            total_declarations=agg.total_declarations if agg else 0,
            declared_onsite=agg.onsite_count if agg else 0,
            declared_takeaway=agg.takeaway_count if agg else 0,
            menu_category="special" if today.weekday() == 6 else "regular",
        )
        # Pre-approve breakfast and lunch plans for immediate Kitchen & Hardware demo
        if sess in ("breakfast", "lunch"):
            existing_plan = (
                db.query(PreparationPlan)
                .filter(PreparationPlan.meal_date == today, PreparationPlan.session_code == sess)
                .first()
            )
            if not existing_plan:
                db.add(
                    PreparationPlan(
                        forecast_id=fc.id,
                        meal_date=today,
                        session_code=sess,
                        approved_quantity=fc.recommended_preparation,
                        buffer_quantity=fc.adaptive_buffer,
                        expected_onsite=fc.expected_onsite,
                        expected_takeaway=fc.expected_takeaway,
                        status="approved",
                    )
                )
    db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
        train_and_evaluate_models(db)
        _bootstrap_today_forecasts(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="MessWise AI — Smart Hostel Mess Management API",
    description="AI-Powered Hostel Mess Management System with Demand Forecasting, Adaptive Buffer, Inventory & Simulation",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(student.router)
app.include_router(manager.router)
app.include_router(kitchen.router)
app.include_router(inventory.router)
app.include_router(simulation.router)
app.include_router(hardware.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "MessWise AI Backend"}

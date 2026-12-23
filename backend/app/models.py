from datetime import datetime, date
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from .database import Base


class Profile(Base):
    __tablename__ = "profiles"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(120), nullable=False)
    role = Column(String(20), nullable=False, default="student")  # student, manager, kitchen
    hostel_block = Column(String(50), default="Block A")
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Membership(Base):
    __tablename__ = "memberships"

    id = Column(Integer, primary_key=True, index=True)
    profile_id = Column(Integer, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, unique=True)
    mess_code = Column(String(40), default="MAIN-MESS", nullable=False)
    dietary_preference = Column(String(20), default="veg", nullable=False)
    status = Column(String(20), default="active", nullable=False)
    joined_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class MealSession(Base):
    __tablename__ = "meal_sessions"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(20), unique=True, nullable=False)  # breakfast, lunch, snacks, dinner
    display_name = Column(String(40), nullable=False)
    default_start_time = Column(String(10), nullable=False)
    default_end_time = Column(String(10), nullable=False)
    declaration_cutoff_hours = Column(Integer, default=3, nullable=False)


class EligiblePopulation(Base):
    __tablename__ = "eligible_population"

    id = Column(Integer, primary_key=True, index=True)
    effective_date = Column(Date, unique=True, nullable=False)
    total_students = Column(Integer, nullable=False)
    notes = Column(Text, default="")
    updated_by = Column(Integer, ForeignKey("profiles.id"), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Menu(Base):
    __tablename__ = "menus"
    __table_args__ = (UniqueConstraint("meal_date", "session_code", name="uq_menu_date_session"),)

    id = Column(Integer, primary_key=True, index=True)
    meal_date = Column(Date, nullable=False, index=True)
    session_code = Column(String(20), ForeignKey("meal_sessions.code"), nullable=False)
    menu_category = Column(String(20), default="regular", nullable=False)  # regular, special, light, festive
    declaration_deadline = Column(DateTime, nullable=False)
    is_published = Column(Boolean, default=True, nullable=False)
    created_by = Column(Integer, ForeignKey("profiles.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    items = relationship("MenuItem", back_populates="menu", cascade="all, delete-orphan")


class MenuItem(Base):
    __tablename__ = "menu_items"

    id = Column(Integer, primary_key=True, index=True)
    menu_id = Column(Integer, ForeignKey("menus.id", ondelete="CASCADE"), nullable=False)
    item_name = Column(String(120), nullable=False)
    dietary_type = Column(String(20), default="veg", nullable=False)
    calories_approx = Column(Integer, default=250)

    menu = relationship("Menu", back_populates="items")


class MealIntention(Base):
    __tablename__ = "meal_intentions"
    __table_args__ = (UniqueConstraint("student_id", "meal_date", "session_code", name="uq_student_date_session"),)

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    meal_date = Column(Date, nullable=False, index=True)
    session_code = Column(String(20), ForeignKey("meal_sessions.code"), nullable=False)
    intention = Column(String(20), nullable=False)  # eating, skipping
    dining_mode = Column(String(20), default="onsite", nullable=False)  # onsite, takeaway
    submitted_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class IntentionAggregate(Base):
    __tablename__ = "intention_aggregates"
    __table_args__ = (UniqueConstraint("meal_date", "session_code", name="uq_agg_date_session"),)

    id = Column(Integer, primary_key=True, index=True)
    meal_date = Column(Date, nullable=False, index=True)
    session_code = Column(String(20), ForeignKey("meal_sessions.code"), nullable=False)
    total_declarations = Column(Integer, default=0, nullable=False)
    eating_count = Column(Integer, default=0, nullable=False)
    skipping_count = Column(Integer, default=0, nullable=False)
    onsite_count = Column(Integer, default=0, nullable=False)
    takeaway_count = Column(Integer, default=0, nullable=False)
    participation_rate = Column(Float, default=0.0, nullable=False)
    computed_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class AttendanceTotal(Base):
    __tablename__ = "attendance_totals"
    __table_args__ = (UniqueConstraint("meal_date", "session_code", "is_synthetic", name="uq_att_date_session_syn"),)

    id = Column(Integer, primary_key=True, index=True)
    meal_date = Column(Date, nullable=False, index=True)
    session_code = Column(String(20), ForeignKey("meal_sessions.code"), nullable=False)
    eligible_population = Column(Integer, nullable=False)
    declared_eating = Column(Integer, default=0, nullable=False)
    participation_coverage = Column(Float, default=0.0, nullable=False)
    actual_total = Column(Integer, nullable=False)
    actual_onsite = Column(Integer, nullable=False)
    actual_takeaway = Column(Integer, nullable=False)
    menu_category = Column(String(20), default="regular", nullable=False)
    is_weekend = Column(Boolean, default=False, nullable=False)
    is_holiday = Column(Boolean, default=False, nullable=False)
    is_exam_period = Column(Boolean, default=False, nullable=False)
    is_special_event = Column(Boolean, default=False, nullable=False)
    is_synthetic = Column(Boolean, default=False, nullable=False)
    recorded_by = Column(Integer, ForeignKey("profiles.id"), nullable=True)
    recorded_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class ModelVersion(Base):
    __tablename__ = "model_versions"

    id = Column(Integer, primary_key=True, index=True)
    version_tag = Column(String(50), unique=True, nullable=False)
    algorithm_name = Column(String(80), nullable=False)
    mae = Column(Float, nullable=True)
    rmse = Column(Float, nullable=True)
    mape = Column(Float, nullable=True)
    operational_cost = Column(Float, nullable=True)
    training_rows = Column(Integer, nullable=False)
    is_active = Column(Boolean, default=False, nullable=False)
    metrics_json = Column(Text, default="{}")
    trained_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Forecast(Base):
    __tablename__ = "forecasts"

    id = Column(Integer, primary_key=True, index=True)
    meal_date = Column(Date, nullable=False, index=True)
    session_code = Column(String(20), ForeignKey("meal_sessions.code"), nullable=False)
    eligible_population = Column(Integer, nullable=False)
    declared_eating = Column(Integer, nullable=False)
    participation_coverage = Column(Float, nullable=False)
    baseline_forecast = Column(Integer, nullable=False)
    ml_forecast = Column(Integer, nullable=False)
    coverage_adjusted_estimate = Column(Integer, nullable=False)
    adaptive_buffer = Column(Integer, nullable=False)
    recommended_preparation = Column(Integer, nullable=False)
    expected_onsite = Column(Integer, nullable=False)
    expected_takeaway = Column(Integer, nullable=False)
    is_provisional = Column(Boolean, default=False, nullable=False)
    model_version_id = Column(Integer, ForeignKey("model_versions.id"), nullable=True)
    explanation = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class PreparationPlan(Base):
    __tablename__ = "preparation_plans"
    __table_args__ = (UniqueConstraint("meal_date", "session_code", name="uq_plan_date_session"),)

    id = Column(Integer, primary_key=True, index=True)
    forecast_id = Column(Integer, ForeignKey("forecasts.id"), nullable=True)
    meal_date = Column(Date, nullable=False, index=True)
    session_code = Column(String(20), ForeignKey("meal_sessions.code"), nullable=False)
    approved_quantity = Column(Integer, nullable=False)
    buffer_quantity = Column(Integer, nullable=False)
    expected_onsite = Column(Integer, nullable=False)
    expected_takeaway = Column(Integer, nullable=False)
    status = Column(String(20), default="pending", nullable=False)  # pending, approved, in_progress, completed
    approved_by = Column(Integer, ForeignKey("profiles.id"), nullable=True)
    approved_at = Column(DateTime, nullable=True)


class PreparationLog(Base):
    __tablename__ = "preparation_logs"

    id = Column(Integer, primary_key=True, index=True)
    plan_id = Column(Integer, ForeignKey("preparation_plans.id", ondelete="CASCADE"), nullable=False)
    actual_prepared_qty = Column(Integer, nullable=False)
    logged_by = Column(Integer, ForeignKey("profiles.id"), nullable=True)
    logged_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class FoodOutcome(Base):
    __tablename__ = "food_outcomes"
    __table_args__ = (UniqueConstraint("meal_date", "session_code", name="uq_outcome_date_session"),)

    id = Column(Integer, primary_key=True, index=True)
    meal_date = Column(Date, nullable=False, index=True)
    session_code = Column(String(20), ForeignKey("meal_sessions.code"), nullable=False)
    food_prepared = Column(Integer, nullable=False)
    food_served = Column(Integer, nullable=False)
    remaining_food = Column(Integer, nullable=False)
    food_wasted = Column(Integer, nullable=False)
    food_shortage = Column(Integer, nullable=False)
    reason = Column(Text, default="")
    recorded_by = Column(Integer, ForeignKey("profiles.id"), nullable=True)
    recorded_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Ingredient(Base):
    __tablename__ = "ingredients"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    category = Column(String(50), nullable=False)
    unit = Column(String(20), nullable=False)
    available_stock = Column(Float, default=0.0, nullable=False)
    min_threshold = Column(Float, default=10.0, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Recipe(Base):
    __tablename__ = "recipes"

    id = Column(Integer, primary_key=True, index=True)
    session_code = Column(String(20), ForeignKey("meal_sessions.code"), nullable=False)
    name = Column(String(120), nullable=False)
    base_servings = Column(Integer, default=100, nullable=False)

    ingredients = relationship("RecipeIngredient", back_populates="recipe", cascade="all, delete-orphan")


class RecipeIngredient(Base):
    __tablename__ = "recipe_ingredients"

    id = Column(Integer, primary_key=True, index=True)
    recipe_id = Column(Integer, ForeignKey("recipes.id", ondelete="CASCADE"), nullable=False)
    ingredient_id = Column(Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False)
    qty_per_100_servings = Column(Float, nullable=False)

    recipe = relationship("Recipe", back_populates="ingredients")
    ingredient = relationship("Ingredient")


class StockBatch(Base):
    __tablename__ = "stock_batches"

    id = Column(Integer, primary_key=True, index=True)
    ingredient_id = Column(Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False)
    quantity = Column(Float, nullable=False)
    unit_cost = Column(Float, default=0.0)
    received_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    expiry_date = Column(Date, nullable=True)


class StockMovement(Base):
    __tablename__ = "stock_movements"

    id = Column(Integer, primary_key=True, index=True)
    ingredient_id = Column(Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False)
    movement_type = Column(String(20), nullable=False)  # addition, consumption, adjustment
    quantity_delta = Column(Float, nullable=False)
    notes = Column(Text, default="")
    performed_by = Column(Integer, ForeignKey("profiles.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class DailyIndent(Base):
    __tablename__ = "daily_indents"

    id = Column(Integer, primary_key=True, index=True)
    indent_date = Column(Date, nullable=False, index=True)
    session_code = Column(String(20), ForeignKey("meal_sessions.code"), nullable=False)
    planned_servings = Column(Integer, nullable=False)
    items_json = Column(Text, nullable=False)
    generated_by = Column(Integer, ForeignKey("profiles.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class FeedbackAggregate(Base):
    __tablename__ = "feedback_aggregates"
    __table_args__ = (UniqueConstraint("meal_date", "session_code", name="uq_feedback_date_session"),)

    id = Column(Integer, primary_key=True, index=True)
    meal_date = Column(Date, nullable=False, index=True)
    session_code = Column(String(20), ForeignKey("meal_sessions.code"), nullable=False)
    quality_avg = Column(Float, default=0.0, nullable=False)
    quantity_avg = Column(Float, default=0.0, nullable=False)
    menu_avg = Column(Float, default=0.0, nullable=False)
    overall_avg = Column(Float, default=0.0, nullable=False)
    response_count = Column(Integer, default=0, nullable=False)


class Announcement(Base):
    __tablename__ = "announcements"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    priority = Column(String(20), default="normal", nullable=False)
    published_by = Column(Integer, ForeignKey("profiles.id"), nullable=True)
    published_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Device(Base):
    __tablename__ = "devices"

    id = Column(Integer, primary_key=True, index=True)
    device_code = Column(String(50), unique=True, nullable=False)
    location = Column(String(100), nullable=False)
    is_simulated = Column(Boolean, default=True, nullable=False)
    connection_status = Column(String(30), default="simulated_online", nullable=False)
    last_heartbeat = Column(DateTime, default=datetime.utcnow, nullable=False)


class DeviceUpdate(Base):
    __tablename__ = "device_updates"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(Integer, ForeignKey("devices.id", ondelete="CASCADE"), nullable=False)
    payload_json = Column(Text, nullable=False)
    sent_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id = Column(Integer, primary_key=True, index=True)
    parameters_json = Column(Text, nullable=False)
    results_json = Column(Text, nullable=False)
    is_synthetic = Column(Boolean, default=True, nullable=False)
    created_by = Column(Integer, ForeignKey("profiles.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_id = Column(Integer, ForeignKey("profiles.id"), nullable=True)
    actor_role = Column(String(20), nullable=True)
    action = Column(String(80), nullable=False)
    resource = Column(String(80), nullable=False)
    details = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

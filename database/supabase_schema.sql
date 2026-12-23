-- MessWise AI — PostgreSQL & Supabase Schema with Row Level Security (RLS)
-- Compatible with Supabase PostgreSQL 15+

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles & Memberships
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('student', 'manager', 'kitchen')),
    hostel_block TEXT DEFAULT 'Block A',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS memberships (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    mess_code TEXT NOT NULL DEFAULT 'MAIN-MESS',
    dietary_preference TEXT DEFAULT 'veg',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'graduated')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Meal Sessions & Eligible Population
CREATE TABLE IF NOT EXISTS meal_sessions (
    id SERIAL PRIMARY KEY,
    code TEXT UNIQUE NOT NULL CHECK (code IN ('breakfast', 'lunch', 'snacks', 'dinner')),
    display_name TEXT NOT NULL,
    default_start_time TIME NOT NULL,
    default_end_time TIME NOT NULL,
    declaration_cutoff_hours INT NOT NULL DEFAULT 3
);

CREATE TABLE IF NOT EXISTS eligible_population (
    id SERIAL PRIMARY KEY,
    effective_date DATE NOT NULL UNIQUE,
    total_students INT NOT NULL CHECK (total_students > 0),
    notes TEXT,
    updated_by UUID REFERENCES profiles(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Menus & Menu Items
CREATE TABLE IF NOT EXISTS menus (
    id SERIAL PRIMARY KEY,
    meal_date DATE NOT NULL,
    session_code TEXT NOT NULL REFERENCES meal_sessions(code),
    menu_category TEXT NOT NULL DEFAULT 'regular' CHECK (menu_category IN ('regular', 'special', 'light', 'festive')),
    declaration_deadline TIMESTAMPTZ NOT NULL,
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (meal_date, session_code)
);

CREATE TABLE IF NOT EXISTS menu_items (
    id SERIAL PRIMARY KEY,
    menu_id INT NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
    item_name TEXT NOT NULL,
    dietary_type TEXT NOT NULL DEFAULT 'veg' CHECK (dietary_type IN ('veg', 'non_veg', 'vegan')),
    calories_approx INT
);

-- 4. Student Meal Intentions (Strictly private per student)
CREATE TABLE IF NOT EXISTS meal_intentions (
    id SERIAL PRIMARY KEY,
    student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    meal_date DATE NOT NULL,
    session_code TEXT NOT NULL REFERENCES meal_sessions(code),
    intention TEXT NOT NULL CHECK (intention IN ('eating', 'skipping')),
    dining_mode TEXT NOT NULL DEFAULT 'onsite' CHECK (dining_mode IN ('onsite', 'takeaway')),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, meal_date, session_code)
);

CREATE TABLE IF NOT EXISTS intention_aggregates (
    id SERIAL PRIMARY KEY,
    meal_date DATE NOT NULL,
    session_code TEXT NOT NULL REFERENCES meal_sessions(code),
    total_declarations INT NOT NULL DEFAULT 0,
    eating_count INT NOT NULL DEFAULT 0,
    skipping_count INT NOT NULL DEFAULT 0,
    onsite_count INT NOT NULL DEFAULT 0,
    takeaway_count INT NOT NULL DEFAULT 0,
    participation_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (meal_date, session_code)
);

-- 5. Historical Attendance & Outcomes (Aggregate Only)
CREATE TABLE IF NOT EXISTS attendance_totals (
    id SERIAL PRIMARY KEY,
    meal_date DATE NOT NULL,
    session_code TEXT NOT NULL REFERENCES meal_sessions(code),
    eligible_population INT NOT NULL,
    actual_total INT NOT NULL,
    actual_onsite INT NOT NULL,
    actual_takeaway INT NOT NULL,
    is_weekend BOOLEAN NOT NULL DEFAULT FALSE,
    is_holiday BOOLEAN NOT NULL DEFAULT FALSE,
    is_exam_period BOOLEAN NOT NULL DEFAULT FALSE,
    is_special_event BOOLEAN NOT NULL DEFAULT FALSE,
    is_synthetic BOOLEAN NOT NULL DEFAULT FALSE,
    recorded_by UUID REFERENCES profiles(id),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (meal_date, session_code, is_synthetic)
);

-- 6. ML Model Versions, Forecasts & Preparation Plans
CREATE TABLE IF NOT EXISTS model_versions (
    id SERIAL PRIMARY KEY,
    version_tag TEXT UNIQUE NOT NULL,
    algorithm_name TEXT NOT NULL,
    mae NUMERIC(8,3),
    rmse NUMERIC(8,3),
    mape NUMERIC(8,3),
    training_rows INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    trained_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS forecasts (
    id SERIAL PRIMARY KEY,
    meal_date DATE NOT NULL,
    session_code TEXT NOT NULL REFERENCES meal_sessions(code),
    eligible_population INT NOT NULL,
    declared_eating INT NOT NULL,
    participation_coverage NUMERIC(5,2) NOT NULL,
    baseline_forecast INT NOT NULL,
    ml_forecast INT NOT NULL,
    coverage_adjusted_estimate INT NOT NULL,
    adaptive_buffer INT NOT NULL,
    recommended_preparation INT NOT NULL,
    expected_onsite INT NOT NULL,
    expected_takeaway INT NOT NULL,
    is_provisional BOOLEAN NOT NULL DEFAULT FALSE,
    model_version_id INT REFERENCES model_versions(id),
    explanation TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS preparation_plans (
    id SERIAL PRIMARY KEY,
    forecast_id INT REFERENCES forecasts(id),
    meal_date DATE NOT NULL,
    session_code TEXT NOT NULL REFERENCES meal_sessions(code),
    approved_quantity INT NOT NULL,
    buffer_quantity INT NOT NULL,
    expected_onsite INT NOT NULL,
    expected_takeaway INT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'in_progress', 'completed')),
    approved_by UUID REFERENCES profiles(id),
    approved_at TIMESTAMPTZ,
    UNIQUE (meal_date, session_code)
);

CREATE TABLE IF NOT EXISTS preparation_logs (
    id SERIAL PRIMARY KEY,
    plan_id INT NOT NULL REFERENCES preparation_plans(id) ON DELETE CASCADE,
    actual_prepared_qty INT NOT NULL,
    logged_by UUID REFERENCES profiles(id),
    logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS food_outcomes (
    id SERIAL PRIMARY KEY,
    meal_date DATE NOT NULL,
    session_code TEXT NOT NULL REFERENCES meal_sessions(code),
    food_prepared INT NOT NULL,
    food_served INT NOT NULL,
    remaining_food INT NOT NULL,
    food_wasted INT NOT NULL,
    food_shortage INT NOT NULL,
    reason TEXT,
    recorded_by UUID REFERENCES profiles(id),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (meal_date, session_code)
);

-- 7. Inventory, Recipes & Daily Indents
CREATE TABLE IF NOT EXISTS ingredients (
    id SERIAL PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    category TEXT NOT NULL,
    unit TEXT NOT NULL,
    available_stock NUMERIC(12,3) NOT NULL DEFAULT 0,
    min_threshold NUMERIC(12,3) NOT NULL DEFAULT 10,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recipes (
    id SERIAL PRIMARY KEY,
    session_code TEXT NOT NULL REFERENCES meal_sessions(code),
    name TEXT NOT NULL,
    base_servings INT NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS recipe_ingredients (
    id SERIAL PRIMARY KEY,
    recipe_id INT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    ingredient_id INT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
    qty_per_100_servings NUMERIC(12,3) NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_batches (
    id SERIAL PRIMARY KEY,
    ingredient_id INT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
    quantity NUMERIC(12,3) NOT NULL,
    unit_cost NUMERIC(10,2) DEFAULT 0,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expiry_date DATE
);

CREATE TABLE IF NOT EXISTS stock_movements (
    id SERIAL PRIMARY KEY,
    ingredient_id INT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('addition', 'consumption', 'adjustment')),
    quantity_delta NUMERIC(12,3) NOT NULL,
    notes TEXT,
    performed_by UUID REFERENCES profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daily_indents (
    id SERIAL PRIMARY KEY,
    indent_date DATE NOT NULL,
    session_code TEXT NOT NULL REFERENCES meal_sessions(code),
    planned_servings INT NOT NULL,
    items_json JSONB NOT NULL,
    generated_by UUID REFERENCES profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Feedback, Announcements, Hardware Simulation, Simulation Runs & Audit Logs
CREATE TABLE IF NOT EXISTS feedback_aggregates (
    id SERIAL PRIMARY KEY,
    meal_date DATE NOT NULL,
    session_code TEXT NOT NULL REFERENCES meal_sessions(code),
    quality_avg NUMERIC(3,2) NOT NULL,
    quantity_avg NUMERIC(3,2) NOT NULL,
    menu_avg NUMERIC(3,2) NOT NULL,
    overall_avg NUMERIC(3,2) NOT NULL,
    response_count INT NOT NULL DEFAULT 0,
    UNIQUE (meal_date, session_code)
);

CREATE TABLE IF NOT EXISTS announcements (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
    published_by UUID REFERENCES profiles(id),
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS devices (
    id SERIAL PRIMARY KEY,
    device_code TEXT UNIQUE NOT NULL,
    location TEXT NOT NULL,
    is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
    connection_status TEXT NOT NULL DEFAULT 'simulated_online',
    last_heartbeat TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS device_updates (
    id SERIAL PRIMARY KEY,
    device_id INT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    payload_json JSONB NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS simulation_runs (
    id SERIAL PRIMARY KEY,
    parameters_json JSONB NOT NULL,
    results_json JSONB NOT NULL,
    is_synthetic BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    actor_id UUID REFERENCES profiles(id),
    actor_role TEXT,
    action TEXT NOT NULL,
    resource TEXT NOT NULL,
    details TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_meal_intentions_date_session ON meal_intentions(meal_date, session_code);
CREATE INDEX IF NOT EXISTS idx_attendance_date_session ON attendance_totals(meal_date, session_code);
CREATE INDEX IF NOT EXISTS idx_forecasts_date_session ON forecasts(meal_date, session_code);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_intentions ENABLE ROW LEVEL SECURITY;
ALTER TABLE preparation_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Default-deny & Role-scoped RLS Policies
CREATE POLICY "Users can read own profile" ON profiles
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Students can manage own meal intentions" ON meal_intentions
    FOR ALL USING (auth.uid() = student_id);

CREATE POLICY "Managers can read all preparation plans" ON preparation_plans
    FOR ALL USING (
        EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'manager')
    );

CREATE POLICY "Kitchen staff can view approved preparation plans" ON preparation_plans
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('kitchen', 'manager'))
    );

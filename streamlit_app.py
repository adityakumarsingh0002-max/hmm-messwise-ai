from datetime import date, datetime, timedelta
import json
from pathlib import Path
import sys

import pandas as pd
import streamlit as st

# Add backend/ to sys.path so we reuse the exact existing database, models, security, and ML forecaster
ROOT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import Base, SessionLocal, engine
from app.ml.forecaster import generate_forecast_for_session, train_and_evaluate_models
from app.models import (
    Announcement,
    AttendanceTotal,
    AuditLog,
    DailyIndent,
    EligiblePopulation,
    FeedbackAggregate,
    FoodOutcome,
    Forecast,
    Ingredient,
    IntentionAggregate,
    MealIntention,
    Membership,
    Menu,
    MenuItem,
    ModelVersion,
    PreparationLog,
    PreparationPlan,
    Profile,
    Recipe,
    StockBatch,
    StockMovement,
)
from app.routers.student import _recompute_intention_aggregate
from app.seed import seed_database
from app.security import hash_password, log_audit, verify_password

st.set_page_config(
    page_title="MessWise AI — HM&M Smart Hostel Mess",
    page_icon="🍽️",
    layout="wide",
    initial_sidebar_state="expanded",
)


@st.cache_resource
def init_system():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
        train_and_evaluate_models(db)
        today = date.today()
        if db.query(Forecast).filter(Forecast.meal_date == today).count() == 0:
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
                if sess in ("breakfast", "lunch"):
                    if not db.query(PreparationPlan).filter(PreparationPlan.meal_date == today, PreparationPlan.session_code == sess).first():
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
    finally:
        db.close()
    return True


init_system()


def get_session():
    return SessionLocal()


def render_auth():
    st.title("MessWise AI — Smart Hostel Mess Management")
    st.caption("BMSIT&M | IDT Team 12 · AI Demand Forecasting, Kitchen Planning & Inventory")

    tab_login, tab_reg = st.tabs(["Sign In", "Student Register"])

    with tab_login:
        col1, col2 = st.columns([2, 1])
        with col1:
            with st.form("login_form"):
                default_email = st.session_state.get("prefill_email", "")
                default_pw = st.session_state.get("prefill_pw", "")
                email = st.text_input("Email Address", value=default_email, placeholder="you@messwise.edu")
                password = st.text_input("Password", value=default_pw, type="password")
                submitted = st.form_submit_button("Sign In", type="primary", use_container_width=True)
                if submitted:
                    db = get_session()
                    try:
                        user = db.query(Profile).filter(Profile.email == email.strip().lower()).first()
                        if not user or not verify_password(password, user.password_hash):
                            st.error("Invalid email or password.")
                        elif not user.is_active:
                            st.error("Account is deactivated.")
                        else:
                            st.session_state["user"] = {
                                "id": user.id,
                                "email": user.email,
                                "full_name": user.full_name,
                                "role": user.role,
                                "hostel_block": user.hostel_block,
                            }
                            log_audit(db, user, "LOGIN", "streamlit_auth", f"Logged in ({user.role})")
                            st.rerun()
                    finally:
                        db.close()

        with col2:
            st.markdown("**Quick Demo Accounts**")
            if st.button("Fill Student Demo", use_container_width=True):
                st.session_state["prefill_email"] = "student@messwise.edu"
                st.session_state["prefill_pw"] = "Student@123"
                st.rerun()
            if st.button("Fill Manager Demo", use_container_width=True):
                st.session_state["prefill_email"] = "manager@messwise.edu"
                st.session_state["prefill_pw"] = "Manager@123"
                st.rerun()
            if st.button("Fill Kitchen Demo", use_container_width=True):
                st.session_state["prefill_email"] = "kitchen@messwise.edu"
                st.session_state["prefill_pw"] = "Kitchen@123"
                st.rerun()

    with tab_reg:
        with st.form("reg_form"):
            full_name = st.text_input("Full Name")
            hostel_block = st.selectbox("Hostel Block", ["Block A", "Block B", "Block C", "Block D"])
            reg_email = st.text_input("Email Address")
            reg_pw = st.text_input("Password (min 6 chars)", type="password")
            reg_sub = st.form_submit_button("Create Student Account", type="primary")
            if reg_sub:
                if len(reg_pw) < 6 or "@" not in reg_email:
                    st.error("Enter a valid email and a password of at least 6 characters.")
                else:
                    db = get_session()
                    try:
                        em = reg_email.strip().lower()
                        if db.query(Profile).filter(Profile.email == em).first():
                            st.error("An account with this email already exists.")
                        else:
                            u = Profile(
                                email=em,
                                password_hash=hash_password(reg_pw),
                                full_name=full_name.strip(),
                                role="student",
                                hostel_block=hostel_block,
                            )
                            db.add(u)
                            db.flush()
                            db.add(Membership(profile_id=u.id, mess_code="MAIN-MESS", dietary_preference="veg", status="active"))
                            db.commit()
                            db.refresh(u)
                            log_audit(db, u, "REGISTER", "profiles", f"Registered student {em}")
                            st.session_state["user"] = {
                                "id": u.id,
                                "email": u.email,
                                "full_name": u.full_name,
                                "role": u.role,
                                "hostel_block": u.hostel_block,
                            }
                            st.rerun()
                    finally:
                        db.close()


def page_student_portal(user):
    st.header("Student Meal Declaration Portal")
    st.info("Declarations are **optional**. Your individual choices are private and never shown to other students.")

    db = get_session()
    try:
        today = date.today()
        menus = (
            db.query(Menu)
            .filter(Menu.is_published == True, Menu.meal_date >= today)
            .order_by(Menu.meal_date.asc(), Menu.id.asc())
            .all()
        )
        if not menus:
            st.warning("No published menus available for today or upcoming dates.")
            return

        dates = sorted({m.meal_date for m in menus})
        selected_date = st.selectbox("Select Date", dates, format_func=lambda d: d.isoformat())
        day_menus = [m for m in menus if m.meal_date == selected_date]

        my_ints = {
            (i.meal_date, i.session_code): i
            for i in db.query(MealIntention).filter(MealIntention.student_id == user["id"], MealIntention.meal_date == selected_date).all()
        }

        cols = st.columns(2)
        for idx, m in enumerate(day_menus):
            with cols[idx % 2]:
                with st.container(border=True):
                    st.subheader(f"{m.session_code.capitalize()} ({m.menu_category})")
                    is_locked = datetime.now() > m.declaration_deadline
                    st.caption(f"Cutoff: {m.declaration_deadline.strftime('%Y-%m-%d %H:%M')} · {'LOCKED' if is_locked else 'Open'}")
                    for it in m.items:
                        st.write(f"• {it.item_name} ({it.calories_approx} kcal)")

                    mine = my_ints.get((m.meal_date, m.session_code))
                    status_txt = f"{mine.intention} ({mine.dining_mode})" if mine else "Not declared (Optional)"
                    st.markdown(f"**Your Status:** `{status_txt}`")

                    b1, b2, b3 = st.columns(3)
                    if b1.button("Eat On-Site", key=f"on_{m.id}", disabled=is_locked, use_container_width=True):
                        _save_student_intention(db, user, m.meal_date, m.session_code, "eating", "onsite")
                        st.rerun()
                    if b2.button("Takeaway", key=f"tk_{m.id}", disabled=is_locked, use_container_width=True):
                        _save_student_intention(db, user, m.meal_date, m.session_code, "eating", "takeaway")
                        st.rerun()
                    if b3.button("Skipping", key=f"sk_{m.id}", disabled=is_locked, use_container_width=True):
                        _save_student_intention(db, user, m.meal_date, m.session_code, "skipping", "onsite")
                        st.rerun()
    finally:
        db.close()


def _save_student_intention(db, user, meal_date, session_code, intention, dining_mode):
    existing = (
        db.query(MealIntention)
        .filter(MealIntention.student_id == user["id"], MealIntention.meal_date == meal_date, MealIntention.session_code == session_code)
        .first()
    )
    if existing:
        existing.intention = intention
        existing.dining_mode = dining_mode if intention == "eating" else "onsite"
        existing.updated_at = datetime.utcnow()
    else:
        db.add(
            MealIntention(
                student_id=user["id"],
                meal_date=meal_date,
                session_code=session_code,
                intention=intention,
                dining_mode=dining_mode if intention == "eating" else "onsite",
            )
        )
    db.commit()
    _recompute_intention_aggregate(db, meal_date, session_code)
    st.success(f"Saved {session_code.upper()} on {meal_date}: {intention} ({dining_mode})")


def page_manager_dashboard():
    st.header("Mess Manager Dashboard")
    db = get_session()
    try:
        d = date.today()
        pop_row = db.query(EligiblePopulation).order_by(EligiblePopulation.effective_date.desc()).first()
        eligible_pop = pop_row.total_students if pop_row else 128

        aggs = {a.session_code: a for a in db.query(IntentionAggregate).filter(IntentionAggregate.meal_date == d).all()}
        fc_map = {}
        for f in db.query(Forecast).filter(Forecast.meal_date == d).order_by(Forecast.id.desc()).all():
            if f.session_code not in fc_map:
                fc_map[f.session_code] = f
        plan_map = {p.session_code: p for p in db.query(PreparationPlan).filter(PreparationPlan.meal_date == d).all()}
        recent_outcomes = db.query(FoodOutcome).order_by(FoodOutcome.meal_date.desc()).limit(28).all()

        rows = []
        tot_decl, tot_pred, tot_rec = 0, 0, 0
        for sess in ("breakfast", "lunch", "snacks", "dinner"):
            agg = aggs.get(sess)
            fc = fc_map.get(sess)
            plan = plan_map.get(sess)
            decl_e = agg.eating_count if agg else 0
            decl_t = agg.total_declarations if agg else 0
            cov = agg.participation_rate if agg else 0.0
            pred = fc.coverage_adjusted_estimate if fc else 0
            rec = fc.recommended_preparation if fc else 0
            buf = fc.adaptive_buffer if fc else 0
            tot_decl += decl_t
            tot_pred += pred
            tot_rec += rec
            rows.append({
                "Session": sess.capitalize(),
                "Declared Eating": decl_e,
                "Coverage %": cov,
                "Predicted Demand": pred,
                "Adaptive Buffer": buf,
                "Recommended Prep": rec,
                "Plan Status": plan.status if plan else "not_approved",
            })

        k1, k2, k3, k4, k5, k6 = st.columns(6)
        k1.metric("Eligible Pop", eligible_pop)
        k2.metric("Today Declarations", tot_decl)
        k3.metric("Predicted Demand", tot_pred)
        k4.metric("Recommended Prep", tot_rec)
        k5.metric("7d Surplus", sum(o.remaining_food for o in recent_outcomes))
        k6.metric("7d Shortage", sum(o.food_shortage for o in recent_outcomes))

        df = pd.DataFrame(rows)
        st.subheader("Today's Declared vs Predicted vs Recommended Prep")
        st.bar_chart(df.set_index("Session")[["Declared Eating", "Predicted Demand", "Recommended Prep"]])
        st.dataframe(df, use_container_width=True, hide_index=True)
    finally:
        db.close()


def page_forecasting(user):
    st.header("AI Demand Forecasting & Adaptive Buffer")
    db = get_session()
    try:
        c1, c2, c3, c4, c5 = st.columns(5)
        target_date = c1.date_input("Target Date", value=date.today())
        sess = c2.selectbox("Meal Session", ["breakfast", "lunch", "snacks", "dinner"], index=1)
        is_hol = c3.checkbox("Holiday")
        is_exam = c4.checkbox("Exam Period")
        is_spec = c5.checkbox("Special Event")

        b1, b2 = st.columns([1, 1])
        run_btn = b1.button("Generate Forecast", type="primary", use_container_width=True)
        retrain_btn = b2.button("Retrain ML Models", use_container_width=True)

        if retrain_btn:
            res = train_and_evaluate_models(db)
            st.success(f"Models retrained! Active model: {res.get('selected_model')} ({res.get('version_tag')})")

        if run_btn or "last_fc" not in st.session_state:
            pop_row = db.query(EligiblePopulation).order_by(EligiblePopulation.effective_date.desc()).first()
            pop = pop_row.total_students if pop_row else 128
            agg = db.query(IntentionAggregate).filter(IntentionAggregate.meal_date == target_date, IntentionAggregate.session_code == sess).first()
            menu = db.query(Menu).filter(Menu.meal_date == target_date, Menu.session_code == sess).first()
            fc = generate_forecast_for_session(
                db=db,
                meal_date=target_date,
                session_code=sess,
                eligible_population=pop,
                declared_eating=agg.eating_count if agg else 0,
                total_declarations=agg.total_declarations if agg else 0,
                declared_onsite=agg.onsite_count if agg else 0,
                declared_takeaway=agg.takeaway_count if agg else 0,
                menu_category=menu.menu_category if menu else "regular",
                is_holiday=is_hol,
                is_exam_period=is_exam,
                is_special_event=is_spec,
            )
            st.session_state["last_fc"] = {
                "id": fc.id,
                "meal_date": fc.meal_date,
                "session_code": fc.session_code,
                "eligible_population": fc.eligible_population,
                "declared_eating": fc.declared_eating,
                "coverage": fc.participation_coverage,
                "baseline": fc.baseline_forecast,
                "ml": fc.ml_forecast,
                "adjusted": fc.coverage_adjusted_estimate,
                "buffer": fc.adaptive_buffer,
                "recommended": fc.recommended_preparation,
                "onsite": fc.expected_onsite,
                "takeaway": fc.expected_takeaway,
                "explanation": fc.explanation,
            }

        fc_data = st.session_state.get("last_fc")
        if fc_data:
            m1, m2, m3, m4 = st.columns(4)
            m1.metric("Declared / Eligible", f"{fc_data['declared_eating']} / {fc_data['eligible_population']}", f"{fc_data['coverage']}% coverage")
            m2.metric("ML vs Baseline", fc_data["ml"], f"Baseline: {fc_data['baseline']}")
            m3.metric("Coverage-Adjusted", fc_data["adjusted"], f"On-site {fc_data['onsite']} | TK {fc_data['takeaway']}")
            m4.metric("Recommended Prep", fc_data["recommended"], f"+{fc_data['buffer']} buffer")
            st.info(fc_data["explanation"])

            if st.button("Approve & Send to Kitchen", type="primary"):
                plan = db.query(PreparationPlan).filter(PreparationPlan.meal_date == fc_data["meal_date"], PreparationPlan.session_code == fc_data["session_code"]).first()
                if plan:
                    plan.approved_quantity = fc_data["recommended"]
                    plan.buffer_quantity = fc_data["buffer"]
                    plan.expected_onsite = fc_data["onsite"]
                    plan.expected_takeaway = fc_data["takeaway"]
                    plan.status = "approved"
                    plan.approved_by = user["id"]
                    plan.approved_at = datetime.utcnow()
                else:
                    db.add(PreparationPlan(
                        forecast_id=fc_data["id"],
                        meal_date=fc_data["meal_date"],
                        session_code=fc_data["session_code"],
                        approved_quantity=fc_data["recommended"],
                        buffer_quantity=fc_data["buffer"],
                        expected_onsite=fc_data["onsite"],
                        expected_takeaway=fc_data["takeaway"],
                        status="approved",
                        approved_by=user["id"],
                        approved_at=datetime.utcnow(),
                    ))
                db.commit()
                st.success("Preparation plan approved and sent to Kitchen Dashboard.")

        mv = db.query(ModelVersion).order_by(ModelVersion.trained_at.desc()).first()
        if mv:
            st.subheader(f"Model Validation Comparison ({mv.algorithm_name} · {mv.version_tag})")
            st.dataframe(pd.DataFrame(json.loads(mv.metrics_json or "[]")), use_container_width=True, hide_index=True)
    finally:
        db.close()


def page_kitchen(user):
    st.header("Kitchen Preparation Dashboard")
    db = get_session()
    try:
        d = date.today()
        plans = {p.session_code: p for p in db.query(PreparationPlan).filter(PreparationPlan.meal_date == d).all()}
        recipes = {r.session_code: r for r in db.query(Recipe).all()}
        cols = st.columns(2)
        for idx, sess in enumerate(("breakfast", "lunch", "snacks", "dinner")):
            plan = plans.get(sess)
            rec = recipes.get(sess)
            with cols[idx % 2]:
                with st.container(border=True):
                    st.subheader(f"{sess.capitalize()} — {plan.status.upper() if plan else 'AWAITING APPROVAL'}")
                    k1, k2, k3 = st.columns(3)
                    k1.metric("Prep Target", plan.approved_quantity if plan else 0, f"+{plan.buffer_quantity if plan else 0} buf")
                    k2.metric("On-Site", plan.expected_onsite if plan else 0)
                    k3.metric("Takeaway", plan.expected_takeaway if plan else 0)

                    if plan and rec:
                        scale = plan.approved_quantity / float(rec.base_servings or 100)
                        ing_rows = [{"Ingredient": ri.ingredient.name, "Required": f"{round(ri.qty_per_100_servings * scale, 2)} {ri.ingredient.unit}"} for ri in rec.ingredients]
                        st.dataframe(pd.DataFrame(ing_rows), use_container_width=True, hide_index=True)

                    if plan:
                        c1, c2 = st.columns(2)
                        if c1.button("Start Cooking", key=f"cook_{sess}", use_container_width=True):
                            plan.status = "in_progress"
                            db.commit()
                            st.rerun()
                        if c2.button("Mark Ready", key=f"ready_{sess}", use_container_width=True):
                            plan.status = "completed"
                            db.commit()
                            st.rerun()
    finally:
        db.close()


def page_menus(user):
    st.header("Menu Management")
    db = get_session()
    try:
        with st.form("menu_form"):
            c1, c2, c3, c4 = st.columns(4)
            m_date = c1.date_input("Meal Date", value=date.today())
            m_sess = c2.selectbox("Session", ["breakfast", "lunch", "snacks", "dinner"])
            m_cat = c3.selectbox("Category", ["regular", "special", "light", "festive"])
            m_pub = c4.checkbox("Published", value=True)
            items_str = st.text_input("Menu Items (comma-separated)", value="Steamed Rice, Phulka, Dal Tadka, Paneer Masala")
            if st.form_submit_button("Save Menu", type="primary"):
                menu = db.query(Menu).filter(Menu.meal_date == m_date, Menu.session_code == m_sess).first()
                deadline = datetime(m_date.year, m_date.month, m_date.day, 10, 0, 0)
                if menu:
                    menu.menu_category = m_cat
                    menu.is_published = m_pub
                    menu.declaration_deadline = deadline
                    db.query(MenuItem).filter(MenuItem.menu_id == menu.id).delete()
                else:
                    menu = Menu(meal_date=m_date, session_code=m_sess, menu_category=m_cat, declaration_deadline=deadline, is_published=m_pub, created_by=user["id"])
                    db.add(menu)
                    db.flush()
                for nm in [x.strip() for x in items_str.split(",") if x.strip()]:
                    db.add(MenuItem(menu_id=menu.id, item_name=nm, dietary_type="veg", calories_approx=280))
                db.commit()
                st.success("Menu saved successfully.")

        menus = db.query(Menu).order_by(Menu.meal_date.desc()).limit(30).all()
        st.dataframe(
            pd.DataFrame([
                {
                    "Date": m.meal_date.isoformat(),
                    "Session": m.session_code,
                    "Category": m.menu_category,
                    "Published": m.is_published,
                    "Items": ", ".join(i.item_name for i in m.items),
                }
                for m in menus
            ]),
            use_container_width=True,
            hide_index=True,
        )
    finally:
        db.close()


def page_inventory(user):
    st.header("Inventory & Daily Indent Module")
    db = get_session()
    try:
        ings = db.query(Ingredient).order_by(Ingredient.category, Ingredient.name).all()
        low = [i for i in ings if i.available_stock <= i.min_threshold]
        if low:
            st.warning(f"Low Stock Alert ({len(low)} items): " + ", ".join(f"{i.name} ({i.available_stock} {i.unit})" for i in low))

        t1, t2 = st.tabs(["Inventory Stock", "Daily Indent Calculator"])
        with t1:
            st.dataframe(
                pd.DataFrame([
                    {
                        "Name": i.name,
                        "Category": i.category,
                        "Available": f"{round(i.available_stock, 2)} {i.unit}",
                        "Min Threshold": f"{round(i.min_threshold, 2)} {i.unit}",
                        "Status": "Low Stock" if i.available_stock <= i.min_threshold else "Healthy",
                    }
                    for i in ings
                ]),
                use_container_width=True,
                hide_index=True,
            )
            with st.form("stock_move"):
                c1, c2, c3 = st.columns(3)
                ing_choice = c1.selectbox("Ingredient", ings, format_func=lambda i: f"{i.name} ({i.unit})")
                m_type = c2.selectbox("Movement", ["addition", "consumption", "adjustment"])
                qty = c3.number_input("Quantity", min_value=0.1, value=10.0)
                if st.form_submit_button("Apply Stock Update", type="primary"):
                    if m_type == "addition":
                        ing_choice.available_stock += qty
                    elif m_type == "consumption":
                        if ing_choice.available_stock < qty:
                            st.error("Insufficient stock.")
                            st.stop()
                        ing_choice.available_stock -= qty
                    else:
                        ing_choice.available_stock = qty
                    db.add(StockMovement(ingredient_id=ing_choice.id, movement_type=m_type, quantity_delta=qty, performed_by=user["id"]))
                    db.commit()
                    st.success("Stock updated.")
                    st.rerun()

        with t2:
            c1, c2, c3 = st.columns(3)
            ind_date = c1.date_input("Indent Date", value=date.today())
            ind_sess = c2.selectbox("Session", ["breakfast", "lunch", "snacks", "dinner"], index=1)
            servings = c3.number_input("Planned Servings", min_value=1, value=67)
            rec = db.query(Recipe).filter(Recipe.session_code == ind_sess).first()
            if rec:
                scale = servings / float(rec.base_servings or 100)
                rows = []
                for ri in rec.ingredients:
                    ing = ri.ingredient
                    req = round(ri.qty_per_100_servings * scale, 2)
                    avail = round(ing.available_stock, 2)
                    shortfall = round(max(0.0, req - avail), 2)
                    rows.append({
                        "Ingredient": ing.name,
                        "Required": f"{req} {ing.unit}",
                        "Available": f"{avail} {ing.unit}",
                        "Additional Needed": f"{shortfall} {ing.unit}",
                    })
                st.dataframe(pd.DataFrame(rows), use_container_width=True, hide_index=True)
                if st.button("Save Daily Indent", type="primary"):
                    db.add(DailyIndent(indent_date=ind_date, session_code=ind_sess, planned_servings=int(servings), items_json=json.dumps(rows), generated_by=user["id"]))
                    db.commit()
                    st.success("Daily indent saved.")
    finally:
        db.close()


def page_analytics():
    st.header("Analytics & Reports (Synthetic History · Seed 12)")
    db = get_session()
    try:
        c1, c2 = st.columns(2)
        days = c1.selectbox("Time Window (Days)", [7, 30, 90, 365], index=1)
        sess_filter = c2.selectbox("Session Filter", ["All", "breakfast", "lunch", "snacks", "dinner"])
        cutoff = date.today() - timedelta(days=days)
        q = db.query(AttendanceTotal).filter(AttendanceTotal.meal_date >= cutoff)
        if sess_filter != "All":
            q = q.filter(AttendanceTotal.session_code == sess_filter)
        rows = q.order_by(AttendanceTotal.meal_date.asc()).all()
        df = pd.DataFrame([
            {
                "Date": r.meal_date.isoformat(),
                "Session": r.session_code,
                "ActualTotal": r.actual_total,
                "DeclaredEating": r.declared_eating,
                "CoveragePct": r.participation_coverage,
            }
            for r in rows
        ])
        if not df.empty:
            daily = df.groupby("Date")[["ActualTotal", "DeclaredEating"]].sum()
            st.line_chart(daily)
            st.download_button("Export CSV Report", df.to_csv(index=False), file_name=f"messwise_report_{days}d.csv", mime="text/csv")
    finally:
        db.close()


def page_waste_and_feedback(user):
    st.header("Waste Tracking, Feedback & Announcements")
    db = get_session()
    try:
        t1, t2 = st.tabs(["Announcements & Anonymous Feedback", "Waste & Shortage Outcomes"])
        with t1:
            anns = db.query(Announcement).order_by(Announcement.published_at.desc()).limit(10).all()
            for a in anns:
                st.info(f"**[{a.priority.upper()}] {a.title}** — {a.message}")

            with st.form("fb_form"):
                st.subheader("Submit Anonymous Meal Rating")
                c1, c2, c3 = st.columns(3)
                q_r = c1.slider("Quality", 1, 5, 4)
                qt_r = c2.slider("Quantity", 1, 5, 4)
                m_r = c3.slider("Menu", 1, 5, 4)
                if st.form_submit_button("Submit Rating"):
                    st.success(f"Recorded anonymous rating ({round((q_r + qt_r + m_r)/3, 2)}/5).")

        with t2:
            outcomes = db.query(FoodOutcome).order_by(FoodOutcome.meal_date.desc()).limit(25).all()
            st.dataframe(
                pd.DataFrame([
                    {
                        "Date": o.meal_date.isoformat(),
                        "Session": o.session_code,
                        "Prepared": o.food_prepared,
                        "Served": o.food_served,
                        "Wasted": o.food_wasted,
                        "Shortage": o.food_shortage,
                        "Reason": o.reason,
                    }
                    for o in outcomes
                ]),
                use_container_width=True,
                hide_index=True,
            )
    finally:
        db.close()


def main():
    user = st.session_state.get("user")
    if not user:
        render_auth()
        return

    with st.sidebar:
        st.title("MessWise AI")
        st.caption(f"{user['full_name']} ({user['role'].upper()})")

        if user["role"] == "student":
            pages = ["Student Portal", "Feedback & Notices"]
        elif user["role"] == "kitchen":
            pages = ["Kitchen Dashboard", "Inventory & Indents", "Feedback & Notices"]
        else:
            pages = [
                "Main Dashboard",
                "AI Forecasting",
                "Kitchen Dashboard",
                "Menu Management",
                "Inventory & Indents",
                "Analytics & Reports",
                "Student Portal",
                "Feedback & Notices",
            ]

        choice = st.radio("Navigation", pages)
        if st.button("Sign Out", use_container_width=True):
            st.session_state.pop("user", None)
            st.rerun()

    if choice == "Main Dashboard":
        page_manager_dashboard()
    elif choice == "Student Portal":
        page_student_portal(user)
    elif choice == "AI Forecasting":
        page_forecasting(user)
    elif choice == "Kitchen Dashboard":
        page_kitchen(user)
    elif choice == "Menu Management":
        page_menus(user)
    elif choice == "Inventory & Indents":
        page_inventory(user)
    elif choice == "Analytics & Reports":
        page_analytics()
    elif choice == "Feedback & Notices":
        page_waste_and_feedback(user)


if __name__ == "__main__":
    main()

from datetime import date, datetime, timedelta
import random
from sqlalchemy.orm import Session

from .models import (
    Announcement,
    AttendanceTotal,
    Device,
    EligiblePopulation,
    FeedbackAggregate,
    FoodOutcome,
    Ingredient,
    IntentionAggregate,
    MealIntention,
    MealSession,
    Membership,
    Menu,
    MenuItem,
    Profile,
    Recipe,
    RecipeIngredient,
    StockBatch,
)
from .security import hash_password

SAMPLE_MENUS = {
    "breakfast": [
        ("Idli & Sambar", "veg", 320),
        ("Masala Dosa / Chutney", "veg", 380),
        ("Poha & Sev", "veg", 290),
        ("Tea / Coffee & Milk", "veg", 110),
    ],
    "lunch": [
        ("Steamed Rice & Jeera Rice", "veg", 340),
        ("Phulka / Chapati", "veg", 260),
        ("Toor Dal Tadka", "veg", 220),
        ("Paneer Butter Masala / Seasonal Sabzi", "veg", 360),
        ("Curd & Salad", "veg", 120),
    ],
    "snacks": [
        ("Samosa / Onion Pakoda", "veg", 280),
        ("Masala Chai / Lemon Tea", "veg", 90),
        ("Banana / Seasonal Fruit", "vegan", 95),
    ],
    "dinner": [
        ("Chapati & Plain Rice", "veg", 330),
        ("Rajma / Chole Masala", "veg", 310),
        ("Aloo Gobi Dry", "veg", 240),
        ("Sweet Gulab Jamun (Wed/Sun)", "veg", 210),
    ],
}


def seed_database(db: Session) -> None:
    if db.query(MealSession).count() == 0:
        sessions = [
            MealSession(code="breakfast", display_name="Breakfast", default_start_time="07:30", default_end_time="09:30", declaration_cutoff_hours=2),
            MealSession(code="lunch", display_name="Lunch", default_start_time="12:30", default_end_time="14:30", declaration_cutoff_hours=3),
            MealSession(code="snacks", display_name="Snacks", default_start_time="17:00", default_end_time="18:15", declaration_cutoff_hours=2),
            MealSession(code="dinner", display_name="Dinner", default_start_time="19:45", default_end_time="21:45", declaration_cutoff_hours=3),
        ]
        db.add_all(sessions)
        db.commit()

    if db.query(Profile).count() == 0:
        demo_users = [
            Profile(
                email="student@messwise.edu",
                password_hash=hash_password("Student@123"),
                full_name="Aarav Sharma",
                role="student",
                hostel_block="Block A",
            ),
            Profile(
                email="student2@messwise.edu",
                password_hash=hash_password("Student@123"),
                full_name="Priya Nair",
                role="student",
                hostel_block="Block B",
            ),
            Profile(
                email="manager@messwise.edu",
                password_hash=hash_password("Manager@123"),
                full_name="Rohan Kulkarni",
                role="manager",
                hostel_block="Admin Office",
            ),
            Profile(
                email="kitchen@messwise.edu",
                password_hash=hash_password("Kitchen@123"),
                full_name="Suresh Shetty",
                role="kitchen",
                hostel_block="Main Kitchen",
            ),
        ]
        db.add_all(demo_users)
        db.commit()

        for u in demo_users:
            if u.role == "student":
                db.add(Membership(profile_id=u.id, mess_code="MAIN-MESS", dietary_preference="veg", status="active"))
        db.commit()

    today = date.today()
    if db.query(EligiblePopulation).count() == 0:
        db.add(
            EligiblePopulation(
                effective_date=today - timedelta(days=365),
                total_students=128,
                notes="Initial hostel mess eligible student capacity (128 residents)",
            )
        )
        db.commit()

    # Seed 365 days of reproducible synthetic attendance_totals (seed=12)
    if db.query(AttendanceTotal).count() == 0:
        rng = random.Random(12)
        base_rates = {
            "breakfast": 0.52,
            "lunch": 0.68,
            "snacks": 0.44,
            "dinner": 0.64,
        }
        takeaway_share = {
            "breakfast": 0.18,
            "lunch": 0.25,
            "snacks": 0.35,
            "dinner": 0.22,
        }

        att_rows = []
        outcome_rows = []
        for days_ago in range(365, 0, -1):
            d = today - timedelta(days=days_ago)
            dow = d.weekday()
            is_weekend = dow >= 5
            is_holiday = (d.month == 1 and d.day == 26) or (d.month == 8 and d.day == 15) or (d.month == 10 and d.day == 2) or (rng.random() < 0.03)
            is_exam = (d.month in (5, 11, 12) and 10 <= d.day <= 22)
            is_special = (dow == 6) or (rng.random() < 0.04)

            pop = 128
            for sess in ("breakfast", "lunch", "snacks", "dinner"):
                rate = base_rates[sess]
                if is_weekend:
                    rate -= 0.11 if sess in ("breakfast", "lunch") else 0.06
                if is_holiday:
                    rate -= 0.18
                if is_exam:
                    rate += 0.07 if sess in ("dinner", "snacks") else -0.04
                if is_special:
                    rate += 0.09

                menu_cat = "special" if is_special else ("light" if is_holiday else "regular")
                # Realistic participation coverage between 35% and 88%
                coverage = max(0.30, min(0.92, rng.gauss(0.56, 0.12)))
                actual_total = max(12, min(pop, int(round(pop * rate + rng.gauss(0, 6)))))

                # Declared eating correlates with actual_total * coverage + slight noise
                declared_eating = max(5, min(int(pop * coverage), int(round(actual_total * coverage + rng.gauss(0, 3)))))
                tk_ratio = max(0.08, min(0.45, takeaway_share[sess] + rng.gauss(0, 0.03)))
                actual_takeaway = int(round(actual_total * tk_ratio))
                actual_onsite = actual_total - actual_takeaway

                att_rows.append(
                    AttendanceTotal(
                        meal_date=d,
                        session_code=sess,
                        eligible_population=pop,
                        declared_eating=declared_eating,
                        participation_coverage=round(coverage * 100, 2),
                        actual_total=actual_total,
                        actual_onsite=actual_onsite,
                        actual_takeaway=actual_takeaway,
                        menu_category=menu_cat,
                        is_weekend=is_weekend,
                        is_holiday=is_holiday,
                        is_exam_period=is_exam,
                        is_special_event=is_special,
                        is_synthetic=True,
                    )
                )

                # Seed last 30 days of food_outcomes for analytics dashboard
                if days_ago <= 30:
                    prep_qty = actual_total + rng.randint(-3, 8)
                    served = min(prep_qty, actual_total)
                    remaining = max(0, prep_qty - served)
                    wasted = max(0, int(remaining * 0.7))
                    shortage = max(0, actual_total - prep_qty)
                    reason = "Slight over-prep" if wasted > 3 else ("High walk-in turnout" if shortage > 0 else "Balanced")
                    outcome_rows.append(
                        FoodOutcome(
                            meal_date=d,
                            session_code=sess,
                            food_prepared=prep_qty,
                            food_served=served,
                            remaining_food=remaining,
                            food_wasted=wasted,
                            food_shortage=shortage,
                            reason=reason,
                        )
                    )

        db.add_all(att_rows)
        db.add_all(outcome_rows)
        db.commit()

    # Seed menus for today and next 6 days
    if db.query(Menu).count() == 0:
        for offset in range(0, 7):
            d = today + timedelta(days=offset)
            for sess, items in SAMPLE_MENUS.items():
                cutoff_hour = {"breakfast": 6, "lunch": 10, "snacks": 15, "dinner": 17}[sess]
                deadline = datetime(d.year, d.month, d.day, cutoff_hour, 0, 0)
                m = Menu(
                    meal_date=d,
                    session_code=sess,
                    menu_category="special" if d.weekday() == 6 else "regular",
                    declaration_deadline=deadline,
                    is_published=True,
                )
                db.add(m)
                db.flush()
                for item_name, dtype, cal in items:
                    db.add(MenuItem(menu_id=m.id, item_name=item_name, dietary_type=dtype, calories_approx=cal))
        db.commit()

    # Seed today's sample aggregate declarations so manager & forecasting pages have live numbers
    if db.query(IntentionAggregate).count() == 0:
        today_aggs = [
            ("breakfast", 64, 52, 12, 42, 10),
            ("lunch", 78, 62, 16, 46, 16),
            ("snacks", 54, 41, 13, 27, 14),
            ("dinner", 72, 59, 13, 45, 14),
        ]
        for sess, total_dec, eating, skipping, onsite, takeaway in today_aggs:
            db.add(
                IntentionAggregate(
                    meal_date=today,
                    session_code=sess,
                    total_declarations=total_dec,
                    eating_count=eating,
                    skipping_count=skipping,
                    onsite_count=onsite,
                    takeaway_count=takeaway,
                    participation_rate=round((total_dec / 128.0) * 100.0, 2),
                )
            )
        db.commit()

    # Seed Ingredients & Recipes
    if db.query(Ingredient).count() == 0:
        ing_data = [
            ("Basmati & Sona Masoori Rice", "Grains", "kg", 145.0, 40.0),
            ("Whole Wheat Flour (Atta)", "Grains", "kg", 110.0, 35.0),
            ("Toor Dal", "Pulses", "kg", 38.0, 15.0),
            ("Cooking Oil (Sunflower)", "Oils", "L", 22.0, 25.0),  # Low stock alert demo
            ("Fresh Milk", "Dairy", "L", 42.0, 20.0),
            ("Paneer", "Dairy", "kg", 8.5, 10.0),  # Low stock alert demo
            ("Potatoes", "Vegetables", "kg", 55.0, 20.0),
            ("Onions", "Vegetables", "kg", 48.0, 20.0),
            ("Tomatoes", "Vegetables", "kg", 32.0, 15.0),
            ("Sugar", "Pantry", "kg", 28.0, 10.0),
            ("Tea Powder", "Beverages", "kg", 6.5, 3.0),
            ("Mixed Spices & Salt", "Spices", "kg", 14.0, 5.0),
        ]
        ing_map = {}
        for name, cat, unit, stock, thresh in ing_data:
            ing = Ingredient(name=name, category=cat, unit=unit, available_stock=stock, min_threshold=thresh)
            db.add(ing)
            db.flush()
            ing_map[name] = ing
            db.add(StockBatch(ingredient_id=ing.id, quantity=stock, unit_cost=65.0))
        db.commit()

        recipes_spec = {
            "breakfast": ("Standard Breakfast Combo", [
                ("Basmati & Sona Masoori Rice", 6.0),
                ("Cooking Oil (Sunflower)", 1.8),
                ("Fresh Milk", 12.0),
                ("Tea Powder", 0.5),
                ("Sugar", 2.0),
                ("Onions", 3.0),
            ]),
            "lunch": ("Full Hostel Lunch Thali", [
                ("Basmati & Sona Masoori Rice", 12.5),
                ("Whole Wheat Flour (Atta)", 10.0),
                ("Toor Dal", 5.5),
                ("Cooking Oil (Sunflower)", 3.2),
                ("Paneer", 4.0),
                ("Onions", 5.0),
                ("Tomatoes", 4.5),
                ("Mixed Spices & Salt", 1.2),
            ]),
            "snacks": ("Evening Tea & Snacks", [
                ("Potatoes", 7.5),
                ("Cooking Oil (Sunflower)", 2.5),
                ("Fresh Milk", 10.0),
                ("Tea Powder", 0.6),
                ("Sugar", 2.2),
            ]),
            "dinner": ("Standard Hostel Dinner", [
                ("Whole Wheat Flour (Atta)", 11.0),
                ("Basmati & Sona Masoori Rice", 9.0),
                ("Toor Dal", 4.5),
                ("Potatoes", 6.0),
                ("Onions", 4.5),
                ("Tomatoes", 4.0),
                ("Cooking Oil (Sunflower)", 2.8),
                ("Mixed Spices & Salt", 1.1),
            ]),
        }
        for sess, (r_name, r_items) in recipes_spec.items():
            rec = Recipe(session_code=sess, name=r_name, base_servings=100)
            db.add(rec)
            db.flush()
            for ing_name, qty in r_items:
                db.add(RecipeIngredient(recipe_id=rec.id, ingredient_id=ing_map[ing_name].id, qty_per_100_servings=qty))
        db.commit()

    # Seed Announcements
    if db.query(Announcement).count() == 0:
        db.add_all([
            Announcement(
                title="Optional Meal Declarations Open for This Week",
                message="Students can submit or update their Breakfast, Lunch, Snacks, and Dinner intentions before the session cutoff. Declarations help reduce food waste.",
                priority="important",
            ),
            Announcement(
                title="Sunday Special Menu Published",
                message="Paneer Butter Masala and Gulab Jamun are scheduled for Sunday Lunch & Dinner. Please indicate takeaway preference if needed.",
                priority="normal",
            ),
            Announcement(
                title="Low Stock Notice: Cooking Oil & Paneer",
                message="Kitchen inventory indicates Cooking Oil and Paneer are below minimum threshold. Daily indent will include replenishment quantities.",
                priority="urgent",
            ),
        ])
        db.commit()

    # Seed Feedback Aggregates
    if db.query(FeedbackAggregate).count() == 0:
        rng = random.Random(12)
        for d_off in range(1, 8):
            d = today - timedelta(days=d_off)
            for sess in ("breakfast", "lunch", "snacks", "dinner"):
                q = round(rng.uniform(3.7, 4.6), 2)
                qt = round(rng.uniform(3.9, 4.7), 2)
                mn = round(rng.uniform(3.6, 4.5), 2)
                ov = round((q + qt + mn) / 3.0, 2)
                db.add(
                    FeedbackAggregate(
                        meal_date=d,
                        session_code=sess,
                        quality_avg=q,
                        quantity_avg=qt,
                        menu_avg=mn,
                        overall_avg=ov,
                        response_count=rng.randint(18, 45),
                    )
                )
        db.commit()

    # Seed Simulated ESP32 Device
    if db.query(Device).count() == 0:
        db.add(
            Device(
                device_code="ESP32-KITCHEN-01",
                location="Main Hostel Kitchen Serving Counter",
                is_simulated=True,
                connection_status="simulated_online",
            )
        )
        db.commit()

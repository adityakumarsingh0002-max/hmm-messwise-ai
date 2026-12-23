# MessWise AI — AI-Powered Hostel Mess Management System (HMMS)

**MessWise AI** is a full-stack academic and institutional prototype designed to reduce hostel food wastage, prevent meal shortages, and streamline kitchen operations using optional student meal declarations, coverage-aware machine learning demand forecasting, adaptive preparation buffers, recipe-based daily indents, and interactive simulations.

---

## 1. Architecture & Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Lucide Icons, Recharts, React Three Fiber, Anek Latin (self-hosted)
- **Backend:** Python 3.11+, FastAPI, SQLAlchemy, Pydantic, PyJWT, Bcrypt
- **Machine Learning:** Pandas, NumPy, Scikit-learn (`LinearRegression`, `RandomForestRegressor`, `GradientBoostingRegressor` + Historical 14-day Rolling Baseline)
- **Database:**
  - **Local Development:** SQLite (`backend/messwise.db`) — zero-config, runs immediately out of the box
  - **Cloud / Production:** PostgreSQL / Supabase (`database/supabase_schema.sql` with Row Level Security policies)

---

## 2. Folder Structure

```text
messwise-ai/
├── .env.example                 # Environment variable template
├── README.md                    # Setup, architecture, and deployment guide
├── database/
│   └── supabase_schema.sql      # PostgreSQL & Supabase RLS schema
├── backend/
│   ├── requirements.txt         # Python dependencies
│   ├── app/
│   │   ├── main.py              # FastAPI entrypoint, CORS, startup seed & ML training
│   │   ├── config.py            # Environment configuration
│   │   ├── database.py          # SQLAlchemy engine & session
│   │   ├── models.py            # Relational ORM models
│   │   ├── security.py          # Bcrypt, JWT, server-side RBAC, rate limit, audit logs
│   │   ├── seed.py              # Reproducible synthetic dataset (seed=12) & demo users
│   │   ├── ml/
│   │   │   └── forecaster.py    # Feature engineering, chronological split, adaptive buffer
│   │   └── routers/
│   │       ├── auth.py          # Login, student registration, role management
│   │       ├── student.py       # Optional meal declarations, menus, feedback, notices
│   │       ├── manager.py       # Dashboard, menus, forecasts, plans, outcomes, analytics, CSV
│   │       ├── kitchen.py       # Kitchen preparation view & actual quantity logging
│   │       ├── inventory.py     # Ingredients, stock movements, recipes, daily indents
│   │       ├── simulation.py    # Interactive simulation lab (0%-100% participation sweep)
│   │       └── hardware.py      # Simulated ESP32 kitchen display
│   └── tests/
│       └── test_api.py          # End-to-end API, RBAC, ML, and edge-case tests
└── frontend/
    ├── package.json
    ├── vite.config.js           # Proxies /api to http://127.0.0.1:8000
    └── src/
        ├── api/client.js        # Authenticated fetch & CSV download helper
        ├── context/AuthContext.jsx
        ├── components/
        │   ├── ui.jsx           # Shared controls: buttons, fields, tabs, toasts, chart parts
        │   ├── Thali.jsx        # Draws a meal (or a tiffin) from its menu item names
        │   ├── PlateHall.jsx    # One plate per student, coloured by reply and forecast
        │   └── Layout.jsx       # Sidebar, phone tab bar, sign out
        ├── lib/                 # Local-time dates, labels, data loading hook
        └── pages/               # All 14 application pages
```

---

## 3. Demo Accounts (Pre-seeded)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Student** | `student@messwise.edu` | `Student@123` |
| **Student 2** | `student2@messwise.edu` | `Student@123` |
| **Mess Manager** | `manager@messwise.edu` | `Manager@123` |
| **Kitchen Staff** | `kitchen@messwise.edu` | `Kitchen@123` |

---

## 4. Synthetic Dataset & Data Dictionary

On first startup, `backend/app/seed.py` generates **365 days × 4 meals = 1,460 synthetic records** using a fixed random seed (`seed = 12`). These records are marked `is_synthetic = True` and are **not** real institutional records.

- `meal_date`: Date of the meal session
- `session_code`: `breakfast`, `lunch`, `snacks`, or `dinner`
- `eligible_population`: Total eligible hostel residents (default `128`)
- `declared_eating`: Count of students who declared they will eat
- `participation_coverage`: Percentage of eligible students who submitted a declaration
- `actual_total` / `actual_onsite` / `actual_takeaway`: Aggregate attendance counts
- `is_weekend`, `is_holiday`, `is_exam_period`, `is_special_event`: Calendar context indicators

---

## 5. Running Locally

### Step 1: Start the Backend (FastAPI)

```powershell
cd backend
.\.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

The API will be available at `http://localhost:8000` (Swagger docs at `http://localhost:8000/docs`).

### Step 2: Start the Frontend (React + Vite)

Open a second terminal:

```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

### Step 3: Run Automated Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v tests/test_api.py
```

---

## 6. Free-Tier Deployment Guide

1. **Database (Supabase PostgreSQL):**
   - Create a free project at supabase.com.
   - Open the SQL Editor and execute `database/supabase_schema.sql`.
   - Copy your PostgreSQL connection string (`DATABASE_URL`).
2. **Backend (Render / Railway / Fly.io):**
   - Deploy the `backend/` folder with start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
   - Set environment variables: `DATABASE_URL`, `JWT_SECRET` (strong random string), and `CORS_ORIGINS` (your frontend URL).
3. **Frontend (Cloudflare Pages):**
   - Connect your repository, set root directory to `frontend`, build command `npm run build`, output directory `dist`.
   - Set `VITE_API_URL` to your deployed backend URL.

---

## 7. Troubleshooting

- **Port 8000 or 5173 already in use:** Stop the existing process or pass `--port 8001` to uvicorn and update `frontend/vite.config.js`.
- **Database reset:** Stop the backend, delete `backend/messwise.db`, and restart uvicorn to re-seed fresh demo data.
- **401 / 403 errors:** Ensure you are signed in with a role authorized for that route (e.g., Manager for `/forecasting` and `/simulation`).

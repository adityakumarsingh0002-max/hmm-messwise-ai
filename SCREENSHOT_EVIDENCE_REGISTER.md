# SCREENSHOT EVIDENCE REGISTER — HM&M (MessWise AI)

**Project:** Hostel Mess Management System (HM&M) — BMSIT&M | IDT Team 12  
**Capture Environment:** Microsoft Edge Headless (`1440×900`, `deviceScaleFactor=1`, SwiftShader WebGL) against live `http://localhost:5173` & FastAPI `http://127.0.0.1:8000`  
**Total Screenshots Captured:** 26 high-resolution PNG files in `HM&M_EVIDENCE/`

---

| # | Screenshot Filename | Folder | Page / Feature | What Is Visible | Action Performed | Test Status | Suitability | Limitations / Qualifications |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Cinematic_Intro_Scene.png` | `01_Project_Overview` | Opening Intro | Dark `#07090C` cinematic SVG mess architecture, connected IoT nodes, `Skip Intro` button | Opened `http://localhost:5173` | PASS | PPT | Plays once per session (`sessionStorage`) |
| 2 | `Landing_Page_Full.png` | `01_Project_Overview` | Landing Page | Hero, 6 capability cards, 4-step workflow, `Replay Intro` footer button | Clicked `Skip Intro` | PASS | Report & PPT | Static marketing overview |
| 3 | `Auth_Page_Login.png` | `01_Project_Overview` | Auth Page | Sign In / Student Register tabs, form inputs, 3 quick demo account buttons | Navigated to `/auth` | PASS | Report | Quick demo buttons are for prototype demo only |
| 4 | `Student_Portal_Overview.png` | `02_Student_Portal` | Student Portal | Date tabs, published Dinner menu items, deadline timestamp, declaration buttons | Signed in as `student@messwise.edu` | PASS | Report & PPT | Seeded menus initially stopped at `2026-12-22`; `2026-12-23` Dinner was published earlier |
| 5 | `Student_Meal_Declaration_Confirmed.png` | `02_Student_Portal` | Student Declaration | Green confirmation banner + updated `Your Status: Eating (onsite)` | Clicked `Eat On-Site` (`POST /api/student/intentions`) | PASS | Report & PPT | Menu items created via comma-split default to `280 kcal` |
| 6 | `Manager_Dashboard_Full.png` | `03_Mess_Manager` | Main Dashboard | 6 KPI cards (`128` eligible, `1` declaration, `285` predicted, `305` prep), BarChart, session table | Signed in as `manager@messwise.edu` | PASS | Report & PPT | Historical surplus/shortage uses seeded synthetic 30d outcomes |
| 7 | `Kitchen_Dashboard_Full.png` | `04_Kitchen_Operations` | Kitchen Dashboard | 4 meal cards with Prep Target, Expected, On-Site, Takeaway, Scaled Ingredients, action buttons | Navigated to `/kitchen` | PASS | Report & PPT | `Snacks` and `Dinner` show `awaiting approval` until Manager approves |
| 8 | `Admin_Users_And_Audit_Logs.png` | `05_Admin_Dashboard` | Admin & Audit | Eligible population (`128`), 5 registered accounts with role dropdowns, 20 recent audit logs | Navigated to `/admin` | PASS | Report | Contains test user `studttent@messwise.edu` from prior testing |
| 9 | `Menu_Management_Full.png` | `06_Meal_Planning` | Menu Management | Add/Update Meal Menu form + Configured Menus table with Publish/Draft badges & Delete | Navigated to `/menus` | PASS | Report | Quick form splits items by comma with fixed `280 kcal` |
| 10 | `Forecasting_Initial_State.png` | `07_Forecasting` | AI Forecasting | Target date, session selector, Holiday/Exam/Special toggles, initial forecast cards & ML table | Navigated to `/forecasting` | PASS | Report | Uses 1,460 synthetic rows (`seed=12`) for training |
| 11 | `Forecasting_Executed_Result.png` | `07_Forecasting` | AI Forecasting | Coverage `0%`, ML `78`, Baseline `85`, Coverage-Adjusted `79`, Recommended Prep `84 (+5)`, Calculation Trace, 4-model comparison | Clicked `Generate Forecast` (`POST /api/manager/forecast`) | PASS | Report & PPT | `Gradient Boosting` has lower Test MAE (`3.525`) than `Linear Regression` (`3.731`), but selection uses Val MAE (`3.986`) |
| 12 | `Inventory_Stock_Catalogue.png` | `08_Inventory_Procurement` | Inventory Stock | 12-ingredient table, Update Stock form, Recent Stock Movements | Navigated to `/inventory` | PASS | Report | No low-stock alert banner shown because all 12 items are above threshold after prior `+10` additions |
| 13 | `Daily_Indent_Calculated_67_Servings.png` | `08_Inventory_Procurement` | Daily Indent | Calculated ingredient requirements, available stock, shortfall, and purchase qty for `67` servings | Switched to `Daily Indent Calculator`, clicked `Calculate` | PASS | Report & PPT | `daily_indents` table has `0` saved rows until `Save Indent` is clicked |
| 14 | `Analytics_Charts_Full.png` | `09_Analytics_Reports` | Analytics & Reports | Daily Actual vs Declared LineChart, Meal-Wise Avg BarChart, Waste vs Shortage BarChart, `Export CSV` | Navigated to `/analytics` | PASS | Report & PPT | Chart data comes from synthetic `attendance_totals` (`seed=12`) |
| 15 | `Waste_And_Shortage_Tracking.png` | `09_Analytics_Reports` | Waste Tracking | `Record Meal Outcome` form + Recent 30-Day Meal Outcomes table | Navigated to `/waste` | PASS | Report | Recent outcomes seeded through `2026-12-09` |
| 16 | `Feedback_And_Announcements.png` | `10_Feedback_Announcements` | Feedback & Notices | 3 Mess Announcements + Anonymous Meal Feedback rating form | Navigated to `/feedback` | PASS | Report | Feedback aggregates only; no individual comment list |
| 17 | `Simulation_Digital_Twin_Initial.png` | `11_Simulations` | 3D Simulation Centre | Interactive Three.js 3D hostel mess (dining tables, 16 agents, kitchen, storage drums, IR gate, ESP32), 4 KPI cards, Event Log | Navigated to `/simulation` | PASS | Report & PPT | Subtitle says `18 Representative Agents` while canvas/panel show `16` (label mismatch) |
| 18 | `Simulation_Edit_Mode_Controls.png` | `11_Simulations` | 3D Edit Mode | 3D Edit toolbar (`translate`, `rotate`, `scale`, Add, Dup, Del, Undo, Redo, Reset, Save, Load) | Clicked `EDIT` mode | PASS | Report & PPT | Layout persistence verified via backend API |
| 19 | `Simulation_IR_Gate_Triggered.png` | `11_Simulations` | IR & ESP32 Sim | `IoT/ESP32` tab showing Occupancy `35` (`In: 47`), `Dup Trigger` blocked (`Dup Blocked: 1`), telemetry log | Clicked `A → B (Entry)` and `Dup Trigger` | PASS | Report & PPT | Rapid clicks with duplicate `sequence_number` returned `409 Conflict` in network log |
| 20 | `Simulation_Kitchen_PG_Inventory.png` | `11_Simulations` | Kitchen, PG & Sim Inventory | 7-stage cooking checklist (Stage 5 `Serving Ready`), Hostel/PG allocation, simulated ingredient consumption breakdown | Clicked `Advance Stage →` and `Calc Inventory` | PASS | Report & PPT | Simulated consumption is idempotent and isolated from real stock |
| 21 | `Simulation_Scenario_A_Attendance_Surge.png` | `11_Simulations` | Scenario Lab (A) | Occupancy `94`, Queue `17 (2.4m)` at `157%` util, `[WARNING] Scenario A: Attendance surge (+45 walk-ins)` | Clicked `Scenario A: Attendance Surge` | PASS | Report & PPT | Synthetic scenario demonstration |
| 22 | `Simulation_Scenario_D_High_Temp_Alert.png` | `11_Simulations` | Scenario Lab (D) | Storage zone highlighted red in 3D, DHT22 `36.5°C`, `[CRITICAL] Scenario D: High Storage Temp` alert | Clicked `Scenario D: High Storage Temp` | PASS | Report & PPT | Synthetic scenario demonstration |
| 23 | `Simulation_Scenario_F_ESP32_Offline.png` | `11_Simulations` | Scenario Lab (F) | `OFFLINE` badge, ESP32 LED red in 3D, `[CRITICAL] Scenario F: ESP32-KITCHEN-01 disconnected (OFFLINE)` | Clicked `Scenario F: ESP32 Disconnection` | PASS | Report & PPT | Software-simulated hardware state |
| 24 | `Analytics_Filtered_7Days.png` | `12_Interactive_Feature_Tests` | Analytics Filter Test | Charts dynamically narrowed to `Last 7 Days` | Changed period dropdown from `30` to `7` | PASS | Report | Confirms interactive API re-query |
| 25 | `Simulation_Guided_Tour_Active.png` | `12_Interactive_Feature_Tests` | Guided Tour | Step 1 presenter banner (`1. Entrance & Bidirectional IR`) with `Next Step →` | Clicked `Guided Tour` | PASS | PPT | — |
| 26 | `Kitchen_Role_Restricted_View.png` | `13_Errors_And_Limitations` | RBAC Verification | Kitchen staff sidebar showing only 5 permitted links (no Manager/Admin/Forecasting/Analytics) | Signed in as `kitchen@messwise.edu` | PASS | Report | Demonstrates server-side & UI RBAC isolation |

---

### Top Recommended Screenshots for Final Report & PPT
1. `01_Project_Overview/Cinematic_Intro_Scene.png` — Strong title/opening slide visual for PPT.
2. `03_Mess_Manager/Manager_Dashboard_Full.png` — Crisp executive KPIs, chart, and session readiness table.
3. `07_Forecasting/Forecasting_Executed_Result.png` — Best technical slide showing coverage-aware estimation (`0%` coverage -> `84` prep), explanation trace, and 4-model validation table.
4. `04_Kitchen_Operations/Kitchen_Dashboard_Full.png` — Shows high-contrast kitchen serving targets and scaled ingredients.
5. `08_Inventory_Procurement/Daily_Indent_Calculated_67_Servings.png` — Demonstrates recipe-to-procurement calculation.
6. `09_Analytics_Reports/Analytics_Charts_Full.png` — Shows 30-day actual vs declared, meal-wise, and waste/shortage charts.
7. `11_Simulations/Simulation_Digital_Twin_Initial.png` & `Simulation_Scenario_D_High_Temp_Alert.png` — Highlights the 3D Indian Hostel Mess Digital Twin and live red zone alert reaction.

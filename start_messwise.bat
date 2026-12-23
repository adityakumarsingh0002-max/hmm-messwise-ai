@echo off
echo Starting MessWise AI Backend (Port 8000)...
start "MessWise AI Backend" cmd /k "cd /d "%~dp0backend" && .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000"

echo Waiting 3 seconds for backend to initialize...
timeout /t 3 /nobreak >nul

echo Starting MessWise AI Frontend (Port 5173)...
start "MessWise AI Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo Both servers are starting! Open http://localhost:5173 in your browser.

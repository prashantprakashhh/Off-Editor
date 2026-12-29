@echo off
echo ==^> Starting SpriteGraph Studio (Backend + Frontend)...
start "SpriteGraph Backend" cmd /k "cd backend && if not exist .venv python -m venv .venv && .venv\Scripts\activate && pip install -q -r requirements.txt && uvicorn main:app --reload --host 127.0.0.1 --port 8000"
start "SpriteGraph Frontend" cmd /k "cd frontend && if not exist node_modules npm install && npm run dev"
echo Open http://127.0.0.1:5173 in your browser.

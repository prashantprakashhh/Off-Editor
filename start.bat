@echo off
echo ==^> Setting up Python backend...
cd backend
if not exist .venv (
    python -m venv .venv
)
call .venv\Scripts\activate.bat
pip install -q -r requirements.txt
pytest -v

echo ==^> Starting FastAPI backend on http://127.0.0.1:8000 ...
start /B uvicorn main:app --reload --host 127.0.0.1 --port 8000

cd ..\frontend
if not exist node_modules (
    npm install
)
echo ==^> Starting React frontend on http://127.0.0.1:5173 ...
npm run dev

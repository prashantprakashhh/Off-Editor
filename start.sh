#!/usr/bin/env bash
set -e

echo "==> Setting up Python backend..."
cd backend
if [ ! -d ".venv" ]; then
  python3 -m venv .venv
fi
source .venv/bin/activate
pip install -q -r requirements.txt

echo "==> Running end-to-end tests..."
pytest -v

echo "==> Starting FastAPI backend on http://127.0.0.1:8000 ..."
uvicorn main:app --reload --host 127.0.0.1 --port 8000 &
BACK_PID=$!

trap "kill $BACK_PID 2>/dev/null || true" EXIT

echo "==> Starting React frontend on http://127.0.0.1:5173 ..."
cd ../frontend
if [ ! -d "node_modules" ]; then
  npm install
fi
npm run dev

#!/bin/bash

# Start the local FastAPI and Vite development servers.

set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$PROJECT_DIR/backend"
FRONTEND_DIR="$PROJECT_DIR/frontend"
VENV_PYTHON="$BACKEND_DIR/.venv/bin/python"
BACKEND_LOG="/tmp/geovision_backend.log"
FRONTEND_LOG="/tmp/geovision_frontend.log"
BACKEND_PORT=8000
FRONTEND_PORT=3000

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}=======================================${NC}"
echo -e "${BLUE}  GeoVision Project Startup Script${NC}"
echo -e "${BLUE}=======================================${NC}"
echo ""

# Stop only the child processes started by this script.
cleanup() {
    echo ""
    echo -e "${YELLOW}Shutting down servers...${NC}"
    [ -n "${BACKEND_PID:-}" ] && kill "$BACKEND_PID" 2>/dev/null || true
    [ -n "${FRONTEND_PID:-}" ] && kill "$FRONTEND_PID" 2>/dev/null || true
    echo -e "${GREEN}Servers stopped.${NC}"
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Check if directories exist
if [ ! -d "$BACKEND_DIR" ]; then
    echo -e "${RED}Error: Backend directory not found at $BACKEND_DIR${NC}"
    exit 1
fi

if [ ! -d "$FRONTEND_DIR" ]; then
    echo -e "${RED}Error: Frontend directory not found at $FRONTEND_DIR${NC}"
    exit 1
fi

echo -e "${BLUE}Project Directory:${NC} $PROJECT_DIR"
echo ""

# Start Backend
echo ""
echo -e "${BLUE}Starting Backend Server...${NC}"
cd "$BACKEND_DIR"
if [ ! -f "$VENV_PYTHON" ]; then
    echo -e "${RED}Virtual environment not found at $VENV_PYTHON${NC}"
    echo -e "${YELLOW}Create it with: python3.12 -m venv backend/.venv && backend/.venv/bin/pip install -r backend/requirements.txt${NC}"
    exit 1
fi
if ! command -v curl >/dev/null 2>&1; then
    echo -e "${RED}curl is required for startup health checks.${NC}"
    exit 1
fi
if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
    echo -e "${RED}Frontend dependencies are missing. Run: cd frontend && npm ci${NC}"
    exit 1
fi
"$VENV_PYTHON" -m uvicorn main:app --reload --host 127.0.0.1 --port "$BACKEND_PORT" > "$BACKEND_LOG" 2>&1 &
BACKEND_PID=$!
echo "Backend PID: $BACKEND_PID"

# Wait for backend to start
echo -n "Waiting for backend to start"
for i in {1..30}; do
    if curl -s http://localhost:$BACKEND_PORT/health >/dev/null 2>&1; then
        echo ""
        echo -e "${GREEN}✓ Backend running on http://localhost:$BACKEND_PORT${NC}"
        break
    fi
    echo -n "."
    sleep 1
    if [ $i -eq 30 ]; then
        echo ""
        echo -e "${RED}✗ Backend failed to start${NC}"
        echo "Check log: $BACKEND_LOG"
        cat "$BACKEND_LOG" | tail -20
        exit 1
    fi
done

# Start Frontend
echo ""
echo -e "${BLUE}Starting Frontend Server...${NC}"
cd "$FRONTEND_DIR"
./node_modules/.bin/vite --host 127.0.0.1 --port "$FRONTEND_PORT" --strictPort > "$FRONTEND_LOG" 2>&1 &
FRONTEND_PID=$!
echo "Frontend PID: $FRONTEND_PID"

# Wait for frontend to start
echo -n "Waiting for frontend to start"
for i in {1..30}; do
    if curl -s http://localhost:$FRONTEND_PORT >/dev/null 2>&1; then
        echo ""
        echo -e "${GREEN}✓ Frontend running on http://localhost:$FRONTEND_PORT${NC}"
        break
    fi
    echo -n "."
    sleep 1
    if [ $i -eq 30 ]; then
        echo ""
        echo -e "${RED}✗ Frontend failed to start${NC}"
        echo "Check log: $FRONTEND_LOG"
        cat "$FRONTEND_LOG" | tail -20
        exit 1
    fi
done

# Summary
echo ""
echo -e "${GREEN}=======================================${NC}"
echo -e "${GREEN}  GeoVision is running!${NC}"
echo -e "${GREEN}=======================================${NC}"
echo ""
echo -e "${BLUE}Frontend:${NC}  http://localhost:$FRONTEND_PORT"
echo -e "${BLUE}Backend:${NC}   http://localhost:$BACKEND_PORT"
echo -e "${BLUE}API Docs:${NC}  http://localhost:$BACKEND_PORT/docs"
echo ""
echo -e "${YELLOW}Press Ctrl+C to stop all servers${NC}"
echo ""

# Keep script running
while true; do
    if ! kill -0 $BACKEND_PID 2>/dev/null; then
        echo -e "${RED}Backend server stopped unexpectedly!${NC}"
        echo "Last 10 lines of log:"
        tail -10 "$BACKEND_LOG"
        exit 1
    fi
    if ! kill -0 $FRONTEND_PID 2>/dev/null; then
        echo -e "${RED}Frontend server stopped unexpectedly!${NC}"
        echo "Last 10 lines of log:"
        tail -10 "$FRONTEND_LOG"
        exit 1
    fi
    sleep 5
done

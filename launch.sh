#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

HOST="127.0.0.1"
PORT="3000"
SERVER_PID=""

is_port_open() {
  if command -v nc >/dev/null 2>&1; then
    nc -z "$HOST" "$PORT" 2>/dev/null
  else
    (echo >/dev/tcp/"$HOST"/"$PORT") >/dev/null 2>&1
  fi
}

cleanup() {
  if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
    # Terminate the spawned Next.js server cleanly
    kill -TERM "$SERVER_PID" 2>/dev/null || true
    for _ in {1..20}; do
      if ! kill -0 "$SERVER_PID" 2>/dev/null; then
        break
      fi
      sleep 0.1
    done
    if kill -0 "$SERVER_PID" 2>/dev/null; then
      kill -KILL "$SERVER_PID" 2>/dev/null || true
    fi
  fi
}

trap cleanup EXIT INT TERM

if ! is_port_open; then
  # Build production bundle automatically if missing
  if [ ! -f ".next/BUILD_ID" ]; then
    npm run build
  fi

  # Launch production Next.js server directly to minimize RAM & startup latency
  ./node_modules/.bin/next start --hostname "$HOST" --port "$PORT" >/dev/null 2>&1 &
  SERVER_PID=$!

  for _ in {1..60}; do
    if is_port_open; then
      break
    fi
    if ! kill -0 "$SERVER_PID" 2>/dev/null; then
      echo "Error: Next.js server exited prematurely." >&2
      exit 1
    fi
    sleep 0.2
  done
fi

./node_modules/.bin/electron electron-main.js

#!/usr/bin/env bash
set -e

# Optional: wait for Postgres to be reachable
if [ -n "$DATABASE_HOST" ]; then
  echo "Waiting for Postgres at $DATABASE_HOST:$DATABASE_PORT..."
  for i in {1..60}; do
    python - <<'PY'
import sys, socket, os
host = os.environ.get("DATABASE_HOST", "db")
port = int(os.environ.get("DATABASE_PORT", "5432"))
s = socket.socket()
try:
    s.connect((host, port))
    sys.exit(0)
except Exception:
    sys.exit(1)
PY
    if [ $? -eq 0 ]; then break; fi
    sleep 1
  done
fi

# Apply migrations automatically in dev
python manage.py migrate --noinput || true

# Collect static files in dev (no fail if not configured yet)
python manage.py collectstatic --noinput || true

# Start Django dev server (override with command in compose for gunicorn)
exec python manage.py runserver 0.0.0.0:8000

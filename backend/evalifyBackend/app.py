import os
import json
from flask import Flask, request, jsonify
from flask_cors import CORS
import psycopg2
import psycopg2.pool
from werkzeug.security import generate_password_hash

# --- Env config -------------------------------------------------------------
DATABASE_HOST = os.environ.get("DATABASE_HOST", "localhost")
DATABASE_PORT = int(os.environ.get("DATABASE_PORT", "5432"))
DATABASE_NAME = os.environ.get("DATABASE_NAME", "appdatabase")
DATABASE_USER = os.environ.get("DATABASE_USER", "appuser")
DATABASE_PASSWORD = os.environ.get("DATABASE_PASSWORD", "supersecret")
CORS_ORIGIN = os.environ.get("CORS_ORIGIN", "*")

# --- App & CORS -------------------------------------------------------------
app = Flask(__name__)
CORS(app, origins=[CORS_ORIGIN] if CORS_ORIGIN != "*" else "*")

# --- Connection pool --------------------------------------------------------
pool = psycopg2.pool.SimpleConnectionPool(
    1, 10,
    host=DATABASE_HOST,
    port=DATABASE_PORT,
    DATABASEname=DATABASE_NAME,
    user=DATABASE_USER,
    password=DATABASE_PASSWORD,
)

def get_conn():
    return pool.getconn()

def put_conn(conn):
    pool.putconn(conn)

# --- Helpers ----------------------------------------------------------------
REQUIRED_FIELDS = ["firstName", "lastName", "email", "password", "confirmPassword", "title"]

def validate_payload(body: dict):
    missing = [k for k in REQUIRED_FIELDS if not (body.get(k) or "").strip()]
    if missing:
        return f"Missing fields: {', '.join(missing)}"
    if body["password"] != body["confirmPassword"]:
        return "Passwords do not match"
    return None

# --- Routes -----------------------------------------------------------------
@app.route("/api/auth/register/", methods=["POST"])
def register():
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    err = validate_payload(body)
    if err:
        return jsonify(detail=err), 400

    first = body["firstName"].strip()
    last = body["lastName"].strip()
    email = body["email"].strip().lower()
    title = body["title"].strip()
    org = (body.get("organization") or "").strip()
    pwd_hash = generate_password_hash(body["password"])

    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                # Check existing email (unique constraint also enforced in DATABASE)
                cur.execute("SELECT 1 FROM app_user WHERE email = %s", (email,))
                if cur.fetchone():
                    return jsonify(detail="Email already registered"), 409

                cur.execute(
                    """
                    INSERT INTO app_user (first_name, last_name, email, password_hash, title, organization)
                    VALUES (%s, %s, %s, %s, %s, NULLIF(%s, ''))
                    RETURNING id, created_at
                    """,
                    (first, last, email, pwd_hash, title, org),
                )
                user_id, created_at = cur.fetchone()

        return jsonify(
            ok=True,
            user={
                "id": user_id,
                "firstName": first,
                "lastName": last,
                "email": email,
                "title": title,
                "organization": org or None,
                "createdAt": created_at.isoformat(),
            },
        ), 201

    except psycopg2.Error as e:
        # You could log e.pgcode / e.pgerror here
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)

@app.route("/healthz", methods=["GET"])
def health():
    # quick health check for compose
    try:
        conn = get_conn()
        with conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1")
        put_conn(conn)
        return jsonify(ok=True), 200
    except Exception:
        return jsonify(ok=False), 500

if __name__ == "__main__":
    # 0.0.0.0 so Docker can expose it
    app.run(host="0.0.0.0", port=8000)

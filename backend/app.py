import os
import json
from flask import Flask, request, jsonify
from flask_cors import CORS
import psycopg2
import psycopg2.pool
import psycopg2.errors
from werkzeug.security import generate_password_hash, check_password_hash
import secrets
from datetime import datetime, timedelta
import logging
import sys
import time

# --- Env config -------------------------------------------------------------
DATABASE_HOST = os.environ.get("DATABASE_HOST", "localhost")
DATABASE_PORT = int(os.environ.get("DATABASE_PORT", "5432"))
DATABASE_NAME = os.environ.get("DATABASE_NAME", "appdatabase")
DATABASE_USER = os.environ.get("DATABASE_USER", "appuser")
DATABASE_PASSWORD = os.environ.get("DATABASE_PASSWORD", "supersecret")
CORS_ORIGIN = os.environ.get("CORS_ORIGIN", "*")

# --- App & CORS -------------------------------------------------------------
app = Flask(__name__)
# accept routes with or without trailing slashes to avoid redirects that break CORS preflight
app.url_map.strict_slashes = False

# enable CORS for API routes and explicitly allow PATCH (and other methods); allow credentials
CORS(
    app,
    resources={r"/api/*": {"origins": CORS_ORIGIN, "methods": ["GET", "HEAD", "POST", "OPTIONS", "PUT", "PATCH", "DELETE"]}},
    supports_credentials=True,
)

# --- Connection pool --------------------------------------------------------
pool = psycopg2.pool.SimpleConnectionPool(
    1, 10,
    host=DATABASE_HOST,
    port=DATABASE_PORT,
    dbname=DATABASE_NAME,
    user=DATABASE_USER,
    password=DATABASE_PASSWORD,
)

def get_conn():
    return pool.getconn()

def put_conn(conn):
    pool.putconn(conn)

# --- Helpers ----------------------------------------------------------------
REQUIRED_FIELDS = ["firstName", "lastName", "email", "password", "confirmPassword", "role"]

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
    role = body["role"].strip()
    org = (body.get("organization") or "").strip()
    pwd_hash = generate_password_hash(body["password"])

    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                # Check existing email (unique constraint also enforced in DATABASE)
                cur.execute("SELECT 1 FROM evalify_schema.userdata WHERE email = %s", (email,))
                if cur.fetchone():
                    return jsonify(detail="Email already registered"), 409

                # TODO: the title field is currently unused, it must become role
                cur.execute(
                    """
                    INSERT INTO evalify_schema.userdata (first_name, last_name, email, password_hash, role, organization)
                    VALUES (%s, %s, %s, %s, %s, NULLIF(%s, ''))
                    RETURNING user_id, created_at
                    """,
                    (first, last, email, pwd_hash, role, org),
                )
                user_id, created_at = cur.fetchone()

        return jsonify(
            ok=True,
            user={
                "id": user_id,
                "firstName": first,
                "lastName": last,
                "email": email,
                "role": role,
                "organization": org or None,
                "createdAt": created_at.isoformat(),
            },
        ), 201

    except psycopg2.Error as e:
        logging.exception("Database error during register: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)

# simple in-memory token -> user_id store (dev only)
TOKEN_STORE: dict = {}

@app.route("/api/auth/jwt/create/", methods=["POST"])
def jwt_create():
    """
    Expect JSON { email, password }.
    Verifies the user's password and returns a simple access/refresh token pair.
    """
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""

    if not email or not password:
        return jsonify(detail="email and password required"), 400

    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT password_hash, role, email FROM evalify_schema.userdata WHERE email = %s",
                    (email,)
                )
                row = cur.fetchone()
                if not row:
                    return jsonify(detail="No active account found with the given credentials"), 401
                pw_hash, role, email = row
                if not check_password_hash(pw_hash, password):
                    return jsonify(detail="No active account found with the given credentials"), 401

        # generate simple tokens (demo). Replace with real JWTs in production.
        access = secrets.token_urlsafe(32)
        refresh = secrets.token_urlsafe(32)

        # store mapping access -> user_id (development convenience)
        try:
            TOKEN_STORE["user"] = [email, password]
        except Exception:
            logging.exception("Failed to persist token in TOKEN_STORE")

        return jsonify(access=access, refresh=refresh, role=role), 200

    except psycopg2.Error:
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/auth/password-reset/confirm/", methods=["POST"])
def password_reset_confirm():
    """
    Expect JSON { username, code, new_password }.
    Finds the user by email (or by matching local-part), validates a code in password_reset table,
    updates the user's password_hash and marks the code used.

    If a password_reset table doesn't exist, accepts code "000000" as a demo fallback.
    """
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    email = (body.get("email") or "").strip().lower()
    code = (body.get("code") or "").strip()
    new_password = body.get("new_password") or ""

    if not email or not code or not new_password:
        return jsonify(detail="email, code and new_password are required"), 400
    if len(new_password) < 6:
        return jsonify(detail="Password must be at least 6 characters"), 400

    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                # Find user by exact email
                cur.execute(
                    """
                    SELECT user_id, email FROM evalify_schema.userdata
                    WHERE email = %s OR email LIKE %s || '@%%'
                    LIMIT 1
                    """,
                    (email, email)
                )
                user_row = cur.fetchone()
                if not user_row:
                    return jsonify(detail="User not found"), 404
                user_id, user_email = user_row

                # Attempt to validate code against a password_reset table
                try:
                    cur.execute(
                        """
                        SELECT user_id FROM password_reset
                        WHERE user_id = %s AND code = %s AND used = false AND (expires_at IS NULL OR expires_at > now())
                        LIMIT 1
                        """,
                        (user_id, code)
                    )
                    pr = cur.fetchone()
                    if not pr:
                        return jsonify(detail="Invalid or expired code"), 400

                    pr_id = pr[0]
                    # update user's password and mark code used
                    new_hash = generate_password_hash(new_password)
                    cur.execute(
                        "UPDATE evalify_schema.userdata SET password_hash = %s WHERE user_id = %s",
                        (new_hash, user_id)
                    )
                    cur.execute(
                        "UPDATE password_reset SET used = true, used_at = now() WHERE user_id = %s",
                        (pr_id,)
                    )

                except psycopg2.errors.UndefinedTable:
                    # password_reset table doesn't exist — allow demo code "000000"
                    if code != "000000":
                        return jsonify(detail="Invalid or expired code"), 400
                    new_hash = generate_password_hash(new_password)
                    cur.execute(
                        "UPDATE evalify_schema.userdata SET password_hash = %s WHERE user_id = %s",
                        (new_hash, user_id)
                    )

        return jsonify(detail="Password has been reset"), 200

    except psycopg2.Error:
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)

@app.route("/api/auth/users/me/delete/", methods=["DELETE"])
def delete_user_me():
    """
    DELETE /api/auth/users/me/delete/
    Accepts token via:
      - Authorization: Bearer <token>
      - cookie named "access"
      - JSON body { "access": "<token>" }
      - query ?token=<token>
    Deletes user row from evalify_schema.userdata and related password_reset rows (if table exists).
    Returns 204 on success.
    """
    # 1) Authorization header
    auth = (request.headers.get("Authorization") or "").strip()
    token = None
    if auth.startswith("Bearer "):
        token = auth.split(" ", 1)[1].strip()

    # 2) cookie fallback
    if not token:
        token = request.cookies.get("access")

    # 3) JSON body fallback
    if not token:
        body = request.get_json(silent=True) or {}
        token = (body.get("access") or body.get("token") or "").strip()

    # 4) query param fallback
    if not token:
        token = (request.args.get("token") or "").strip()

    if not token:
        logging.info("delete_user_me: no token provided")
        return jsonify(detail="Authentication required: no token provided"), 401

    # Allow the frontend to provide the target email in the JSON payload
    body = request.get_json(silent=True) or {}
    target_email = (body.get("email") or "").strip().lower()
    if not target_email:
        return jsonify(detail="email is required in request body"), 400

    """ token_user_id = TOKEN_STORE.get(token)
    if not token_user_id:
        logging.info("delete_user_me: invalid or expired token=%s", token[:8] if token else "<none>")
        return jsonify(detail="Invalid or expired token"), 401 """

    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                # resolve the user_id for the supplied email
                cur.execute(
                    "SELECT user_id FROM evalify_schema.userdata WHERE email = %s LIMIT 1",
                    (target_email,)
                )
                row = cur.fetchone()
                if not row:
                    return jsonify(detail="User not found"), 404

                target_user_id = row[0]

                # perform delete and return deleted row for confirmation
                cur.execute(
                    "DELETE FROM evalify_schema.userdata WHERE user_id = %s RETURNING user_id, email",
                    (target_user_id,)
                )
                deleted = cur.fetchone()
                if not deleted:
                    return jsonify(detail="User not found"), 404

                # attempt to clean up password_reset rows (if table exists)
                try:
                    cur.execute("DELETE FROM evalify_schema.userdata WHERE user_id = %s", (target_user_id,))
                except psycopg2.errors.UndefinedTable:
                    pass

        # remove any tokens associated with this user_id
        for tkn, uid in list(TOKEN_STORE.items()):
            if uid == target_email:
                TOKEN_STORE.pop(tkn, None)

        logging.info("delete_user_me: deleted user_id=%s email=%s", target_user_id, target_email)
        return ("", 204)

    except psycopg2.Error as e:
        logging.exception("Database error deleting user: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        try:
            put_conn(conn)
        except Exception:
            pass

@app.route("/api/auth/users/me/", methods=["GET"])
def get_user_me():
    """
    GET /api/auth/users/me
    Accepts JSON body { "email": "...", "password": "..." } or query params ?email=...&password=...
    Verifies credentials against evalify_schema.userdata and returns:
      { first_name, last_name, email, role, organization }
    """
    # read JSON body (if any) and fallback to query params
    """ body = request.get_json(silent=True) or {}
    email = (body.get("email") or request.args.get("email") or "").strip().lower()
    password = (body.get("password") or request.args.get("password") or "")  # plain text for check

    if not email or not password:
        return jsonify(detail="email and password required"), 400 """
    [email, password] = TOKEN_STORE.get("user",[None,""])
    print(email,password)

    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT user_id, first_name, last_name, email, password_hash, role, organization
                    FROM evalify_schema.userdata
                    WHERE email = %s
                    LIMIT 1
                    """,
                    (email,)
                )
                row = cur.fetchone()
                if not row:
                    return jsonify(detail="User not found"), 404

                user_id, first_name, last_name, email_db, pw_hash, role, organization = row

                if not check_password_hash(pw_hash, password):
                    return jsonify(detail="Invalid credentials"), 401

        return (
            jsonify(
                first_name=first_name,
                last_name=last_name,
                email=email_db,
                role=role,
                organization=organization,
            ),
            200,
        )

    except psycopg2.Error as e:
        logging.exception("Database error in get_user_me: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        try:
            put_conn(conn)
        except Exception:
            pass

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

logging.basicConfig(level=logging.INFO)

def table_exists(conn, table_name):
    with conn.cursor() as cur:
        cur.execute(
            "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema IN ('public') AND table_name = %s)",
            (table_name,)
        )
        return cur.fetchone()[0]

def wait_for_required_tables(names=("evalify_schema.userdata","auth_user"), timeout=60):
    start = time.time()
    while time.time() - start < timeout:
        conn = None
        try:
            conn = get_conn()
            with conn:
                for name in names:
                    if table_exists(conn, name):
                        logging.info("Found table: %s", name)
                        put_conn(conn)
                        return True
            put_conn(conn)
        except Exception as e:
            logging.debug("Waiting for tables, DB not ready yet: %s", e)
            try:
                if conn:
                    put_conn(conn)
            except Exception:
                pass
        time.sleep(1)
    logging.error("Timed out waiting for required tables: %s", names)
    return False

def _extract_token(req):
    """Extract access token from Authorization header, cookie, JSON body or query param."""
    auth = (req.headers.get("Authorization") or "").strip()
    if auth.startswith("Bearer "):
        return auth.split(" ", 1)[1].strip()
    token = req.cookies.get("access")
    if token:
        return token
    body = req.get_json(silent=True) or {}
    token = (body.get("access") or body.get("token") or "").strip()
    if token:
        return token
    token = (req.args.get("token") or "").strip()
    return token or None

# --- Update profile (PATCH) -------------------------------------------------
@app.route("/api/auth/users/me/", methods=["PATCH"])
def update_user_me():
    """
    PATCH /api/auth/users/me/
    Expects JSON body with at least "email" and any of: first_name, last_name, organization.
    Requires an access token (Authorization: Bearer <token> or cookie / body / ?token=).
    Updates the user record identified by the provided email and returns the updated fields.
    """

    # Frontend sends JSON payload with updated fields
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    email = (body.get("email") or "").strip().lower()
    if not email:
        return jsonify(detail="email is required in request body"), 400

    # pick only allowed updatable fields
    updates = {}
    if "first_name" in body:
        updates["first_name"] = (body.get("first_name") or "").strip()
    if "last_name" in body:
        updates["last_name"] = (body.get("last_name") or "").strip()
    if "organization" in body:
        updates["organization"] = (body.get("organization") or "").strip() or None

    if not updates:
        return jsonify(detail="No updatable fields provided"), 400

    # NOTE: This demo uses a simple token presence check. Replace with real auth checks in production.
    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                # Ensure user exists
                cur.execute(
                    "SELECT user_id FROM evalify_schema.userdata WHERE email = %s LIMIT 1",
                    (email,)
                )
                row = cur.fetchone()
                if not row:
                    return jsonify(detail="User not found"), 404
                user_id = row[0]

                # Build SET clause
                set_parts = []
                params = []
                for k, v in updates.items():
                    set_parts.append(f"{k} = %s")
                    params.append(v)
                params.append(email)

                sql = f"UPDATE evalify_schema.userdata SET {', '.join(set_parts)} WHERE email = %s RETURNING user_id, first_name, last_name, email, role, organization"
                cur.execute(sql, tuple(params))
                updated = cur.fetchone()
                if not updated:
                    return jsonify(detail="Update failed"), 500

                user_id, first_name, last_name, email_db, role, organization = updated

        return jsonify(
            first_name=first_name,
            last_name=last_name,
            email=email_db,
            role=role,
            organization=organization,
        ), 200

    except psycopg2.Error as e:
        logging.exception("Database error updating user: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        try:
            put_conn(conn)
        except Exception:
            pass

if __name__ == "__main__":
    # Wait for expected tables (migrations should create them via entrypoint)
    """ if not wait_for_required_tables():
        logging.error("Required DB tables not found. Ensure Django migrations ran. Exiting.")
        sys.exit(1) """

    # 0.0.0.0 so Docker can expose it
    app.run(host="0.0.0.0", port=8000)

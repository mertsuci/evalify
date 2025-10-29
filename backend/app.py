import os
import json
import shutil
import hashlib
import unicodedata
from werkzeug.utils import secure_filename
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from flask_mail import Mail, Message
import psycopg2
import psycopg2.pool
import psycopg2.errors
from werkzeug.security import generate_password_hash, check_password_hash
import secrets
from datetime import datetime, timedelta
import logging
import sys
import time
from typing import Any, Dict, List, Type, TypeVar, Optional
from psycopg2.extras import RealDictCursor
from pathlib import Path

from werkzeug.utils import secure_filename
import os, io, zipfile, unicodedata

# Import email service
from services.email_service import send_welcome_email

#================================================================    
# Start of Configuration
#================================================================

# --- Env config -------------------------------------------------------------
DATABASE_HOST = os.environ.get("DATABASE_HOST", "localhost")
DATABASE_PORT = int(os.environ.get("DATABASE_PORT", "5432"))
DATABASE_NAME = os.environ.get("DATABASE_NAME", "appdatabase")
DATABASE_USER = os.environ.get("DATABASE_USER", "appuser")
DATABASE_PASSWORD = os.environ.get("DATABASE_PASSWORD", "supersecret")
CORS_ORIGIN = os.environ.get("CORS_ORIGIN", "*")

# Email configuration
MAIL_SERVER = os.environ.get("MAIL_SERVER", "sandbox.smtp.mailtrap.io")
MAIL_PORT = int(os.environ.get("MAIL_PORT", "2525"))
MAIL_USE_TLS = os.environ.get("MAIL_USE_TLS", "True").lower() == "true"
MAIL_USE_SSL = os.environ.get("MAIL_USE_SSL", "False").lower() == "true"
MAIL_USERNAME = os.environ.get("MAIL_USERNAME", "")
MAIL_PASSWORD = os.environ.get("MAIL_PASSWORD", "")
MAIL_DEFAULT_SENDER = os.environ.get("MAIL_DEFAULT_SENDER", "noreply@evalify.com")
MAIL_DEFAULT_SENDER_NAME = os.environ.get("MAIL_DEFAULT_SENDER_NAME", "Evalify Platform")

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

# --- Flask-Mail Configuration -----------------------------------------------
app.config['MAIL_SERVER'] = MAIL_SERVER
app.config['MAIL_PORT'] = MAIL_PORT
app.config['MAIL_USE_TLS'] = MAIL_USE_TLS
app.config['MAIL_USE_SSL'] = MAIL_USE_SSL
app.config['MAIL_USERNAME'] = MAIL_USERNAME
app.config['MAIL_PASSWORD'] = MAIL_PASSWORD
app.config['MAIL_DEFAULT_SENDER'] = (MAIL_DEFAULT_SENDER_NAME, MAIL_DEFAULT_SENDER)

# Initialize Flask-Mail
mail = Mail(app)

#================================================================    
# End of Configuration
#================================================================


#================================================================    
# Start of Database Connection Management 
#================================================================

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

#================================================================    
# End of Database Connection Management
#================================================================


#================================================================    
# Start of Helper Functions & Base Classes
#================================================================

# --- Helpers ----------------------------------------------------------------
REQUIRED_FIELDS = ["first_name", "last_name", "email", "password", "confirm_password", "role"]

def validate_payload(body: dict):
    missing = [k for k in REQUIRED_FIELDS if not (body.get(k) or "").strip()]
    if missing:
        return f"Missing fields: {', '.join(missing)}"
    if body["password"] != body["confirm_password"]:
        return "Passwords do not match"
    return None

ALLOWED_EXTENSIONS = {'txt', 'pdf', 'png', 'jpg', 'jpeg', 'gif', 'java', 'py', 'cpp', 'h', 'c', 'cs', 'js', 'ts'}
UPLOAD_BASE = "/app/uploads"
UPLOAD_TEMP = os.path.join(UPLOAD_BASE, "temp")
UPLOAD_ARTIFACTS = os.path.join(UPLOAD_BASE, "artifacts")

# Ensure directories exist
os.makedirs(UPLOAD_TEMP, exist_ok=True)
os.makedirs(UPLOAD_ARTIFACTS, exist_ok=True)
    
def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def get_file_hash(file_path):
    """Calculate SHA-256 hash of file"""
    sha256_hash = hashlib.sha256()
    with open(file_path, "rb") as f:
        for byte_block in iter(lambda: f.read(4096), b""):
            sha256_hash.update(byte_block)
    return sha256_hash.hexdigest()

def save_artifact_file(temp_path, filename):
    """Move file from temp to permanent storage, return permanent path"""
    safe_name = secure_filename(filename)
    # Create date-based subdirectories to prevent too many files in one dir
    today = datetime.now().strftime('%Y/%m/%d')
    artifact_dir = os.path.join(UPLOAD_ARTIFACTS, today)
    os.makedirs(artifact_dir, exist_ok=True)
    
    # Add timestamp to filename to ensure uniqueness
    timestamp = datetime.now().strftime('%H%M%S')
    final_name = f"{timestamp}_{safe_name}"
    final_path = os.path.join(artifact_dir, final_name)
    
    shutil.move(temp_path, final_path)
    return final_path

T = TypeVar("T", bound="BaseModel")

class BaseModel:
    """
    Minimal, inheritable DB-backed model.
    Subclasses MUST define:
        table_name: str
        fields: List[str]  # columns except primary key
    Optional:
        pk_name: str = "id"
    """

    table_name: str = None
    fields: List[str] = []
    pk_name: str = "id"

    def __init__(self, **kwargs):
        # set all fields and pk (if provided)
        setattr(self, self.pk_name, kwargs.get(self.pk_name))
        for f in self.fields:
            setattr(self, f, kwargs.get(f))

    def to_dict(self) -> Dict[str, Any]:
        """Return dict of all columns (including pk)."""
        d = {self.pk_name: getattr(self, self.pk_name, None)}
        for f in self.fields:
            d[f] = getattr(self, f, None)
        return d

    @classmethod
    def _ensure_meta(cls):
        if cls.table_name is None or not isinstance(cls.fields, (list, tuple)):
            raise NotImplementedError("Subclasses must set table_name and fields.")

    @classmethod
    def from_row(cls: Type[T], row: Dict[str, Any]) -> T:
        """Create instance from dict-like row (e.g. RealDictCursor result)."""
        params = {**row}
        return cls(**params)

    @classmethod
    def from_db(cls: Type[T], conn: psycopg2.extensions.connection, pk_value: Any) -> Optional[T]:
        """
        Fetch a single row by primary key and return a model instance, or None if not found.
        conn: psycopg2 connection
        """
        cls._ensure_meta()
        query = f"SELECT {cls.pk_name}, {', '.join(cls.fields)} FROM {cls.table_name} WHERE {cls.pk_name} = %s"
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(query, (pk_value,))
            row = cur.fetchone()
            if not row:
                return None
            return cls.from_row(row)

    @classmethod
    def bulk_from_query(cls: Type[T], conn: psycopg2.extensions.connection, where_clause: str = "", params: tuple = ()):
        """
        Return list of instances filtered by where_clause (string WITHOUT leading 'WHERE',
        e.g. "project_id = %s", params=(42,))
        """
        cls._ensure_meta()
        base = f"SELECT {cls.pk_name}, {', '.join(cls.fields)} FROM {cls.table_name}"
        q = base + ((" WHERE " + where_clause) if where_clause else "")
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(q, params)
            rows = cur.fetchall()
            return [cls.from_row(r) for r in rows]

    def save(self, conn: psycopg2.extensions.connection):
        """
        INSERT or UPDATE depending on whether pk is set.
        This method commits the transaction (caller can use conn.autocommit=False to control)
        """
        self._ensure_meta()
        pk_val = getattr(self, self.pk_name, None)

        if pk_val is None:
            # INSERT
            cols = ", ".join(self.fields)
            placeholders = ", ".join(["%s"] * len(self.fields))
            values = [getattr(self, f) for f in self.fields]
            sql = f"INSERT INTO {self.table_name} ({cols}) VALUES ({placeholders}) RETURNING {self.pk_name}"
            with conn.cursor() as cur:
                cur.execute(sql, values)
                new_id = cur.fetchone()[0]
                setattr(self, self.pk_name, new_id)
            conn.commit()
        else:
            # UPDATE
            set_pairs = ", ".join([f"{f} = %s" for f in self.fields])
            values = [getattr(self, f) for f in self.fields]
            values.append(pk_val)
            sql = f"UPDATE {self.table_name} SET {set_pairs} WHERE {self.pk_name} = %s"
            with conn.cursor() as cur:
                cur.execute(sql, values)
            conn.commit()

    def delete(self, conn: psycopg2.extensions.connection):
        """Delete the row by primary key. After delete, pk remains but row no longer exists."""
        pk_val = getattr(self, self.pk_name, None)
        if pk_val is None:
            raise ValueError("Cannot delete object without primary key set.")
        sql = f"DELETE FROM {self.table_name} WHERE {self.pk_name} = %s"
        with conn.cursor() as cur:
            cur.execute(sql, (pk_val,))
        conn.commit()

#================================================================    
# End of Helper Functions & Base Classes
#================================================================


#================================================================    
# Start of Authentication & User Management Endpoints
#================================================================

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

    first = body["first_name"].strip()
    last = body["last_name"].strip()
    email = body["email"].strip().lower()
    role = body["role"].strip()
    org = (body.get("organization") or "").strip()
    pwd_hash = generate_password_hash(body["password"])

    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                # Check existing email (unique constraint also enforced in DATABASE)
                cur.execute("SELECT 1 FROM evalify_schema.users WHERE email = %s", (email,))
                cur.execute("SELECT 1 FROM evalify_schema.users WHERE email = %s", (email,))
                if cur.fetchone():
                    return jsonify(detail="Email already registered"), 409

                # Check if username exists, if so append number
                cur.execute("SELECT 1 FROM evalify_schema.users WHERE email = %s", (email,))
                if cur.fetchone():
                    import random

                # Insert into users table (username is now required, organization removed from users table)
                cur.execute(
                    """
                    INSERT INTO evalify_schema.users (first_name, last_name, email, password_hash, role, organization)
                    VALUES (%s, %s, %s, %s, %s, NULLIF(%s, ''))
                    RETURNING user_id, created_at
                    """,
                    (first, last, email,pwd_hash, role, org),
                )
                user_id, created_at = cur.fetchone()

        # Send welcome email (non-blocking - don't fail registration if email fails)
        try:
            user_data = {
                'email': email,
                'first_name': first,
                'last_name': last,
                'role': role
            }
            email_result = send_welcome_email(mail, user_data, conn)
            if email_result['success']:
                logging.info(f"Welcome email sent to {email}")
            else:
                logging.warning(f"Failed to send welcome email to {email}: {email_result['message']}")
        except Exception as e:
            # Log error but don't fail the registration
            logging.error(f"Error sending welcome email to {email}: {str(e)}")

        return jsonify(
            ok=True,
            user={
                "id": user_id,
                "first_name": first,
                "last_name": last,
                "email": email,
                "role": role,
                "organization": org or None,
                "created_at": created_at.isoformat(),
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
                    "SELECT password_hash, role, email FROM evalify_schema.users WHERE email = %s",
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
                    SELECT user_id, email FROM evalify_schema.users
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
                        "UPDATE evalify_schema.users SET password_hash = %s WHERE user_id = %s",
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
                        "UPDATE evalify_schema.users SET password_hash = %s WHERE user_id = %s",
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
    Deletes user row from evalify_schema.users and related password_reset rows (if table exists).
    Deletes user row from evalify_schema.users and related password_reset rows (if table exists).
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
                    "SELECT user_id FROM evalify_schema.users WHERE email = %s LIMIT 1",
                    (target_email,)
                )
                row = cur.fetchone()
                if not row:
                    return jsonify(detail="User not found"), 404

                target_user_id = row[0]

                # perform delete and return deleted row for confirmation
                cur.execute(
                    "DELETE FROM evalify_schema.users WHERE user_id = %s RETURNING user_id, email",
                    (target_user_id,)
                )
                deleted = cur.fetchone()
                if not deleted:
                    return jsonify(detail="User not found"), 404

                # attempt to clean up password_reset rows (if table exists)
                try:
                    cur.execute("DELETE FROM evalify_schema.users WHERE user_id = %s", (target_user_id,))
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
    Verifies credentials against evalify_schema.users and returns:
    Verifies credentials against evalify_schema.users and returns:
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
                    FROM evalify_schema.users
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
                organization=organization,  # organization removed from users table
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

def wait_for_required_tables(names=("evalify_schema.users","auth_user"), timeout=60):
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
                    "SELECT user_id FROM evalify_schema.users WHERE email = %s LIMIT 1",
                    (email,)
                )
                row = cur.fetchone()
                if not row:
                    return jsonify(detail="User not found"), 404
                user_id = row[0]

                # Build SET clause (remove organization as it's not in users table)
                set_parts = []
                params = []
                for k, v in updates.items():
                    set_parts.append(f"{k} = %s")
                    params.append(v)
                params.append(email)

                sql = f"UPDATE evalify_schema.users SET {', '.join(set_parts)} WHERE email = %s RETURNING user_id, first_name, last_name, email, role, organization"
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
            organization=organization,  # organization removed from users table
        ), 200

    except psycopg2.Error as e:
        logging.exception("Database error updating user: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        try:
            put_conn(conn)
        except Exception:
            pass

#================================================================    
# End of Authentication & User Management Endpoints
#================================================================


#================================================================    
# Start of Project/Study endpoints
#================================================================   

# --- Study / Project endpoints -------------------------------------------------
from psycopg2.extras import RealDictCursor

class Study(BaseModel):
    table_name = "evalify_schema.studies"
    pk_name = "id"
    fields = [
        "title",
        "description",
        "objectives",
        "created_by",
        "status",
        "start_date",
        "end_date",
        "max_participants",
        "min_participants",
        "blind_evaluation",
        "anonymization_settings",
        "instructions",
    ]


@app.route("/api/projects/", methods=["POST"])
def create_project():
    """
    Create a new study and optionally upload artifacts.
    """
    token = _extract_token(request)
    if not token or "user" not in TOKEN_STORE:
        return jsonify(detail="Authentication required"), 401

    email, password = TOKEN_STORE["user"]
    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                u = cur.fetchone()
                if not u:
                    return jsonify(detail="User not found"), 404
                user_id = u[0]

                # Create study
                title = request.form.get("title") or f"Untitled {int(time.time())}"
                description = request.form.get("description") or ""

                study = Study(
                    title=title,
                    description=description,
                    created_by=user_id,
                    status="draft"
                )
                study.save(conn)

        # If files were included, call the artifact upload endpoint
        if request.files.getlist("artifacts"):
            with app.test_client() as client:
                data = {
                    **request.form,
                    'study_id': study.id,
                    'artifacts': [
                        (f, f.filename) for f in request.files.getlist("artifacts")
                    ]
                }
                headers = {'Authorization': request.headers.get('Authorization')}
                upload_response = client.post(
                    '/api/artifacts/upload',
                    data=data,
                    content_type='multipart/form-data',
                    headers=headers
                )
                artifacts = upload_response.json.get('artifacts', []) if upload_response.status_code == 201 else []

        else:
            artifacts = []

        return jsonify({
            'id': study.id,
            'title': study.title,
            'description': study.description,
            'artifacts': artifacts,
            'created_by': user_id,
            'status': study.status
        }), 201

    except Exception as e:
        logging.exception("create_project error: %s", e)
        return jsonify(detail="Server error creating project"), 500
    finally:
        put_conn(conn)


@app.route("/api/projects/", methods=["GET"])
def list_projects():
    """
    Return only the studies created by the authenticated user.
    """
    token = _extract_token(request)
    if not token or "user" not in TOKEN_STORE:
        return jsonify(detail="Authentication required"), 401

    email, password = TOKEN_STORE["user"]

    conn = get_conn()
    try:
        with conn.cursor() as cur:
            # Get current user id
            cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
            user_row = cur.fetchone()
            if not user_row:
                return jsonify(detail="User not found"), 404
            current_user_id = user_row[0]

        # Fetch only studies created by this user
        studies = Study.bulk_from_query(conn, "created_by = %s", (current_user_id,))
        return jsonify([s.to_dict() for s in studies]), 200

    except psycopg2.Error as e:
        logging.exception("Database error listing projects: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500

    finally:
        put_conn(conn)


@app.route("/api/projects/artifacts/", methods=["GET"])
def list_project_artifacts():
    """
    Get all studies (owned by the authenticated user) with their related artifacts and artifact counts.
    Returns: {
        studies: [{
            id: int,
            title: str,
            artifact_count: int,
            artifacts: [{
                id: int,
                title: str,
                type: str,
                file_path: str,
                ...
            }, ...]
        }, ...]
    }
    """
    # --- Authentication check ---
    token = _extract_token(request)
    if not token or "user" not in TOKEN_STORE:
        return jsonify(detail="Authentication required"), 401

    email, password = TOKEN_STORE["user"]

    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # --- Get current user's ID ---
            cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
            user_row = cur.fetchone()
            if not user_row:
                return jsonify(detail="User not found"), 404
            current_user_id = user_row["user_id"]

            # --- Main query: get studies created by this user with artifact details ---
            cur.execute("""
                SELECT 
                    s.id,
                    s.title,
                    s.description,
                    s.status,
                    COUNT(DISTINCT sa.artifact_id) AS artifact_count,
                    COALESCE(json_agg(
                        json_build_object(
                            'id', a.id,
                            'title', a.title,
                            'type', a.type,
                            'file_path', a.file_path,
                            'file_size', a.file_size,
                            'mime_type', a.mime_type,
                            'created_at', a.created_at
                        )
                        ORDER BY a.created_at DESC
                    ) FILTER (WHERE a.id IS NOT NULL), '[]') AS artifacts
                FROM evalify_schema.studies s
                LEFT JOIN evalify_schema.study_artifacts sa ON s.id = sa.study_id
                LEFT JOIN evalify_schema.artifacts a ON sa.artifact_id = a.id
                WHERE s.created_by = %s
                GROUP BY s.id, s.title, s.description, s.status
                ORDER BY s.created_at DESC
            """, (current_user_id,))

            studies = cur.fetchall()

            # --- Prepare response JSON ---
            return jsonify({
                "studies": studies,
                "total_studies": len(studies),
                "total_artifacts": sum(s["artifact_count"] for s in studies)
            }), 200

    except psycopg2.Error as e:
        logging.exception("Database error listing project artifacts: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/projects/<int:study_id>/", methods=["PATCH"])
def update_project(study_id):
    """
    Update study title/description
    """
    token = _extract_token(request)
    if not token or "user" not in TOKEN_STORE:
        return jsonify(detail="Authentication required"), 401
    body = request.get_json(silent=True) or {}

    # --- get current user info ---
    email, password = TOKEN_STORE["user"]

    conn = get_conn()
    try:
        with conn.cursor() as cur:
            # get current user_id
            cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
            user_row = cur.fetchone()
            if not user_row:
                return jsonify(detail="User not found"), 404
            current_user_id = user_row[0]

            # verify ownership of study
            cur.execute("SELECT created_by FROM evalify_schema.studies WHERE id = %s", (study_id,))
            owner = cur.fetchone()
            if not owner:
                return jsonify(detail="Study not found"), 404
            if owner[0] != current_user_id:
                return jsonify(detail="Forbidden: you can only update your own studies"), 403

        # perform update
        s = Study.from_db(conn, study_id)
        if not s:
            return jsonify(detail="Not found"), 404
        if "title" in body:
            s.title = body["title"]
        if "description" in body:
            s.description = body["description"]
        s.save(conn)
        return jsonify(s.to_dict()), 200
    finally:
        put_conn(conn)


@app.route("/api/projects/<int:study_id>/", methods=["DELETE"])
def delete_project(study_id):
    """Delete study by ID"""
    token = _extract_token(request)
    if not token or "user" not in TOKEN_STORE:
        return jsonify(detail="Authentication required"), 401

    # --- get current user info ---
    email, password = TOKEN_STORE["user"]

    conn = get_conn()
    try:
        with conn.cursor() as cur:
            # get current user_id
            cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
            user_row = cur.fetchone()
            if not user_row:
                return jsonify(detail="User not found"), 404
            current_user_id = user_row[0]

            # verify ownership of study
            cur.execute("SELECT created_by FROM evalify_schema.studies WHERE id = %s", (study_id,))
            owner = cur.fetchone()
            if not owner:
                return jsonify(detail="Study not found"), 404
            if owner[0] != current_user_id:
                return jsonify(detail="Forbidden: you can only delete your own studies"), 403

        # perform deletion
        s = Study.from_db(conn, study_id)
        if not s:
            return jsonify(detail="Not found"), 404
        s.delete(conn)
        return ("", 204)
    finally:
        put_conn(conn)


@app.route("/api/projects/<int:study_id>/artifacts/", methods=["GET"])
def download_study_artifacts(study_id):
    """
    Download all artifacts for a study as a single ZIP file.
    """
    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # Verify study exists
            cur.execute("""
                SELECT s.id, s.title 
                FROM evalify_schema.studies s
                WHERE s.id = %s
            """, (study_id,))
            study = cur.fetchone()
            if not study:
                return jsonify(detail="Study not found"), 404

            # Get artifacts
            cur.execute("""
                SELECT 
                    a.id,
                    a.title,
                    a.file_path,
                    a.mime_type,
                    a.file_size
                FROM evalify_schema.artifacts a
                JOIN evalify_schema.study_artifacts sa ON a.id = sa.artifact_id
                WHERE sa.study_id = %s
            """, (study_id,))
            artifacts = cur.fetchall()
            if not artifacts:
                return jsonify(detail="No artifacts found"), 404

            # Helper: safe-ish slug for titles (unicode-friendly, ASCII fallback)
            def _slug(text: str) -> str:
                text = unicodedata.normalize("NFKD", text).strip()
                text = "".join(ch for ch in text if ch.isalnum() or ch in (" ", "-", "_", "."))
                text = "-".join(text.split())
                return text or "file"

            # Build ZIP in a spooled temp file (spills to disk after threshold)
            zip_buffer = io.BytesIO()
            compression = zipfile.ZIP_DEFLATED if zipfile.is_zipfile != True else zipfile.ZIP_STORED  # conservative fallback
            with zipfile.ZipFile(zip_buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
                used_names = set()
                root_folder = _slug(study["title"]) or f"study-{study['id']}"

                included_any = False
                for art in artifacts:
                    file_path = art["file_path"]
                    if not file_path or not os.path.isfile(file_path):
                        # Skip missing files; you can log this if you want
                        continue

                    base_name = secure_filename(_slug(art["title"])) or f"artifact-{art['id']}"
                    ext = os.path.splitext(file_path)[1]  # keep original extension if present
                    candidate = f"{base_name}{ext}"

                    # Ensure unique filename inside the zip
                    i = 1
                    arcname = f"{root_folder}/{candidate}"
                    while arcname in used_names:
                        candidate = f"{base_name}_{i}{ext}"
                        arcname = f"{root_folder}/{candidate}"
                        i += 1
                    used_names.add(arcname)

                    # Add file by path (does not load whole file into RAM)
                    zf.write(file_path, arcname)
                    included_any = True

            if not included_any:
                return jsonify(detail="No artifact files exist on disk to include."), 404

            # Prepare response
            zip_buffer.seek(0)
            download_name = f"{_slug(study['title']) or f'study-{study['id']}'}-artifacts.zip"
            return send_file(
                zip_buffer,
                mimetype="application/zip",
                as_attachment=True,
                download_name=download_name
            )

    except psycopg2.Error as e:
        logging.exception("Database error downloading artifacts: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    except Exception as e:
        logging.exception("Error creating artifact ZIP: %s", str(e))
        return jsonify(detail="Failed to build ZIP"), 500
    finally:
        put_conn(conn)
        
           
#================================================================    
# End of Project/Study endpoints
#================================================================   


#================================================================    
# Start of Artifact Endpoints
#================================================================   


@app.route("/api/artifacts/upload", methods=["POST"])
def upload_artifacts():
    """
    Upload artifacts and create DB records.
    Expects multipart/form-data with:
    - artifacts[]: files to upload
    - artifact_metadata[]: JSON strings with metadata for each file
    - study_id: ID of study to link artifacts to
    Returns: { artifacts: [{ id, name, size }] }
    """
    token = _extract_token(request)
    if not token or "user" not in TOKEN_STORE:
        return jsonify(detail="Authentication required"), 401

    email, password = TOKEN_STORE["user"]
    study_id = request.form.get("study_id")
    if not study_id:
        return jsonify(detail="study_id is required"), 400

    # Ensure upload directories exist
    os.makedirs(UPLOAD_TEMP, exist_ok=True)
    os.makedirs(UPLOAD_ARTIFACTS, exist_ok=True)

    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user = cur.fetchone()
                if not user:
                    return jsonify(detail="User not found"), 404
                user_id = user[0]

                # Verify study exists and user has access
                cur.execute("""
                    SELECT id FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, user_id))
                if not cur.fetchone():
                    return jsonify(detail="Study not found or access denied"), 404

                files = request.files.getlist("artifacts")
                metadata_list = request.form.getlist("artifact_metadata")
                saved_artifacts = []

                for i, file in enumerate(files):
                    if not file or not allowed_file(file.filename):
                        continue

                    # Save to temp location
                    safe_name = secure_filename(file.filename)
                    temp_path = os.path.join(UPLOAD_TEMP, safe_name)
                    file.save(temp_path)

                    # Get file info
                    file_size = os.path.getsize(temp_path)
                    file_hash = get_file_hash(temp_path)

                    # Move to permanent location
                    permanent_path = save_artifact_file(temp_path, safe_name)

                    # Parse metadata
                    try:
                        metadata = json.loads(metadata_list[i]) if i < len(metadata_list) else {}
                    except (ValueError, TypeError):
                        metadata = {}

                    # Insert artifact record
                    cur.execute("""
                        INSERT INTO evalify_schema.artifacts (
                            title, description, type, file_path, storage_type,
                            file_size, file_hash, mime_type, uploaded_by, is_public
                        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        RETURNING id
                    """, (
                        metadata.get('title', safe_name),
                        metadata.get('description', ''),
                        metadata.get('type', 'source_code'),
                        permanent_path,
                        'filesystem',
                        file_size,
                        file_hash,
                        metadata.get('mime_type', file.content_type),
                        user_id,
                        False
                    ))
                    artifact_id = cur.fetchone()[0]

                    # Link artifact to study
                    cur.execute("""
                        INSERT INTO evalify_schema.study_artifacts (study_id, artifact_id)
                        VALUES (%s, %s)
                    """, (study_id, artifact_id))

                    saved_artifacts.append({
                        'id': artifact_id,
                        'name': safe_name,
                        'size': file_size
                    })

                return jsonify({
                    'artifacts': saved_artifacts
                }), 201

    except Exception as e:
        logging.exception("Error uploading artifacts: %s", e)
        return jsonify(detail="Server error uploading artifacts"), 500
    finally:
        put_conn(conn)


@app.route("/api/artifacts/<int:artifact_id>/download")
def download_artifact(artifact_id):
    """
    Download a single artifact file.
    """
    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT title, file_path, mime_type
                FROM evalify_schema.artifacts
                WHERE id = %s
            """, (artifact_id,))
            artifact = cur.fetchone()
            
            if not artifact or not artifact["file_path"]:
                return jsonify(detail="Artifact not found"), 404

            try:
                return send_file(
                    artifact["file_path"],
                    mimetype=artifact["mime_type"],
                    as_attachment=True,
                    download_name=secure_filename(artifact["title"])
                )
            except FileNotFoundError:
                return jsonify(detail="Artifact file not found"), 404

    except psycopg2.Error as e:
        logging.exception("Database error downloading artifact: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/artifacts/<int:artifact_id>/", methods=["DELETE"])
def delete_artifact(artifact_id: int):
    """
    Delete an artifact by ID. Also removes study linkage and file from filesystem if present.
    Requires authentication (same lightweight check as other endpoints).
    """
    token = _extract_token(request)
    if not token or "user" not in TOKEN_STORE:
        return jsonify(detail="Authentication required"), 401

    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get artifact to know its file path
                cur.execute(
                    """
                    SELECT id, file_path
                    FROM evalify_schema.artifacts
                    WHERE id = %s
                    """,
                    (artifact_id,)
                )
                art = cur.fetchone()
                if not art:
                    return jsonify(detail="Artifact not found"), 404

                # Remove study links
                cur.execute(
                    "DELETE FROM evalify_schema.study_artifacts WHERE artifact_id = %s",
                    (artifact_id,)
                )

                # Delete artifact row
                cur.execute(
                    "DELETE FROM evalify_schema.artifacts WHERE id = %s",
                    (artifact_id,)
                )

        # Commit before attempting file removal
        put_conn(conn)
        conn = None

        # Best-effort: delete the file from disk
        try:
            file_path = art.get("file_path") if isinstance(art, dict) else None
            if file_path and os.path.isfile(file_path):
                os.remove(file_path)
        except Exception:
            # Ignore filesystem errors; record is already deleted
            pass

        return ("", 204)
    except psycopg2.Error as e:
        logging.exception("Database error deleting artifact: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        if conn:
            put_conn(conn)

@app.route("/api/artifacts/bulk-delete", methods=["POST"])
def bulk_delete_artifacts():
    """
    Delete multiple artifacts by their IDs.
    Expects JSON: { "artifact_ids": [int] }
    Removes:
    1. Study-artifact relationships
    2. Files from filesystem
    3. Artifact records from database
    Returns count of deleted artifacts.
    """
    token = _extract_token(request)
    if not token or "user" not in TOKEN_STORE:
        return jsonify(detail="Authentication required"), 401

    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    artifact_ids = body.get("artifact_ids", [])
    if not artifact_ids or not isinstance(artifact_ids, list):
        return jsonify(detail="artifact_ids must be a non-empty list"), 400

    conn = get_conn()
    deleted_files = []
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # First get all file paths (we'll need these to delete files)
                cur.execute(
                    """
                    SELECT id, file_path 
                    FROM evalify_schema.artifacts 
                    WHERE id = ANY(%s)
                    """,
                    (artifact_ids,)
                )
                artifacts = cur.fetchall()
                
                if not artifacts:
                    return jsonify(detail="No artifacts found"), 404

                # Store file paths for later deletion
                deleted_files = [art["file_path"] for art in artifacts if art["file_path"]]

                # Remove study relationships first (due to foreign key constraints)
                cur.execute(
                    """
                    DELETE FROM evalify_schema.study_artifacts 
                    WHERE artifact_id = ANY(%s)
                    """,
                    (artifact_ids,)
                )

                # Delete the artifact records
                cur.execute(
                    """
                    DELETE FROM evalify_schema.artifacts 
                    WHERE id = ANY(%s)
                    RETURNING id
                    """,
                    (artifact_ids,)
                )
                deleted = cur.fetchall()

        # After successful DB transaction, remove files
        failed_deletes = []
        for file_path in deleted_files:
            try:
                if file_path and os.path.isfile(file_path):
                    os.remove(file_path)
            except Exception as e:
                failed_deletes.append({"path": file_path, "error": str(e)})

        return jsonify({
            "message": "Artifacts deleted successfully",
            "deleted_count": len(deleted),
            "deleted_ids": [d["id"] for d in deleted],
            "failed_file_deletes": failed_deletes
        }), 200

    except psycopg2.Error as e:
        logging.exception("Database error in bulk delete: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)
        
#================================================================    
# End of Artifact Endpoints
#================================================================   

#================================================================    
# Start of Participants Endpoints
#================================================================   

@app.route("/api/participants/register", methods=["POST"])
def register_participant():
    """
    Register a participant in a study
    Expects JSON:
    {
        "user_id": int,
        "study_id": int,
        "enrollment_status": str,  # optional
        "quiz_score": float,       # optional
        "background_info": dict    # optional
    }
    """
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    # Required fields
    user_id = body.get("user_id")
    study_id = body.get("study_id")

    if not user_id or not study_id:
        return jsonify(detail="user_id and study_id are required"), 400

    # Optional fields with defaults
    enrollment_status = body.get("enrollment_status", "invited")
    quiz_score = body.get("quiz_score")
    background_info = body.get("background_info")

    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                # Verify user exists
                cur.execute(
                    "SELECT user_id FROM evalify_schema.users WHERE user_id = %s",
                    (user_id,)
                )
                if not cur.fetchone():
                    return jsonify(detail="User not found"), 404

                # Verify study exists
                cur.execute(
                    "SELECT id FROM evalify_schema.studies WHERE id = %s",
                    (study_id,)
                )
                if not cur.fetchone():
                    return jsonify(detail="Study not found"), 404

                # Check if already registered
                cur.execute(
                    """
                    SELECT id, enrollment_status 
                    FROM evalify_schema.study_participants 
                    WHERE user_id = %s AND study_id = %s
                    """,
                    (user_id, study_id)
                )
                existing = cur.fetchone()
                if existing:
                    return jsonify(
                        detail="Participant already registered",
                        current_status=existing[1]
                    ), 409

                # Insert new participant
                cur.execute(
                    """
                    INSERT INTO evalify_schema.study_participants (
                        study_id,
                        user_id,
                        enrollment_status,
                        quiz_score,
                        background_info,
                        invitation_sent_at
                    ) VALUES (%s, %s, %s, %s, %s, CURRENT_TIMESTAMP)
                    RETURNING id, enrollment_status, created_at
                    """,
                    (
                        study_id,
                        user_id,
                        enrollment_status,
                        quiz_score,
                        json.dumps(background_info) if background_info else None
                    )
                )
                
                participant_id, status, created_at = cur.fetchone()

                return jsonify({
                    "id": participant_id,
                    "study_id": study_id,
                    "user_id": user_id,
                    "enrollment_status": status,
                    "quiz_score": quiz_score,
                    "created_at": created_at.isoformat(),
                    "message": "Successfully registered participant"
                }), 201

    except psycopg2.errors.UniqueViolation:
        return jsonify(detail="Participant already registered for this study"), 409
    except psycopg2.Error as e:
        logging.exception("Database error registering participant: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)

@app.route("/api/participants/<int:participant_id>/modify", methods=["PATCH"])
def modify_participant_registration(participant_id):
    """
    Modify a participant's registration details.
    Expects JSON with any of these optional fields:
    {
        "quiz_score": float,
        "enrollment_status": str,
        "approved_by": int,
        "approved_at": str,        # ISO timestamp
        "enrolled_at": str,        # ISO timestamp
        "completed_at": str,       # ISO timestamp
        "dropped_at": str,         # ISO timestamp
        "drop_reason": str,
        "background_info": dict,
        "notes": str,
        "invitation_sent_at": str, # ISO timestamp
        "invitation_token": str
    }
    """
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    # Define updatable fields and their types/validation
    UPDATABLE_FIELDS = {
        "quiz_score": float,
        "enrollment_status": str,
        "approved_by": int,
        "approved_at": "timestamp",
        "enrolled_at": "timestamp",
        "completed_at": "timestamp",
        "dropped_at": "timestamp",
        "drop_reason": str,
        "background_info": dict,
        "notes": str,
        "invitation_sent_at": "timestamp",
        "invitation_token": str
    }

    # Build update dict with only provided fields
    updates = {}
    for field, field_type in UPDATABLE_FIELDS.items():
        if field in body:
            value = body[field]
            
            # Skip None values to allow clearing fields
            if value is None:
                updates[field] = None
                continue
                
            # Type validation and conversion
            try:
                if field_type == "timestamp" and value:
                    # Parse ISO timestamp string to datetime
                    updates[field] = datetime.fromisoformat(value.replace('Z', '+00:00'))
                elif field_type == dict and value:
                    # Ensure JSON serializable
                    updates[field] = json.dumps(value)
                else:
                    # Basic type conversion
                    updates[field] = field_type(value)
            except (ValueError, TypeError):
                return jsonify(detail=f"Invalid value for field: {field}"), 400

    if not updates:
        return jsonify(detail="No valid fields to update"), 400

    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Check if invitation_token is being updated and is unique
                if "invitation_token" in updates:
                    cur.execute("""
                        SELECT 1 FROM evalify_schema.study_participants 
                        WHERE invitation_token = %s AND id != %s
                    """, (updates["invitation_token"], participant_id))
                    if cur.fetchone():
                        return jsonify(detail="Invitation token must be unique"), 409

                # Verify participant exists
                cur.execute("""
                    SELECT sp.*, u.email as user_email, s.title as study_title
                    FROM evalify_schema.study_participants sp
                    JOIN evalify_schema.users u ON sp.user_id = u.user_id
                    JOIN evalify_schema.studies s ON sp.study_id = s.id
                    WHERE sp.id = %s
                """, (participant_id,))
                
                participant = cur.fetchone()
                if not participant:
                    return jsonify(detail="Participant registration not found"), 404

                # Build and execute update query
                set_parts = []
                params = []
                for field, value in updates.items():
                    set_parts.append(f"{field} = %s")
                    params.append(value)

                # Add updated_at timestamp
                set_parts.append("updated_at = CURRENT_TIMESTAMP")
                
                # Add WHERE clause parameter
                params.append(participant_id)

                query = f"""
                    UPDATE evalify_schema.study_participants 
                    SET {', '.join(set_parts)}
                    WHERE id = %s
                    RETURNING *
                """
                
                cur.execute(query, params)
                updated = cur.fetchone()

                # Convert datetime objects to ISO strings for JSON response
                for key, value in updated.items():
                    if isinstance(value, datetime):
                        updated[key] = value.isoformat()

                return jsonify({
                    "message": "Registration updated successfully",
                    "participant": {
                        **updated,
                        "user_email": participant["user_email"],
                        "study_title": participant["study_title"]
                    }
                }), 200

    except psycopg2.Error as e:
        logging.exception("Database error modifying participant: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)
        
        
#================================================================    
# End of Participants Endpoints
#================================================================   
   
        

#================================================================    
# Start of Email Service Endpoints
#================================================================

@app.route("/api/email/send/", methods=["POST"])
def send_email():
    """
    Send email using configured mail service.
    Expects JSON:
    {
        "to_email": str,
        "subject": str,
        "body_html": str,  # optional
        "body_text": str,  # optional (required if no html)
        "template_name": str,  # optional
        "template_data": dict  # optional, used with template
    }
    """
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    to_email = (body.get("to_email") or "").strip()
    subject = (body.get("subject") or "").strip()
    body_html = body.get("body_html")
    body_text = body.get("body_text")
    template_name = body.get("template_name")
    template_data = body.get("template_data", {})

    if not to_email or not subject:
        return jsonify(detail="to_email and subject are required"), 400
    
    if not body_html and not body_text and not template_name:
        return jsonify(detail="Either body_html, body_text, or template_name is required"), 400

    try:
        msg = Message(
            subject=subject,
            recipients=[to_email],
            sender=app.config['MAIL_DEFAULT_SENDER']
        )

        if template_name:
            # Use service's template functionality
            result = send_welcome_email(mail, {
                'email': to_email,
                **template_data
            }, None)  # None for conn as welcome email handles its own connection
            
            if not result['success']:
                return jsonify(detail=f"Failed to send template email: {result['message']}"), 500
                
        else:
            # Direct email content
            if body_html:
                msg.html = body_html
            if body_text:
                msg.body = body_text

            mail.send(msg)

        return jsonify({
            "message": "Email sent successfully",
            "to": to_email,
            "subject": subject
        }), 200

    except Exception as e:
        logging.exception("Error sending email: %s", str(e))
        return jsonify(detail="Failed to send email"), 500

#================================================================    
# End of Email Service Endpoints
#================================================================

if __name__ == "__main__":
    # Wait for expected tables (migrations should create them via entrypoint)
    """ if not wait_for_required_tables():
        logging.error("Required DB tables not found. Ensure Django migrations ran. Exiting.")
        sys.exit(1) """

    # 0.0.0.0 so Docker can expose it
    app.run(host="0.0.0.0", port=8000)

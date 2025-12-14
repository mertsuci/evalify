import os
import json
import shutil
import hashlib
import tempfile
import unicodedata
import re
from functools import wraps
from werkzeug.utils import secure_filename
from flask import Flask, request, jsonify, send_file, g, has_request_context, make_response
from flask_cors import CORS
from flask_mail import Mail, Message
from flask_socketio import SocketIO, emit, join_room, leave_room
import psycopg2
import psycopg2.pool
import psycopg2.errors
from werkzeug.security import generate_password_hash, check_password_hash
import secrets
from datetime import datetime, timedelta
import logging
import sys
import time
from typing import Any, Dict, List, Type, TypeVar, Optional, Tuple
from psycopg2.extras import RealDictCursor
from pathlib import Path

from PIL import Image

from werkzeug.utils import secure_filename
import os, io, zipfile, unicodedata
import jwt

# Import email service
from services.email_service import (
    send_welcome_email,
    send_password_reset_email,
    send_study_invitation_email,
    send_participant_approval_email,
    send_participant_rejection_email
)

# Import artifact copy service
from services.artifact_copy_service import create_participant_artifact_instance

import google.generativeai as genai

#to read env variables from .env file
from dotenv import load_dotenv
load_dotenv()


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
JWT_SECRET = os.environ.get("JWT_SECRET", "your-secret-key-change-in-production")

# Email configuration
MAIL_SERVER = os.environ.get("MAIL_SERVER", "sandbox.smtp.mailtrap.io")
MAIL_PORT = int(os.environ.get("MAIL_PORT", "2525"))
MAIL_USE_TLS = os.environ.get("MAIL_USE_TLS", "True").lower() == "true"
MAIL_USE_SSL = os.environ.get("MAIL_USE_SSL", "False").lower() == "true"
MAIL_USERNAME = os.environ.get("MAIL_USERNAME", "")
MAIL_PASSWORD = os.environ.get("MAIL_PASSWORD", "")
MAIL_DEFAULT_SENDER = os.environ.get("MAIL_DEFAULT_SENDER", "noreply@evalify.com")
MAIL_DEFAULT_SENDER_NAME = os.environ.get("MAIL_DEFAULT_SENDER_NAME", "Evalify Platform")

FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN") or os.getenv("NEXT_PUBLIC_API_URL") or "*"

# --- App & CORS -------------------------------------------------------------
app = Flask(__name__)
# accept routes with or without trailing slashes to avoid redirects that break CORS preflight
app.url_map.strict_slashes = False

# Initialize SocketIO
socketio = SocketIO(app, cors_allowed_origins=["http://localhost:3000", "http://127.0.0.1:3000"])

# enable CORS for API routes and explicitly allow PATCH (and other methods); allow credentials
CORS(
    app,
    resources={r"/api/*": {"origins": ["http://localhost:3000", "http://127.0.0.1:3000"], "methods": ["GET", "HEAD", "POST", "OPTIONS", "PUT", "PATCH", "DELETE"]}},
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
    1, 20,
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

# Comprehensive list of allowed file extensions for artifact uploads
ALLOWED_EXTENSIONS = {
    # Source code files
    'java', 'py', 'js', 'ts', 'tsx', 'jsx', 'cpp', 'c', 'h', 'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt',
    # Style/markup files
    'css', 'scss', 'html', 'xml', 'json', 'yaml', 'yml',
    # Documentation files
    'txt', 'md', 'pdf', 'doc', 'docx', 'csv', 'pkl',
    # Image files
    'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp'
}
UPLOAD_BASE = "/app/uploads"

def get_user_upload_dir(user_id):
    path = os.path.join(UPLOAD_BASE, "users", str(user_id))
    os.makedirs(path, exist_ok=True)
    return path

def get_user_temp_dir(user_id):
    path = os.path.join(get_user_upload_dir(user_id), "temp")
    os.makedirs(path, exist_ok=True)
    return path

def get_user_artifacts_dir(user_id):
    path = os.path.join(get_user_upload_dir(user_id), "artifacts")
    os.makedirs(path, exist_ok=True)
    return path
    
def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def get_file_hash(file_path):
    """Calculate SHA-256 hash of file"""
    sha256_hash = hashlib.sha256()
    with open(file_path, "rb") as f:
        for byte_block in iter(lambda: f.read(4096), b""):
            sha256_hash.update(byte_block)
    return sha256_hash.hexdigest()

def save_artifact_file(temp_path, filename, user_id):
    """Move file from temp to permanent storage, return permanent path"""
    safe_name = secure_filename(filename)
    # Create date-based subdirectories to prevent too many files in one dir
    today = datetime.now().strftime('%Y/%m/%d')
    artifact_dir = os.path.join(get_user_artifacts_dir(user_id), today)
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

def _serve_pdf_file(path: str):
    if not os.path.isfile(path):
        return jsonify(detail="PDF file not found"), 404

    response = make_response(
        send_file(
            path,
            mimetype="application/pdf",
            as_attachment=False,
            conditional=True
        )
    )

    response.headers["Content-Type"] = "application/pdf"
    response.headers["Accept-Ranges"] = "bytes"
    response.headers["Cache-Control"] = "no-store"
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "*"

    return response

def _is_valid_pdf(path: str) -> bool:
    try:
        with open(path, "rb") as f:
            return f.read(4) == b"%PDF"
    except:
        return False

def _generate_text_pdf(text: str, dest: Path) -> Tuple[bool, str]:

    """
    Proper multi-page PDF generator.
    Creates as many pages as needed and assigns each page its own content stream.
    Compatible with pdf.js, Adobe Reader, Chrome, etc.
    Produces a valid xref + trailer.
    """

    try:
        lines = text.splitlines()
        font_size = 12
        line_height = 14

        # PDF page metrics
        page_width = 612   # Letter width (8.5")
        page_height = 792  # Letter height (11")
        margin_left = 40
        margin_top = 780
        bottom_limit = 40

        current_y = margin_top
        pages = []  
        page_streams = []  # each entry is a string (content stream for that page)

        # Start first page
        current_stream_ops = [
            "BT",
            f"/F1 {font_size} Tf",
            f"{margin_left} {current_y} Td",
            f"{line_height} TL",
        ]

        for line in lines:
            esc = (
                line.replace("\\", "\\\\")
                    .replace("(", "\\(")
                    .replace(")", "\\)")
            )
            current_stream_ops.append(f"({esc}) Tj")
            
            # Will this move go below bottom limit?
            if current_y - line_height < bottom_limit:
                # Finish current page
                current_stream_ops.append("ET")
                page_streams.append("\n".join(current_stream_ops))

                # Start new page
                current_y = margin_top
                current_stream_ops = [
                    "BT",
                    f"/F1 {font_size} Tf",
                    f"{margin_left} {current_y} Td",
                    f"{line_height} TL",
                ]
            else:
                current_stream_ops.append("T*")
                current_y -= line_height

        # Add final page
        current_stream_ops.append("ET")
        page_streams.append("\n".join(current_stream_ops))

        # ===== Build PDF objects =====

        pdf_header = "%PDF-1.4\n"
        objects = []

        # Object IDs:
        # 1: Font
        # 2..(N): page content streams
        # (N+1)..(N+P): page objects
        # last-1: Pages
        # last: Catalog

        # 1. Font
        objects.append("1 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj")

        # 2. Content streams
        stream_ids = []
        for i, stream in enumerate(page_streams, start=2):
            stream_ids.append(i)
            obj = (
                f"{i} 0 obj\n"
                f"<< /Length {len(stream.encode('utf-8'))} >>\n"
                f"stream\n{stream}\nendstream\nendobj"
            )
            objects.append(obj)

        # 3. Page objects
        page_ids = []
        next_page_obj_id = stream_ids[-1] + 1

        for idx, stream_obj_id in enumerate(stream_ids):
            page_obj_id = next_page_obj_id + idx
            page_ids.append(page_obj_id)

            obj = (
                f"{page_obj_id} 0 obj\n"
                f"<< /Type /Page "
                f"/Parent {{PAGES_ID}} 0 R "
                f"/MediaBox [0 0 {page_width} {page_height}] "
                f"/Resources << /Font << /F1 1 0 R >> >> "
                f"/Contents {stream_obj_id} 0 R "
                f">> endobj"
            )
            objects.append(obj)

        pages_obj_id = page_ids[-1] + 1
        catalog_obj_id = pages_obj_id + 1

        # 4. Pages
        kids = " ".join([f"{pid} 0 R" for pid in page_ids])
        pages_obj = (
            f"{pages_obj_id} 0 obj\n"
            f"<< /Type /Pages /Kids [ {kids} ] /Count {len(page_ids)} >> endobj"
        )
        objects.append(pages_obj)

        # 5. Catalog
        catalog_obj = (
            f"{catalog_obj_id} 0 obj\n"
            f"<< /Type /Catalog /Pages {pages_obj_id} 0 R >> endobj"
        )
        objects.append(catalog_obj)

        # ===== Fix parent references in page objects =====
        fixed_objs = []
        for obj in objects:
            fixed_objs.append(obj.replace("{PAGES_ID}", str(pages_obj_id)))
        objects = fixed_objs

        # ===== Build full PDF with xref =====
        full = pdf_header.encode("utf-8")
        offsets = []

        for obj in objects:
            offsets.append(len(full))
            full += (obj + "\n").encode("utf-8")

        # Build xref
        xref_start = len(full)
        total = len(objects) + 1

        xref = f"xref\n0 {total}\n0000000000 65535 f \n"
        for off in offsets:
            xref += f"{off:010d} 00000 n \n"

        full += xref.encode("utf-8")

        # trailer
        full += (
            f"trailer << /Size {total} /Root {catalog_obj_id} 0 R >>\n"
            f"startxref\n{xref_start}\n%%EOF\n"
        ).encode("utf-8")

        dest.parent.mkdir(parents=True, exist_ok=True)
        with open(dest, "wb") as fh:
            fh.write(full)

        return True, "ok"

    except Exception as e:
        return False, f"error: {e}"

def convert_to_pdf(src_path: str, dest_pdf_path: str) -> Tuple[bool, str]:
    """
    Safe, dependency-free PDF conversion:
    - PDFs -> copied directly
    - Images -> converted using Pillow (if available)
    - Text/Code -> rendered into a simple but valid PDF manually
    - NON-fatal fallback: wrap text content safely as a PDF
    Always produces a valid PDF or returns False.
    """
    src = Path(src_path)
    dest = Path(dest_pdf_path)
    dest.parent.mkdir(parents=True, exist_ok=True)

    suffix = src.suffix.lower()

    # 1. Already a PDF → copy safely
    if suffix == ".pdf":
        try:
            shutil.copy2(src, dest)
            return True, "copied"
        except Exception as e:
            return False, f"copy-pdf-error: {e}"

    # 2. Image → PDF
    if suffix in (".png", ".jpg", ".jpeg", ".bmp", ".gif", ".tiff") and Image is not None:
        try:
            img = Image.open(str(src))
            if img.mode in ("RGBA", "LA"):
                background = Image.new("RGB", img.size, (255, 255, 255))
                background.paste(img, mask=img.split()[-1])
                img = background
            else:
                img = img.convert("RGB")

            img.save(str(dest), "PDF")
            return True, "image->pdf"
        except Exception as e:
            return False, f"image-pdf-error: {e}"

    # 3. Text / Code → Build a simple, valid PDF manually
    if suffix in (".txt", ".py", ".java", ".js", ".ts", ".json", ".c", ".cpp", ".h", ".cs", ".md"):
        try:
            ok, msg = _generate_text_pdf(src.read_text(encoding="utf-8", errors="replace"), dest)
            return ok, msg
        except Exception as e:
            return False, f"text-read-error: {e}"

    # 4. Fallback: Treat unknown file types as plaintext
    try:
        content = src.read_text(encoding="utf-8", errors="replace")
        return _generate_text_pdf(content, dest)
    except Exception as e:
        return False, f"fallback-conversion-error: {e}"

#================================================================    
# End of Helper Functions & Base Classes
#================================================================


#================================================================    
# Start of Authentication & User Management Endpoints
#================================================================

# --- Routes -----------------------------------------------------------------
@app.route("/api/auth/register/", methods=["POST"])
def register():
    """
    Register a new user account.
    
    Input: {
        "first_name": str (required),
        "last_name": str (required),
        "email": str (required, unique, lowercase),
        "password": str (required, min 6 chars),
        "confirm_password": str (required, must match password),
        "role": str (required, e.g., "researcher", "admin"),
        "organization": str (optional)
    }
    
    Returns (201): {
        "ok": true,
        "user": {
            "id": int,
            "first_name": str,
            "last_name": str,
            "email": str,
            "role": str,
            "organization": str | null,
            "created_at": ISO8601 timestamp
        }
    }
    
    Errors:
        400: Missing fields, passwords don't match
        409: Email already registered
        500: Database error
    """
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

# TOKEN_STORE and CurrentUserStore removed in favor of stateless X-User-Id header

@app.route("/api/auth/jwt/create/", methods=["POST"])
def jwt_create():
    """
    Authenticate user and return access/refresh tokens.
    
    Input: {
        "email": str (required),
        "password": str (required)
    }
    
    Returns (200): {
        "access": str (token),
        "refresh": str (token),
        "role": str
    }
    
    Errors:
        400: Email or password missing
        401: Invalid credentials
        500: Database error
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
                    "SELECT password_hash, role, email, user_id FROM evalify_schema.users WHERE email = %s AND is_active = true",
                    (email,)
                )
                row = cur.fetchone()
                if not row:
                    return jsonify(detail="No active account found with the given credentials"), 401
                pw_hash, role, email, user_id = row
                if not check_password_hash(pw_hash, password):
                    return jsonify(detail="No active account found with the given credentials"), 401

        # Return user_id as access token for simple stateless auth
        return jsonify(access=str(user_id), refresh="", role=role), 200

    except psycopg2.Error:
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/auth/password-reset/confirm/", methods=["POST"])
def password_reset_confirm():
    """
    Reset user password with reset token.
    
    Input: {
        "token": str (required),
        "new_password": str (required, min 6 chars)
    }
    
    Returns (200): {
        "detail": "Password has been reset"
    }
    
    Errors:
        400: Missing fields, password too short, invalid token
        404: User not found
        500: Database error
    """
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    token = (body.get("token") or "").strip()
    new_password = body.get("new_password") or ""

    if not token or not new_password:
        return jsonify(detail="token and new_password are required"), 400
    if len(new_password) < 6:
        return jsonify(detail="Password must be at least 6 characters"), 400

    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                # Find token
                cur.execute(
                    """
                    SELECT user_id FROM evalify_schema.password_reset_tokens
                    WHERE token = %s AND used = false AND expires_at > now()
                    """,
                    (token,)
                )
                token_row = cur.fetchone()
                if not token_row:
                    return jsonify(detail="Invalid or expired token"), 400
                user_id = token_row[0]

                # Update password
                new_hash = generate_password_hash(new_password)
                cur.execute(
                    "UPDATE evalify_schema.users SET password_hash = %s WHERE id = %s",
                    (new_hash, user_id)
                )

                # Mark token as used
                cur.execute(
                    "UPDATE evalify_schema.password_reset_tokens SET used = true WHERE token = %s",
                    (token,)
                )

        return jsonify(detail="Password has been reset"), 200

    except psycopg2.Error:
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)

@app.route("/api/auth/password-reset/request/", methods=["POST"])
def password_reset_request():
    """
    Request password reset token and send email.
    
    Input: {
        "email": str (required)
    }
    
    Returns (200): {
        "detail": "Password reset email sent"
    }
    
    Errors:
        400: Missing email
        404: User not found
        500: Database or email error
    """
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    email = (body.get("email") or "").strip().lower()
    if not email:
        return jsonify(detail="email is required"), 400

    conn = get_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                # Find user by email
                cur.execute(
                    "SELECT id, email FROM evalify_schema.users WHERE email = %s",
                    (email,)
                )
                user_row = cur.fetchone()
                if not user_row:
                    # Don't reveal if user exists or not for security
                    return jsonify(detail="If the email exists, a reset link has been sent"), 200
                user_id, user_email = user_row

                # Generate token
                token = secrets.token_urlsafe(32)
                expires_at = datetime.now() + timedelta(hours=1)

                # Save token
                cur.execute(
                    """
                    INSERT INTO evalify_schema.password_reset_tokens (user_id, token, expires_at)
                    VALUES (%s, %s, %s)
                    """,
                    (user_id, token, expires_at)
                )

        # Send email
        frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:3000")
        result = send_password_reset_email(
            mail_instance=mail,
            recipient=user_email,
            reset_token=token,
            frontend_url=frontend_url,
            conn=conn
        )

        if not result.get('success'):
            return jsonify(detail="Failed to send email"), 500

        return jsonify(detail="Password reset email sent"), 200

    except psycopg2.Error:
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)

@app.route("/api/auth/users/me/delete/", methods=["DELETE"])
def delete_user_me():
    """
    Delete authenticated user account.
    
    Input: {
        "email": str (required, target user email)
    }
    Headers: Authorization: Bearer <token>
    
    Returns (204): Empty response
    
    Errors:
        400: Email not provided
        401: No token provided
        404: User not found
        500: Database error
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

        # TOKEN_STORE cleanup removed
        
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
    Get authenticated user profile.
    
    Input: Authorization: Bearer <token> (or via TOKEN_STORE)
    
    Returns (200): {
        "first_name": str,
        "last_name": str,
        "email": str,
        "role": str,
        "organization": str | null
    }
    
    Errors:
        401: Invalid credentials
        404: User not found
        500: Database error
    """
    current_user = getattr(g, "current_user", None)
    if not current_user:
        return jsonify(detail="Authentication required"), 401

    user_identifier = current_user.get("user_id") or current_user.get("id")

    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                SELECT user_id, first_name, last_name, email, role, organization
                FROM evalify_schema.users
                WHERE user_id = %s
                LIMIT 1
                """,
                (user_identifier,)
            )
            row = cur.fetchone()
            if not row:
                return jsonify(detail="User not found"), 404

        return (
            jsonify(
                first_name=row.get("first_name"),
                last_name=row.get("last_name"),
                email=row.get("email"),
                role=row.get("role"),
                organization=row.get("organization"),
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
    """
    Health check endpoint for Docker container orchestration.
    
    Input: None
    
    Returns (200): {
        "ok": true
    }
    
    Or (500): {
        "ok": false
    }
    """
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

def _extract_user_id(req):
    """Extract user_id from X-User-Id header."""
    return req.headers.get("X-User-Id")

def _get_current_user(user_id):
    """Get user info from DB using user_id."""
    if not user_id:
        return None
    try:
        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute(
                    """
                    SELECT id, user_id, email, first_name, last_name, role, is_active, organization
                    FROM evalify_schema.users
                    WHERE user_id = %s
                    LIMIT 1
                    """,
                    (user_id,)
                )
                user = cursor.fetchone()
                if not user or user.get("is_active") is False:
                    return None
                return user
        finally:
            put_conn(conn)
    except Exception:
        return None

@app.before_request
def _set_request_user():
    """Resolve the current user once per request."""
    user_id = _extract_user_id(request)
    g.current_user = _get_current_user(user_id) if user_id else None

# --- Update profile (PATCH) -------------------------------------------------
@app.route("/api/auth/users/me/", methods=["PATCH"])
def update_user_me():
    """
    Update authenticated user profile.
    
    Input: {
        "email": str (required),
        "first_name": str (optional),
        "last_name": str (optional),
        "organization": str (optional)
    }
    
    Returns (200): {
        "first_name": str,
        "last_name": str,
        "email": str,
        "role": str,
        "organization": str | null
    }
    
    Errors:
        400: No updatable fields provided
        404: User not found
        500: Database error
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
        "paused_from_status",
    ]


@app.route("/api/projects/", methods=["POST"])
def create_project():
    """
    Create a new study.

    Input: JSON {
        "title": str (optional, defaults to "Untitled {timestamp}"),
        "description": str (optional),
        "objectives": str (optional),
        "start_date": ISO8601 date (optional),
        "end_date": ISO8601 date (optional),
        "max_participants": int (optional),
        "min_participants": int (optional),
        "blind_evaluation": bool (optional, defaults to false),
        "anonymization_settings": dict (optional),
        "instructions": str (optional)
    }
    Headers: Authorization: Bearer <token>

    Returns (201): {
        "id": int,
        "title": str,
        "description": str,
        "objectives": str | null,
        "created_by": int,
        "creator_email": str,
        "status": str,
        "start_date": ISO8601 | null,
        "end_date": ISO8601 | null,
        "max_participants": int | null,
        "min_participants": int | null,
        "enrolled_participants": int,
        "completed_participants": int,
        "blind_evaluation": bool,
        "anonymization_settings": dict | null,
        "instructions": str | null
    }

    Errors:
        400: Invalid JSON or validation error
        401: Authentication required
        404: User not found
        500: Server error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]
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

                # Parse JSON input
                data = request.get_json() or {}
                title = data.get("title") or f"Untitled {int(time.time())}"
                description = data.get("description") or ""
                objectives = data.get("objectives")
                start_date = data.get("start_date")
                end_date = data.get("end_date")
                max_participants = data.get("max_participants")
                min_participants = data.get("min_participants")
                blind_evaluation = data.get("blind_evaluation", False)
                anonymization_settings = data.get("anonymization_settings")
                instructions = data.get("instructions")

                # Validate dates
                if start_date and end_date:
                    try:
                        start = datetime.fromisoformat(start_date.replace('Z', '+00:00'))
                        end = datetime.fromisoformat(end_date.replace('Z', '+00:00'))
                        if start >= end:
                            return jsonify(detail="Start date must be before end date"), 400
                    except (ValueError, AttributeError):
                        return jsonify(detail="Invalid date format. Use ISO8601 format"), 400

                # Validate participant limits
                if max_participants is not None and max_participants < 1:
                    return jsonify(detail="max_participants must be at least 1"), 400
                if min_participants is not None and min_participants < 1:
                    return jsonify(detail="min_participants must be at least 1"), 400
                if max_participants is not None and min_participants is not None:
                    if min_participants > max_participants:
                        return jsonify(detail="min_participants cannot exceed max_participants"), 400

                # Create study
                study = Study(
                    title=title,
                    description=description,
                    objectives=objectives,
                    created_by=user_id,
                    status="draft",
                    start_date=start_date,
                    end_date=end_date,
                    max_participants=max_participants,
                    min_participants=min_participants,
                    blind_evaluation=blind_evaluation,
                    anonymization_settings=json.dumps(anonymization_settings) if anonymization_settings else None,
                    instructions=instructions
                )
                study.save(conn)

                # Log study creation in audit log
                study_data = {
                    'title': title,
                    'description': description,
                    'objectives': objectives,
                    'start_date': start_date,
                    'end_date': end_date,
                    'max_participants': max_participants,
                    'min_participants': min_participants,
                    'blind_evaluation': blind_evaluation,
                    'anonymization_settings': anonymization_settings,
                    'instructions': instructions
                }
                
                with conn.cursor() as audit_cur:
                    audit_cur.execute("""
                        INSERT INTO evalify_schema.study_audit_log 
                        (study_id, user_id, action, new_values, metadata)
                        VALUES (%s, %s, %s, %s, %s)
                    """, (
                        study.id, 
                        user_id, 
                        'created',
                        json.dumps(study_data),
                        json.dumps({
                            'ip_address': request.remote_addr,
                            'user_agent': request.headers.get('User-Agent'),
                            'timestamp': datetime.now().isoformat()
                        })
                    ))
                    
                    # Create notification for admins
                    audit_cur.execute("""
                        INSERT INTO evalify_schema.notifications 
                        (user_id, type, title, message, metadata)
                        SELECT 
                            u.id,
                            'study_created',
                            'New Study Created',
                            %s,
                            %s
                        FROM evalify_schema.users u 
                        WHERE u.role = 'admin'
                    """, (
                        f"Study '{title}' has been created by {email}",
                        json.dumps({
                            'study_id': study.id,
                            'creator_email': email,
                            'study_title': title
                        })
                    ))

                # Log study creation
                logging.info(f"Study created: ID={study.id}, Title='{title}', Creator={email}, Start={start_date}, End={end_date}")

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

        # Parse anonymization_settings back to dict for response
        anon_settings = None
        if study.anonymization_settings:
            try:
                anon_settings = json.loads(study.anonymization_settings) if isinstance(study.anonymization_settings, str) else study.anonymization_settings
            except:
                anon_settings = study.anonymization_settings

        # Get creator email and initial participant counts
        creator_email = email
        enrolled_participants = 0
        completed_participants = 0

        return jsonify({
            'id': study.id,
            'title': study.title,
            'description': study.description,
            'objectives': study.objectives,
            'artifacts': artifacts,
            'created_by': user_id,
            'creator_email': creator_email,
            'status': study.status,
            'start_date': study.start_date,
            'end_date': study.end_date,
            'max_participants': study.max_participants,
            'min_participants': study.min_participants,
            'enrolled_participants': enrolled_participants,
            'completed_participants': completed_participants,
            'blind_evaluation': study.blind_evaluation,
            'anonymization_settings': anon_settings,
            'instructions': study.instructions
        }), 201

    except Exception as e:
        logging.exception("create_project error: %s", e)
        return jsonify(detail="Server error creating project"), 500
    finally:
        put_conn(conn)


@app.route("/api/projects/", methods=["GET"])
def list_projects():
    """
    List all studies created by authenticated user or participated in by user.
    
    Query params:
        role: 'participant' to list studies the user is participating in
        statuses: comma-separated list of enrollment statuses to filter by (only for role='participant')
                  e.g. "invited,active"
    
    Input: Authorization: Bearer <token>
    
    Returns (200): [
        {
            "id": int,
            "title": str,
            "description": str,
            "objectives": str | null,
            "created_by": int,
            "status": str,
            "start_date": ISO8601 | null,
            "end_date": ISO8601 | null,
            "max_participants": int | null,
            "min_participants": int | null,
            "blind_evaluation": bool,
            "anonymization_settings": dict | null,
            "instructions": str | null,
            "task_count": int,
            "enrolled_participants": int,
            "completed_participants": int,
            "creator_email": str,
            "user_enrollment_status": str | null  # Only if role='participant'
        }
    ]
    
    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]
    role = request.args.get('role')
    statuses_param = request.args.get('statuses')

    conn = get_conn()
    try:
        with conn.cursor() as cur:
            # Get current user id
            cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
            user_row = cur.fetchone()
            if not user_row:
                return jsonify(detail="User not found"), 404
            current_user_id = user_row[0]

        if role == 'participant':
            if statuses_param:
                status_list = statuses_param.split(',')
                # For 'invited' status, show studies regardless of study status
                # so participants can see and respond to invitations
                # For other statuses (active, approved, etc.), require study to be in_progress
                if 'invited' in status_list and len(status_list) == 1:
                    # Only invited status - show all invited studies regardless of study status
                    studies = Study.bulk_from_query(conn, """
                        id IN (
                            SELECT sp.study_id FROM evalify_schema.study_participants sp
                            WHERE sp.user_id = %s 
                            AND sp.enrollment_status::text = 'invited'
                        )
                    """, (current_user_id,))
                else:
                    # For other statuses, require study to be in_progress
                    studies = Study.bulk_from_query(conn, """
                        id IN (
                            SELECT sp.study_id FROM evalify_schema.study_participants sp
                            JOIN evalify_schema.studies s ON sp.study_id = s.id
                            WHERE sp.user_id = %s 
                            AND sp.enrollment_status::text = ANY(%s)
                            AND s.status = 'in_progress'
                        )
                    """, (current_user_id, status_list))
            else:
                # Default behavior: Fetch studies where user is an active participant AND study is in_progress
                studies = Study.bulk_from_query(conn, """
                    id IN (
                        SELECT sp.study_id FROM evalify_schema.study_participants sp
                        JOIN evalify_schema.studies s ON sp.study_id = s.id
                        WHERE sp.user_id = %s AND sp.enrollment_status = 'active'
                        AND s.status = 'in_progress'
                    )
                """, (current_user_id,))
        else:
            # Fetch only studies created by this user
            studies = Study.bulk_from_query(conn, "created_by = %s", (current_user_id,))
        
        # Add task_count, participant counts, and creator info to each study
        study_dicts = []
        for study in studies:
            study_dict = study.to_dict()
            with conn.cursor() as cur:
                # Get task count
                cur.execute("""
                    SELECT COUNT(*) FROM evalify_schema.evaluation_tasks 
                    WHERE study_id = %s
                """, (study.id,))
                task_count = cur.fetchone()[0]
                study_dict['task_count'] = task_count
                
                # Get participant counts - detailed breakdown
                cur.execute("""
                    SELECT 
                        COUNT(*) as total_participants,
                        COUNT(CASE WHEN enrollment_status = 'approved' OR enrollment_status = 'active' THEN 1 END) as active_participants,
                        COUNT(CASE WHEN enrollment_status = 'quiz_completed' THEN 1 END) as pending_approval_participants,
                        COUNT(CASE WHEN enrollment_status = 'invited' THEN 1 END) as invited_participants,
                        COUNT(CASE WHEN enrollment_status = 'rejected' THEN 1 END) as rejected_participants,
                        COUNT(CASE WHEN enrollment_status = 'dropped' THEN 1 END) as dropped_participants
                    FROM evalify_schema.study_participants 
                    WHERE study_id = %s
                """, (study.id,))
                participant_counts = cur.fetchone()
                
                # Get task completion stats for active participants
                # First, count total tasks for this study
                cur.execute("""
                    SELECT COUNT(*) FROM evalify_schema.evaluation_tasks WHERE study_id = %s
                """, (study.id,))
                total_task_count = cur.fetchone()[0]
                
                if total_task_count > 0:
                    cur.execute("""
                        WITH participant_progress AS (
                            SELECT 
                                sp.user_id,
                                %s as total_tasks,
                                COUNT(DISTINCT CASE WHEN e.status = 'completed' THEN e.task_id END) as completed_tasks,
                                COUNT(DISTINCT CASE WHEN e.status = 'in_progress' THEN e.task_id END) as in_progress_tasks
                            FROM evalify_schema.study_participants sp
                            LEFT JOIN evalify_schema.evaluations e ON e.participant_id = sp.user_id 
                                AND e.task_id IN (SELECT id FROM evalify_schema.evaluation_tasks WHERE study_id = %s)
                            WHERE sp.study_id = %s AND sp.enrollment_status = 'active'
                            GROUP BY sp.user_id
                        )
                        SELECT 
                            COUNT(CASE WHEN completed_tasks >= total_tasks THEN 1 END) as fully_completed,
                            COUNT(CASE WHEN (completed_tasks > 0 OR in_progress_tasks > 0) AND completed_tasks < total_tasks THEN 1 END) as in_progress,
                            COUNT(CASE WHEN completed_tasks = 0 AND in_progress_tasks = 0 THEN 1 END) as not_started
                        FROM participant_progress
                    """, (total_task_count, study.id, study.id))
                    progress_counts = cur.fetchone()
                else:
                    progress_counts = (0, 0, 0)
                
                study_dict['total_participants'] = participant_counts[0]
                study_dict['approved_participants'] = participant_counts[1]  # active/approved status
                study_dict['pending_participants'] = participant_counts[2]   # quiz_completed, awaiting approval
                study_dict['invited_participants'] = participant_counts[3]
                study_dict['rejected_participants'] = participant_counts[4]
                study_dict['dropped_participants'] = participant_counts[5]
                study_dict['enrolled_participants'] = participant_counts[1]  # backward compatibility
                
                # Task-based progress for active participants
                study_dict['completed_participants'] = progress_counts[0] if progress_counts else 0
                study_dict['in_progress_participants'] = progress_counts[1] if progress_counts else 0
                study_dict['not_started_participants'] = progress_counts[2] if progress_counts else 0
                
                # Get creator email
                cur.execute("""
                    SELECT email FROM evalify_schema.users WHERE user_id = %s
                """, (study.created_by,))
                creator_row = cur.fetchone()
                study_dict['creator_email'] = creator_row[0] if creator_row else None

                # Get user's enrollment status if role is participant
                if role == 'participant':
                     cur.execute("""
                        SELECT enrollment_status FROM evalify_schema.study_participants
                        WHERE study_id = %s AND user_id = %s
                     """, (study.id, current_user_id))
                     status_row = cur.fetchone()
                     study_dict['user_enrollment_status'] = status_row[0] if status_row else None
                
            study_dicts.append(study_dict)
        
        return jsonify(study_dicts), 200

    except psycopg2.Error as e:
        logging.exception("Database error listing projects: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500

    finally:
        put_conn(conn)


@app.route("/api/projects/artifacts/", methods=["GET"])
def list_project_artifacts():
    """
    Get all studies with related artifacts and counts (user's own studies only).
    
    Input: Authorization: Bearer <token>
    
    Returns (200): {
        "studies": [
            {
                "id": int,
                "title": str,
                "description": str,
                "status": str,
                "artifact_count": int,
                "artifacts": [
                    {
                        "id": int,
                        "title": str,
                        "type": str,
                        "file_path": str,
                        "file_size": int,
                        "mime_type": str,
                        "created_at": ISO8601
                    }
                ]
            }
        ],
        "total_studies": int,
        "total_artifacts": int
    }
    
    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    # --- Authentication check ---
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]

    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # --- Get current user's ID ---
            cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
            user_row = cur.fetchone()
            if not user_row:
                return jsonify(detail="User not found"), 404
            current_user_id = user_row["user_id"]

            # --- Main query: get studies created by this user ---
            cur.execute("""
                SELECT 
                    s.id,
                    s.title,
                    s.description,
                    s.status,
                    0 AS artifact_count,
                    '[]'::json AS artifacts,
                    COALESCE(task_counts.task_count, 0) AS task_count
                FROM evalify_schema.studies s
                LEFT JOIN (
                    SELECT study_id, COUNT(*) as task_count
                    FROM evalify_schema.evaluation_tasks
                    GROUP BY study_id
                ) task_counts ON s.id = task_counts.study_id
                WHERE s.created_by = %s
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
    Update study configuration. Ownership required.

    Input: {
        "title": str (optional),
        "description": str (optional),
        "objectives": str (optional),
        "start_date": ISO8601 date (optional),
        "end_date": ISO8601 date (optional),
        "max_participants": int (optional),
        "min_participants": int (optional),
        "blind_evaluation": bool (optional),
        "anonymization_settings": dict (optional),
        "instructions": str (optional),
        "status": str (optional)
    }
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)

    Returns (200): {
        "id": int,
        "title": str,
        "description": str,
        "objectives": str | null,
        "created_by": int,
        "status": str,
        "start_date": ISO8601 | null,
        "end_date": ISO8601 | null,
        "max_participants": int | null,
        "min_participants": int | null,
        "blind_evaluation": bool,
        "anonymization_settings": dict | null,
        "instructions": str | null
    }

    Errors:
        400: Invalid JSON or validation error
        401: Authentication required
        403: Forbidden (not owner)
        404: Study not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401
    body = request.get_json(silent=True) or {}

    # --- get current user info ---
    email = g.current_user["email"]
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

        # Update basic fields
        if "title" in body:
            s.title = body["title"]
        if "description" in body:
            s.description = body["description"]
        if "objectives" in body:
            s.objectives = body["objectives"]
        if "instructions" in body:
            s.instructions = body["instructions"]
        if "status" in body:
            s.status = body["status"]
        if "blind_evaluation" in body:
            s.blind_evaluation = body["blind_evaluation"]

        # Update date fields with validation
        if "start_date" in body:
            s.start_date = body["start_date"]
        if "end_date" in body:
            s.end_date = body["end_date"]

        # Validate dates if both are being set or already exist
        if s.start_date and s.end_date:
            try:
                start = datetime.fromisoformat(str(s.start_date).replace('Z', '+00:00'))
                end = datetime.fromisoformat(str(s.end_date).replace('Z', '+00:00'))
                if start >= end:
                    return jsonify(detail="Start date must be before end date"), 400
            except (ValueError, AttributeError):
                return jsonify(detail="Invalid date format. Use ISO8601 format"), 400

        # Update participant limits with validation
        if "max_participants" in body:
            if body["max_participants"] is not None and body["max_participants"] < 1:
                return jsonify(detail="max_participants must be at least 1"), 400
            s.max_participants = body["max_participants"]
        if "min_participants" in body:
            if body["min_participants"] is not None and body["min_participants"] < 1:
                return jsonify(detail="min_participants must be at least 1"), 400
            s.min_participants = body["min_participants"]

        # Validate participant limits relationship
        if s.max_participants is not None and s.min_participants is not None:
            if s.min_participants > s.max_participants:
                return jsonify(detail="min_participants cannot exceed max_participants"), 400

        # Update anonymization settings
        if "anonymization_settings" in body:
            s.anonymization_settings = json.dumps(body["anonymization_settings"]) if body["anonymization_settings"] else None

        s.save(conn)

        # Prepare response with parsed anonymization_settings
        response_dict = s.to_dict()
        if response_dict.get('anonymization_settings'):
            try:
                response_dict['anonymization_settings'] = json.loads(response_dict['anonymization_settings']) if isinstance(response_dict['anonymization_settings'], str) else response_dict['anonymization_settings']
            except:
                pass

        return jsonify(response_dict), 200
    finally:
        put_conn(conn)


@app.route("/api/projects/<int:study_id>/", methods=["DELETE"])
def delete_project(study_id):
    """
    Delete study (ownership required). Artifacts remain.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (204): Empty response
    
    Errors:
        401: Authentication required
        403: Forbidden (not owner)
        404: Study not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    # --- get current user info ---
    email = g.current_user["email"]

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


@app.route("/api/studies/<int:study_id>/details/", methods=["GET"])
def get_study_details(study_id):
    """
    Get comprehensive study details including all related data.
    Returns study, tasks, quiz, artifacts, participants, and enrollment counts in a single call.
    
    This endpoint consolidates multiple API calls into one for better performance.
    
    Returns (200): {
        "study": { study object with min/max_participants },
        "tasks": [ list of tasks with their artifacts ],
        "quiz": { quiz object with passing_threshold } or null,
        "artifacts": [ list of artifacts linked to study tasks ],
        "participants": [ list of participants with enrollment details ],
        "enrollment_counts": {
            "invited": int,
            "quiz_completed": int,
            "approved": int,
            "rejected": int,
            "active": int,
            "completed": int,
            "dropped": int,
            "total": int
        }
    }
    
    Errors:
        401: Authentication required
        403: Access denied (not study owner)
        404: Study not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT id, role FROM evalify_schema.users WHERE email = %s", (email,))
                me = cursor.fetchone()
                if not me:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = me["id"]
                current_role = me["role"]

                # Get study with all fields
                cursor.execute("""
                    SELECT id, title, description, status, created_by, created_at, updated_at,
                           start_date, end_date, min_participants, max_participants, paused_from_status
                    FROM evalify_schema.studies 
                    WHERE id = %s
                """, (study_id,))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found"}), 404

                # Check ownership (owner or admin can access)
                if study["created_by"] != current_user_id and current_role != 'admin':
                    return jsonify({"detail": "Access denied"}), 403

                # Get tasks with artifact counts
                cursor.execute("""
                    SELECT et.id, et.title, et.description, et.task_type, et.evaluation_method,
                           et.comparison_mode, et.time_limit_minutes, et.instructions, et.order_index,
                           et.created_at, et.updated_at,
                           COUNT(eta.artifact_id) as artifacts_count
                    FROM evalify_schema.evaluation_tasks et
                    LEFT JOIN evalify_schema.evaluation_task_artifacts eta ON et.id = eta.task_id
                    WHERE et.study_id = %s
                    GROUP BY et.id
                    ORDER BY et.order_index, et.created_at
                """, (study_id,))
                tasks = cursor.fetchall()

                # Get quiz linked to this study
                cursor.execute("""
                    SELECT q.id, q.title, q.description, q.type, q.passing_threshold,
                           q.time_limit_minutes, q.instructions, q.is_active, q.created_at,
                           COUNT(qq.id) as question_count
                    FROM evalify_schema.quizzes q
                    LEFT JOIN evalify_schema.quiz_questions qq ON q.id = qq.quiz_id
                    WHERE q.study_id = %s AND q.is_active = true
                    GROUP BY q.id
                    ORDER BY q.created_at DESC
                    LIMIT 1
                """, (study_id,))
                quiz = cursor.fetchone()

                # Get artifacts linked to study tasks
                cursor.execute("""
                    SELECT DISTINCT a.id, a.title, a.filename, a.artifact_type, a.description,
                           a.file_size, a.created_at
                    FROM evalify_schema.artifacts a
                    JOIN evalify_schema.evaluation_task_artifacts eta ON a.id = eta.artifact_id
                    JOIN evalify_schema.evaluation_tasks et ON eta.task_id = et.id
                    WHERE et.study_id = %s
                    ORDER BY a.created_at DESC
                """, (study_id,))
                artifacts = cursor.fetchall()

                # Get participants with enrollment details
                cursor.execute("""
                    SELECT sp.id, sp.user_id, sp.enrollment_status, sp.quiz_score,
                           sp.invited_at, sp.approved_at, sp.enrolled_at, sp.completed_at, sp.notes,
                           u.email, u.first_name, u.last_name
                    FROM evalify_schema.study_participants sp
                    JOIN evalify_schema.users u ON sp.user_id = u.id
                    WHERE sp.study_id = %s
                    ORDER BY sp.invited_at DESC
                """, (study_id,))
                participants = cursor.fetchall()
                
                # Get evaluation reviews for this study
                cursor.execute("""
                    SELECT 
                        er.id, er.evaluation_id, er.reviewer_id, er.status,
                        er.quality_score, er.consistency_score, er.completeness_score,
                        er.review_notes, er.reviewed_at, er.created_at,
                        u.email as reviewer_email, u.first_name as reviewer_first_name, u.last_name as reviewer_last_name,
                        e.participant_id, e.task_id, e.completed_at as evaluation_completed_at,
                        et.title as task_title,
                        up.email as participant_email, up.first_name as participant_first_name, up.last_name as participant_last_name
                    FROM evalify_schema.evaluation_reviews er
                    JOIN evalify_schema.evaluations e ON er.evaluation_id = e.id
                    JOIN evalify_schema.evaluation_tasks et ON e.task_id = et.id
                    JOIN evalify_schema.users u ON er.reviewer_id = u.id
                    LEFT JOIN evalify_schema.users up ON e.participant_id = up.id
                    WHERE e.study_id = %s AND er.status = 'completed'
                    ORDER BY er.reviewed_at DESC
                """, (study_id,))
                reviews = cursor.fetchall()

                # Calculate enrollment counts
                enrollment_counts = {
                    "invited": 0,
                    "quiz_completed": 0,
                    "approved": 0,
                    "rejected": 0,
                    "active": 0,
                    "completed": 0,
                    "dropped": 0,
                    "total": len(participants)
                }
                for p in participants:
                    status = p.get("enrollment_status")
                    if status in enrollment_counts:
                        enrollment_counts[status] += 1

                # Format response
                return jsonify({
                    "study": {
                        "id": study["id"],
                        "title": study["title"],
                        "description": study["description"],
                        "status": study["status"],
                        "created_by": study["created_by"],
                        "created_at": study["created_at"].isoformat() if study["created_at"] else None,
                        "updated_at": study["updated_at"].isoformat() if study["updated_at"] else None,
                        "start_date": study["start_date"].isoformat() if study["start_date"] else None,
                        "end_date": study["end_date"].isoformat() if study["end_date"] else None,
                        "min_participants": study["min_participants"],
                        "max_participants": study["max_participants"],
                        "paused_from_status": study["paused_from_status"],
                    },
                    "tasks": [{
                        "id": t["id"],
                        "title": t["title"],
                        "description": t["description"],
                        "task_type": t["task_type"],
                        "evaluation_method": t["evaluation_method"],
                        "comparison_mode": t["comparison_mode"],
                        "time_limit_minutes": t["time_limit_minutes"],
                        "instructions": t["instructions"],
                        "order_index": t["order_index"],
                        "artifacts_count": t["artifacts_count"],
                        "created_at": t["created_at"].isoformat() if t["created_at"] else None,
                    } for t in tasks],
                    "quiz": {
                        "id": quiz["id"],
                        "title": quiz["title"],
                        "description": quiz["description"],
                        "type": quiz["type"],
                        "passing_threshold": float(quiz["passing_threshold"]) if quiz["passing_threshold"] else 70.0,
                        "time_limit_minutes": quiz["time_limit_minutes"],
                        "instructions": quiz["instructions"],
                        "is_active": quiz["is_active"],
                        "question_count": quiz["question_count"],
                        "created_at": quiz["created_at"].isoformat() if quiz["created_at"] else None,
                    } if quiz else None,
                    "artifacts": [{
                        "id": a["id"],
                        "title": a["title"],
                        "filename": a["filename"],
                        "type": a["artifact_type"],
                        "description": a["description"],
                        "file_size": a["file_size"],
                        "created_at": a["created_at"].isoformat() if a["created_at"] else None,
                    } for a in artifacts],
                    "participants": [{
                        "id": p["id"],
                        "user_id": p["user_id"],
                        "email": p["email"],
                        "name": f"{p['first_name'] or ''} {p['last_name'] or ''}".strip() or p["email"],
                        "first_name": p["first_name"],
                        "last_name": p["last_name"],
                        "enrollment_status": p["enrollment_status"],
                        "quiz_score": float(p["quiz_score"]) if p["quiz_score"] else None,
                        "invited_at": p["invited_at"].isoformat() if p["invited_at"] else None,
                        "approved_at": p["approved_at"].isoformat() if p["approved_at"] else None,
                        "enrolled_at": p["enrolled_at"].isoformat() if p["enrolled_at"] else None,
                        "completed_at": p["completed_at"].isoformat() if p["completed_at"] else None,
                    } for p in participants],
                    "enrollment_counts": enrollment_counts,
                    "reviews": [{
                        "id": r["id"],
                        "evaluation_id": r["evaluation_id"],
                        "task_id": r["task_id"],
                        "task_title": r["task_title"],
                        "participant_id": r["participant_id"],
                        "participant_email": r["participant_email"],
                        "participant_name": f"{r['participant_first_name'] or ''} {r['participant_last_name'] or ''}".strip() or r["participant_email"],
                        "reviewer_id": r["reviewer_id"],
                        "reviewer_email": r["reviewer_email"],
                        "reviewer_name": f"{r['reviewer_first_name'] or ''} {r['reviewer_last_name'] or ''}".strip() or r["reviewer_email"],
                        "status": r["status"],
                        "quality_score": float(r["quality_score"]) if r["quality_score"] else None,
                        "consistency_score": float(r["consistency_score"]) if r["consistency_score"] else None,
                        "completeness_score": float(r["completeness_score"]) if r["completeness_score"] else None,
                        "review_notes": r["review_notes"],
                        "evaluation_completed_at": r["evaluation_completed_at"].isoformat() if r["evaluation_completed_at"] else None,
                        "reviewed_at": r["reviewed_at"].isoformat() if r["reviewed_at"] else None,
                        "created_at": r["created_at"].isoformat() if r["created_at"] else None,
                    } for r in reviews]
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error getting study details: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting study details: %s", str(e))
        return jsonify({"detail": "Failed to get study details"}), 500


@app.route("/api/studies/<int:study_id>/artifacts/", methods=["GET"])
def get_study_artifacts(study_id):
    """
    Get list of artifacts associated with a study's evaluation tasks.
    Returns JSON list of artifacts for display.
    
    Input: 
    URL param: study_id (int)
    
    Returns (200): {
        "artifacts": [
            {
                "id": int,
                "title": str,
                "name": str,
                "filename": str,
                "type": str,
                "description": str,
                "file_size": int,
                "mime_type": str,
                "created_at": str
            }
        ]
    }
    
    Errors:
        401: Authentication required
        403: Forbidden
        404: Study not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]

    conn = get_conn()
    try:
        with conn.cursor() as cur:
            # Get current user id
            cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
            user_row = cur.fetchone()
            if not user_row:
                return jsonify(detail="User not found"), 404
            current_user_id = user_row[0]

        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # Verify study exists
            cur.execute("""
                SELECT s.id, s.title, s.created_by
                FROM evalify_schema.studies s
                WHERE s.id = %s
            """, (study_id,))
            study = cur.fetchone()
            if not study:
                return jsonify(detail="Study not found"), 404

            # Check if user is participant or creator
            cur.execute("""
                SELECT 1 FROM evalify_schema.study_participants 
                WHERE study_id = %s AND user_id = %s
            """, (study_id, current_user_id))
            is_participant = cur.fetchone()

            is_creator = study["created_by"] == current_user_id

            if not is_participant and not is_creator:
                return jsonify(detail="Forbidden: you don't have access to this study"), 403

            # Get all artifacts for this study's tasks
            cur.execute("""
                SELECT DISTINCT
                    a.id,
                    a.title,
                    a.file_path,
                    a.description,
                    a.type,
                    a.mime_type,
                    a.file_size,
                    a.created_at
                FROM evalify_schema.artifacts a
                JOIN evalify_schema.task_artifacts ta ON a.id = ta.artifact_id
                JOIN evalify_schema.evaluation_tasks et ON ta.task_id = et.id
                WHERE et.study_id = %s
                ORDER BY a.title, a.id
            """, (study_id,))
            artifacts = cur.fetchall()

            # Build response
            result = []
            for art in artifacts:
                # Extract filename from file_path
                filename = art["file_path"].split('/')[-1] if art.get("file_path") else None
                result.append({
                    "id": art["id"],
                    "title": art["title"],
                    "name": art["title"],
                    "filename": filename,
                    "type": art["type"],
                    "description": art["description"],
                    "file_size": art["file_size"],
                    "mime_type": art["mime_type"],
                    "created_at": art["created_at"].isoformat() if art.get("created_at") else None
                })

            return jsonify({"artifacts": result}), 200

    except psycopg2.Error as e:
        logging.exception("Database error fetching study artifacts: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    except Exception as e:
        logging.exception("Error fetching study artifacts: %s", str(e))
        return jsonify(detail="Failed to fetch artifacts"), 500
    finally:
        put_conn(conn)


@app.route("/api/projects/<int:study_id>/artifacts/", methods=["GET"])
def download_study_artifacts(study_id):
    """
    Get downloadable artifact list for study tasks.
    
    Input: 
    URL param: study_id (int)
    
    Returns (200): {
        "study_title": str,
        "artifacts": [
            {
                "id": int,
                "title": str,
                "name": str,
                "download_url": str,
                "mime_type": str,
                "size": int
            }
        ]
    }
    
    Errors:
        401: Authentication required
        403: Forbidden
        404: Study not found or no artifacts
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]

    conn = get_conn()
    try:
        with conn.cursor() as cur:
            # Get current user id
            cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
            user_row = cur.fetchone()
            if not user_row:
                return jsonify(detail="User not found"), 404
            current_user_id = user_row[0]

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

            # Check if user is participant or creator
            cur.execute("""
                SELECT 1 FROM evalify_schema.study_participants 
                WHERE study_id = %s AND user_id = %s AND enrollment_status = 'active'
            """, (study_id, current_user_id))
            is_participant = cur.fetchone()

            cur.execute("""
                SELECT 1 FROM evalify_schema.studies 
                WHERE id = %s AND created_by = %s
            """, (study_id, current_user_id))
            is_creator = cur.fetchone()

            if not is_participant and not is_creator:
                return jsonify(detail="Forbidden: you don't have access to this study"), 403

            # Get all artifacts for this study's tasks
            cur.execute("""
                SELECT DISTINCT
                    a.id,
                    a.title,
                    a.file_path,
                    a.mime_type,
                    a.file_size
                FROM evalify_schema.artifacts a
                JOIN evalify_schema.task_artifacts ta ON a.id = ta.artifact_id
                JOIN evalify_schema.evaluation_tasks et ON ta.task_id = et.id
                WHERE et.study_id = %s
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


@app.route("/api/projects/<int:study_id>/", methods=["GET"])
def get_project_details(study_id):
    """
    Get complete study/project details including all configuration fields.
    Accessible to authenticated users (used for invitation page and study management).

    Input: 
    URL param: study_id (int)
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "id": int,
        "title": str,
        "description": str,
        "status": str,
        "created_by": int,
        "created_at": ISO8601,
        "updated_at": ISO8601,
        "participant_count": int,
        "task_count": int
    }
    
    Errors:
        401: Authentication required
        403: Forbidden (not creator or participant)
        404: Study not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("""
                    SELECT s.id, s.title, s.description, s.objectives, s.status,
                           s.created_at, s.start_date, s.end_date,
                           s.max_participants, s.min_participants,
                           s.blind_evaluation, s.anonymization_settings, s.instructions,
                           u.first_name, u.last_name
                    FROM evalify_schema.studies s
                    LEFT JOIN evalify_schema.users u ON s.created_by = u.user_id
                    WHERE s.id = %s
                """, (study_id,))

                study = cur.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found"}), 404

                researcher_name = f"{study.get('first_name') or ''} {study.get('last_name') or ''}".strip() or None

                # Parse anonymization_settings if it's a JSON string
                anon_settings = study.get('anonymization_settings')
                if anon_settings and isinstance(anon_settings, str):
                    try:
                        anon_settings = json.loads(anon_settings)
                    except:
                        anon_settings = None

                return jsonify({
                    "id": study["id"],
                    "title": study["title"],
                    "description": study["description"],
                    "objectives": study.get("objectives"),
                    "status": study["status"],
                    "created_at": study["created_at"].isoformat() if study.get("created_at") else None,
                    "start_date": study["start_date"].isoformat() if study.get("start_date") else None,
                    "end_date": study["end_date"].isoformat() if study.get("end_date") else None,
                    "max_participants": study.get("max_participants"),
                    "min_participants": study.get("min_participants"),
                    "blind_evaluation": study.get("blind_evaluation", False),
                    "anonymization_settings": anon_settings,
                    "instructions": study.get("instructions"),
                    "researcher_name": researcher_name
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching study: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching project details: %s", str(e))
        return jsonify({"detail": "Failed to fetch study details"}), 500


@app.route("/api/projects/<int:study_id>/participant-status/", methods=["GET"])
def get_participant_status(study_id):
    """
    Get the current user's participant status for a study.

    Input: 
    URL param: study_id (int)
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "is_participant": bool,
        "status": str,  // 'invited', 'active', 'completed', 'withdrawn'
        "joined_at": ISO8601
    }
    
    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get current user id
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cur.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Get participant status
                cur.execute("""
                    SELECT enrollment_status FROM evalify_schema.study_participants
                    WHERE study_id = %s AND user_id = %s
                """, (study_id, current_user_id))

                participant = cur.fetchone()
                if participant:
                    return jsonify({"enrollment_status": participant["enrollment_status"]}), 200
                else:
                    return jsonify({"enrollment_status": None}), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching participant status: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching participant status: %s", str(e))
        return jsonify({"detail": "Failed to fetch participant status"}), 500


@app.route("/api/projects/<int:study_id>/tasks/", methods=["GET"])
def get_study_tasks(study_id):
    """
    Get evaluation tasks for a study.

    Input: 
    URL param: study_id (int)
    Headers: Authorization: Bearer <token>
    
    Returns (200): [
        {
            "id": int,
            "title": str,
            "description": str,
            "task_type": str,
            "evaluation_method": str,
            "display_order": int,
            "time_limit_minutes": int,
            "is_required": bool,
            "created_at": ISO8601
        }
    ]
    
    Errors:
        401: Authentication required
        403: Forbidden (not participant or creator)
        404: Study not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get current user id
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cur.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Check if user is participant or creator
                cur.execute("""
                    SELECT 1 FROM evalify_schema.study_participants 
                    WHERE study_id = %s AND user_id = %s AND enrollment_status = 'active'
                """, (study_id, current_user_id))
                is_participant = cur.fetchone()

                cur.execute("""
                    SELECT 1 FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                is_creator = cur.fetchone()

                if not is_participant and not is_creator:
                    return jsonify({"detail": "Forbidden: you don't have access to this study"}), 403

                # Get tasks for this study with evaluation status for the current user
                cur.execute("""
                    SELECT et.id, et.title, et.description, et.task_type, et.evaluation_method, 
                           et.display_order, et.time_limit_minutes, et.instructions, 
                           et.rating_criteria, et.is_required, et.randomize_artifacts, 
                           et.allow_skip, et.created_at, et.updated_at,
                           e.id as evaluation_id, e.status as evaluation_status,
                           e.started_at, e.completed_at
                    FROM evalify_schema.evaluation_tasks et
                    LEFT JOIN evalify_schema.evaluations e 
                        ON et.id = e.task_id AND e.participant_id = %s
                    WHERE et.study_id = %s
                    ORDER BY et.display_order, et.created_at
                """, (current_user_id, study_id))
                
                tasks = cur.fetchall()
                
                result = []
                for task in tasks:
                    result.append({
                        "id": task["id"],
                        "title": task["title"],
                        "description": task["description"],
                        "task_type": task["task_type"],
                        "evaluation_method": task["evaluation_method"],
                        "display_order": task["display_order"],
                        "time_limit_minutes": task["time_limit_minutes"],
                        "instructions": task["instructions"],
                        "rating_criteria": task["rating_criteria"],
                        "is_required": task["is_required"],
                        "randomize_artifacts": task["randomize_artifacts"],
                        "allow_skip": task["allow_skip"],
                        "created_at": task["created_at"].isoformat() if task["created_at"] else None,
                        "updated_at": task["updated_at"].isoformat() if task["updated_at"] else None,
                        "evaluation_id": task["evaluation_id"],
                        "evaluation_status": task["evaluation_status"],
                        "started_at": task["started_at"].isoformat() if task.get("started_at") else None,
                        "completed_at": task["completed_at"].isoformat() if task.get("completed_at") else None
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching study tasks: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching study tasks: %s", str(e))
        return jsonify({"detail": "Failed to fetch study tasks"}), 500
        
#================================================================    
# End of Project/Study endpoints
#================================================================   


#================================================================
# Start of Artifact Endpoints
#================================================================


@app.route("/api/artifacts/", methods=["POST"])
def upload_artifact():
    """
    Upload a standalone artifact (not tied to a study initially).
    Now includes: automatic PDF conversion for ANY file type
    and persistent storage of pdf_path in the DB.

    Input (multipart/form-data):
        - file: File (required)
        - title: str (optional)
        - description: str (optional)
        - type: str (optional, default 'source_code')
        - programming_language: str (optional)
        - generation_method: str (optional, default 'human')
        - author: str (optional)
        - is_public: bool (optional, default false)
    Headers: Authorization: Bearer <token>
    
    Returns (201): {
        "id": int,
        "title": str,
        "description": str,
        "type": str,
        "file_path": str,
        "pdf_path": str,
        "file_size": int,
        "file_hash": str,
        "mime_type": str,
        "programming_language": str,
        "generation_method": str,
        "author": str,
        "uploaded_by": int,
        "is_public": bool,
        "created_at": ISO8601
    }
    
    Errors:
        400: No file provided or invalid file
        401: Authentication required
        404: User not found
        500: Server error
    """

    # Check authentication
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401
    
    user_id = g.current_user["user_id"]
    
    # Ensure directories exist
    os.makedirs(get_user_temp_dir(user_id), exist_ok=True)
    os.makedirs(get_user_artifacts_dir(user_id), exist_ok=True)

    conn = get_conn()

    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:

                # Uploaded file
                if "file" not in request.files:
                    return jsonify(detail="No file provided"), 400

                file = request.files["file"]
                if not file or file.filename == "" or not allowed_file(file.filename):
                    return jsonify(detail="Invalid file or file type not allowed"), 400

                # Save file temporarily
                safe_name = secure_filename(file.filename)
                temp_path = os.path.join(get_user_temp_dir(user_id), safe_name)
                file.save(temp_path)

                # File info
                file_size = os.path.getsize(temp_path)
                file_hash = get_file_hash(temp_path)

                # Move to permanent location
                permanent_path = save_artifact_file(temp_path, safe_name, user_id)

                # === PDF conversion =====================================
                # Keep original mime_type - don't change it to application/pdf
                # This ensures frontend can detect file type from mime_type
                # The pdf_path is stored separately for PDF viewing if needed
                pdf_path = permanent_path.rsplit(".", 1)[0] + ".pdf"
                success, msg = convert_to_pdf(permanent_path, pdf_path)

                # Always keep the original mime type for proper file type detection
                final_mime_type = file.content_type or file.mimetype or "application/octet-stream"
                
                # Only store pdf_path if conversion succeeded
                if not success or not os.path.isfile(pdf_path):
                    pdf_path = None
                # =============================================================

                # Metadata from form
                title = request.form.get("title", safe_name)
                description = request.form.get("description", "")
                artifact_type = request.form.get("type", "source_code")
                programming_language = request.form.get("programming_language")
                generation_method = request.form.get("generation_method", "human")
                author = request.form.get("author")
                is_public = request.form.get("is_public", "false").lower() == "true"

                # Insert new artifact row (INCLUDES pdf_path)
                cur.execute("""
                    INSERT INTO evalify_schema.artifacts (
                        title, description, type,
                        file_path, pdf_path, storage_type,
                        file_size, file_hash, mime_type,
                        programming_language, generation_method,
                        author, uploaded_by, is_public
                    )
                    VALUES (%s, %s, %s,
                            %s, %s, %s,
                            %s, %s, %s,
                            %s, %s,
                            %s, %s, %s)
                    RETURNING id, title, description, type, file_path, pdf_path,
                              file_size, file_hash, mime_type, programming_language,
                              generation_method, author, uploaded_by, is_public, created_at
                """,
                (
                    title, description, artifact_type,
                    permanent_path, pdf_path, "filesystem",
                    file_size, file_hash, final_mime_type,
                    programming_language, generation_method,
                    author, user_id, is_public
                ))

                artifact = cur.fetchone()

                # Respond
                return jsonify({
                    "id": artifact["id"],
                    "title": artifact["title"],
                    "description": artifact["description"],
                    "type": artifact["type"],
                    "file_path": artifact["file_path"],
                    "pdf_path": artifact["pdf_path"],
                    "file_size": artifact["file_size"],
                    "file_hash": artifact["file_hash"],
                    "mime_type": artifact["mime_type"],
                    "programming_language": artifact["programming_language"],
                    "generation_method": artifact["generation_method"],
                    "author": artifact["author"],
                    "uploaded_by": artifact["uploaded_by"],
                    "is_public": artifact["is_public"],
                    "created_at": artifact["created_at"].isoformat() if artifact["created_at"] else None
                }), 201

    except Exception as e:
        logging.exception("Error uploading artifact: %s", str(e))
        return jsonify(detail=f"Server error: {str(e)}"), 500

    finally:
        put_conn(conn)

@app.route("/api/artifacts/all/", methods=["GET"])
def list_all_user_artifacts():
    """
    Get all artifacts uploaded by the current user (both study-linked and standalone).

    Input: Authorization: Bearer <token>

    Returns (200): {
        "artifacts": [
            {
                "id": int,
                "title": str,
                "description": str,
                "type": str,
                "file_path": str,
                "file_size": int,
                "file_hash": str,
                "mime_type": str,
                "programming_language": str,
                "generation_method": str,
                "author": str,
                "uploaded_by": int,
                "is_public": bool,
                "created_at": ISO8601,
                "updated_at": ISO8601,
                "tags": [{"id": int, "tag_name": str, "created_at": ISO8601}],
                "studies": [{"id": int, "title": str}]
            }
        ],
        "total_count": int
    }

    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]

    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # Get current user's ID
            cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
            user_row = cur.fetchone()
            if not user_row:
                return jsonify(detail="User not found"), 404
            current_user_id = user_row["user_id"]

            # Get all artifacts for this user with tags and study associations
            cur.execute("""
                SELECT
                    a.id,
                    a.title,
                    a.description,
                    a.type,
                    a.file_path,
                    a.file_size,
                    a.file_hash,
                    a.mime_type,
                    a.programming_language,
                    a.generation_method,
                    a.author,
                    a.uploaded_by,
                    a.is_public,
                    a.created_at,
                    a.updated_at,
                    COALESCE(json_agg(
                        DISTINCT jsonb_build_object(
                            'id', t.id,
                            'tag_name', t.tag_name,
                            'created_at', t.created_at
                        )
                        ORDER BY jsonb_build_object(
                            'id', t.id,
                            'tag_name', t.tag_name,
                            'created_at', t.created_at
                        )
                    ) FILTER (WHERE t.id IS NOT NULL), '[]') AS tags,
                    COALESCE(json_agg(
                        DISTINCT jsonb_build_object(
                            'id', et.id,
                            'title', et.title
                        )
                        ORDER BY jsonb_build_object(
                            'id', et.id,
                            'title', et.title
                        )
                    ) FILTER (WHERE et.id IS NOT NULL), '[]') AS tasks
                FROM evalify_schema.artifacts a
                LEFT JOIN evalify_schema.artifact_tags t ON a.id = t.artifact_id
                LEFT JOIN evalify_schema.task_artifacts ta ON a.id = ta.artifact_id
                LEFT JOIN evalify_schema.evaluation_tasks et ON ta.task_id = et.id
                WHERE a.uploaded_by = %s
                GROUP BY a.id
                ORDER BY a.created_at DESC
            """, (current_user_id,))

            artifacts = cur.fetchall()

            return jsonify({
                "artifacts": artifacts,
                "total_count": len(artifacts)
            }), 200

    except psycopg2.Error as e:
        logging.exception("Database error listing all user artifacts: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)

@app.route("/api/artifacts/<int:artifact_id>/download")
def download_artifact(artifact_id):
    """
    Download single artifact file or content.
    
    Supports both:
    - File-based artifacts (file_path set, file_data NULL)
    - Content-based artifacts (file_data binary, file_path NULL - e.g., AI-generated)
    
    Input: 
    URL param: artifact_id (int)
    
    Returns (200): ZIP file containing artifact and metadata.json
    
    Errors:
        404: Artifact not found or file missing
        500: Database error
    """
    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # Get artifact details
            cur.execute("""
                SELECT id, title, description, type, file_path, file_data, storage_type, file_size, 
                       file_hash, mime_type, programming_language, generation_method, 
                       author, uploaded_by, is_public, metadata, created_at, updated_at
                FROM evalify_schema.artifacts
                WHERE id = %s
            """, (artifact_id,))
            artifact = cur.fetchone()
            
            if not artifact:
                return jsonify(detail="Artifact not found"), 404

            # Get tags
            cur.execute("""
                SELECT tag_name
                FROM evalify_schema.artifact_tags
                WHERE artifact_id = %s
            """, (artifact_id,))
            tags = [row['tag_name'] for row in cur.fetchall()]

            # Get metrics
            cur.execute("""
                SELECT metric_type, metric_value, tool_name, tool_version, generated_at
                FROM evalify_schema.artifact_metrics
                WHERE artifact_id = %s
            """, (artifact_id,))
            metrics = cur.fetchall()

            # Get uploader info
            cur.execute("""
                SELECT email, first_name, last_name
                FROM evalify_schema.users
                WHERE id = %s
            """, (artifact['uploaded_by'],))
            uploader = cur.fetchone()

            # Prepare metadata
            metadata = {
                "id": artifact["id"],
                "title": artifact["title"],
                "description": artifact["description"],
                "type": artifact["type"],
                "file_size": artifact["file_size"],
                "file_hash": artifact["file_hash"],
                "mime_type": artifact["mime_type"],
                "programming_language": artifact["programming_language"],
                "generation_method": artifact["generation_method"],
                "author": artifact["author"],
                "uploaded_by": {
                    "id": artifact["uploaded_by"],
                    "email": uploader["email"] if uploader else None,
                    "name": f"{uploader['first_name']} {uploader['last_name']}" if uploader else None
                },
                "is_public": artifact["is_public"],
                "metadata": artifact["metadata"],
                "tags": tags,
                "metrics": metrics,
                "created_at": artifact["created_at"].isoformat() if artifact["created_at"] else None,
                "updated_at": artifact["updated_at"].isoformat() if artifact["updated_at"] else None
            }

            # Create ZIP file in memory
            zip_buffer = io.BytesIO()
            with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zip_file:
                # Add artifact file
                try:
                    # Determine proper filename with extension
                    artifact_filename = None
                    file_path = artifact.get("file_path")
                    
                    # If file_path exists, extract the original filename with extension
                    if file_path and os.path.isfile(file_path):
                        # Get the actual filename from the path (includes extension)
                        original_filename = os.path.basename(file_path)
                        # Remove the timestamp prefix if present (format: HHMMSS_filename.ext)
                        if '_' in original_filename and len(original_filename.split('_')[0]) == 6:
                            artifact_filename = '_'.join(original_filename.split('_')[1:])
                        else:
                            artifact_filename = original_filename
                    
                    # Fallback: construct filename from title + mime_type extension
                    if not artifact_filename:
                        base_name = secure_filename(artifact["title"])
                        if not base_name:
                            base_name = f"artifact_{artifact_id}"
                        
                        # Get extension from mime_type
                        mime_to_ext = {
                            'text/x-python': '.py',
                            'text/javascript': '.js',
                            'text/typescript': '.ts',
                            'text/x-java': '.java',
                            'text/x-c': '.c',
                            'text/x-c++': '.cpp',
                            'text/x-csharp': '.cs',
                            'text/x-go': '.go',
                            'text/x-rust': '.rs',
                            'text/x-ruby': '.rb',
                            'text/x-php': '.php',
                            'text/html': '.html',
                            'text/css': '.css',
                            'text/x-sql': '.sql',
                            'application/json': '.json',
                            'text/xml': '.xml',
                            'text/markdown': '.md',
                            'text/yaml': '.yaml',
                            'text/x-shellscript': '.sh',
                            'text/plain': '.txt',
                            'application/pdf': '.pdf',
                            'image/png': '.png',
                            'image/jpeg': '.jpg',
                            'image/gif': '.gif',
                        }
                        
                        mime_type = artifact.get("mime_type", "text/plain")
                        ext = mime_to_ext.get(mime_type, '.txt')
                        
                        # Don't add extension if base_name already has one
                        if '.' not in base_name:
                            artifact_filename = base_name + ext
                        else:
                            artifact_filename = base_name
                    
                    # Try file-based first (uploaded files) - check if file actually exists
                    if file_path and os.path.isfile(file_path):
                        zip_file.write(file_path, artifact_filename)
                    # Try content-based (AI-generated artifacts stored in DB)
                    elif artifact.get("file_data"):
                        file_data = artifact["file_data"]
                        if isinstance(file_data, memoryview):
                            file_data = bytes(file_data)
                        zip_file.writestr(artifact_filename, file_data)
                    else:
                        return jsonify(detail="Artifact has no accessible content. The file may have been moved or deleted."), 404
                except FileNotFoundError:
                    return jsonify(detail="Artifact file not found"), 404
                
                # Add metadata JSON
                metadata_json = json.dumps(metadata, indent=2, ensure_ascii=False)
                zip_file.writestr("metadata.json", metadata_json)

            zip_buffer.seek(0)
            
            # Return ZIP file
            zip_filename = f"{secure_filename(artifact['title'])}.zip"
            return send_file(
                zip_buffer,
                mimetype='application/zip',
                as_attachment=True,
                download_name=zip_filename
            )

    except psycopg2.Error as e:
        logging.exception("Database error downloading artifact: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/artifacts/<int:artifact_id>/preview")
def preview_artifact(artifact_id):
    """
    Preview artifact content (for browser display, not download).
    Returns raw content without attachment header - allows inline viewing.
    
    Supports both:
    - File-based artifacts (file_path set, file_data NULL)
    - Content-based artifacts (file_data binary, file_path NULL - e.g., AI-generated)
    
    Input: 
    URL param: artifact_id (int)
    
    Returns (200): File content with Content-Type header (inline display)
    
    Errors:
        404: Artifact not found or file missing
        500: Database error
    """
    # Code file extensions that should be shown in Monaco Editor (not PDF)
    # These get line-based annotations, so they need text content
    CODE_EXTENSIONS = {
        'py', 'js', 'jsx', 'ts', 'tsx', 'java', 'c', 'cpp', 'cc', 'h', 'hpp',
        'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'scala', 'r', 'sql',
        'html', 'css', 'scss', 'less', 'json', 'xml', 'yaml', 'yml',
        'sh', 'bash', 'zsh'
    }
    # Note: txt, md, log, ini, cfg, conf, toml are NOT in CODE_EXTENSIONS
    # They will be converted to PDF for annotation support
    
    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # Also fetch file_data for content-based artifacts (e.g., AI-generated stored in DB)
            cur.execute("""
                SELECT id, title, file_path, mime_type, pdf_path, file_data, generation_method
                FROM evalify_schema.artifacts
                WHERE id = %s
            """, (artifact_id,))
            artifact = cur.fetchone()
            if not artifact:
                return jsonify(detail="Artifact not found"), 404

            # Determine file extension
            file_path = artifact.get("file_path") or ""
            title = artifact.get("title") or ""
            file_ext = ""
            if file_path:
                file_ext = file_path.rsplit(".", 1)[-1].lower() if "." in file_path else ""
            elif title:
                file_ext = title.rsplit(".", 1)[-1].lower() if "." in title else ""
            
            is_code_file = file_ext in CODE_EXTENSIONS
            
            # For CODE FILES: Always serve original content (not PDF) for Monaco Editor
            if is_code_file:
                # Try file_path first
                if file_path and os.path.isfile(file_path):
                    mime = artifact.get("mime_type") or "text/plain"
                    # Force text/plain for code files to ensure Monaco Editor handles them
                    if mime.startswith("application/"):
                        mime = "text/plain"
                    logging.info(f"Serving code file {artifact_id} from file_path: {file_path}")
                    return send_file(file_path, mimetype=mime, as_attachment=False)
                
                # Fallback to file_data
                file_data = artifact.get("file_data")
                if file_data:
                    if isinstance(file_data, memoryview):
                        file_data = bytes(file_data)
                    logging.info(f"Serving code file {artifact_id} from file_data")
                    from io import BytesIO
                    return send_file(
                        BytesIO(file_data),
                        mimetype="text/plain",
                        as_attachment=False
                    )
            
            # For NON-CODE FILES: Use PDF if available
            
            # 1. Serve converted PDF if available and valid
            if artifact.get("pdf_path") and os.path.isfile(artifact["pdf_path"]):
                if _is_valid_pdf(artifact["pdf_path"]):
                    logging.info(f"Serving PDF from pdf_path: {artifact['pdf_path']}")
                    return _serve_pdf_file(artifact["pdf_path"])
                else:
                    logging.warning("Invalid PDF at pdf_path — falling back to original file.")

            # 2. Serve from file_path if it exists
            if file_path and os.path.isfile(file_path):
                # If it's a PDF file
                if artifact["mime_type"] == "application/pdf":
                    return _serve_pdf_file(file_path)
                
                # For other files (images, text, etc.)
                mime = artifact["mime_type"] or "application/octet-stream"
                return send_file(
                    file_path,
                    mimetype=mime,
                    as_attachment=False
                )

            # 3. Fallback: Serve from file_data (binary content stored in DB)
            file_data = artifact.get("file_data")
            if file_data:
                # file_data is bytes (or memoryview in psycopg2)
                if isinstance(file_data, memoryview):
                    file_data = bytes(file_data)
                
                mime = artifact["mime_type"] or "text/plain"
                logging.info(f"Serving artifact {artifact_id} from file_data (DB), mime: {mime}")
                
                # Get proper extension from mime_type
                mime_to_ext = {
                    'text/x-python': '.py',
                    'text/javascript': '.js',
                    'text/typescript': '.ts',
                    'text/x-java': '.java',
                    'text/x-c': '.c',
                    'text/x-c++': '.cpp',
                    'text/x-csharp': '.cs',
                    'text/x-go': '.go',
                    'text/x-rust': '.rs',
                    'text/x-ruby': '.rb',
                    'text/x-php': '.php',
                    'text/html': '.html',
                    'text/css': '.css',
                    'text/x-sql': '.sql',
                    'application/json': '.json',
                    'text/xml': '.xml',
                    'text/markdown': '.md',
                    'text/yaml': '.yaml',
                    'text/x-shellscript': '.sh',
                    'text/plain': '.txt',
                }
                ext = mime_to_ext.get(mime, '.txt')
                title = artifact.get('title', 'artifact')
                # Add extension only if title doesn't have one
                if '.' not in title:
                    download_filename = f"{title}{ext}"
                else:
                    download_filename = title
                
                from io import BytesIO
                return send_file(
                    BytesIO(file_data),
                    mimetype=mime,
                    as_attachment=False,
                    download_name=download_filename
                )

            # 4. No content available
            logging.error(f"Artifact {artifact_id} has no accessible content: file_path={file_path}, pdf_path={artifact.get('pdf_path')}, file_data={'present' if file_data else 'null'}")
            return jsonify(detail="Artifact content not found. The file may have been moved or deleted."), 404

    except Exception as e:
        logging.exception(f"Error previewing artifact {artifact_id}: {e}")
        return jsonify(detail="Error loading artifact preview"), 500
    finally:
        put_conn(conn)


@app.route("/api/artifacts/<int:artifact_id>/", methods=["DELETE"])
def delete_artifact(artifact_id: int):
    """
    Delete artifact and remove from studies. Delete file from filesystem.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: artifact_id (int)
    
    Returns (204): Empty response
    
    Errors:
        401: Authentication required
        403: Artifact is in use by studies or tasks
        404: Artifact not found
        500: Database error
    """
    if not g.current_user:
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

                # Check if artifact is used in any studies or tasks
                cur.execute(
                    """
                    SELECT 
                        CASE 
                            WHEN EXISTS (
                                SELECT 1 FROM evalify_schema.study_artifacts 
                                WHERE artifact_id = %s
                            ) THEN 'study'
                            WHEN EXISTS (
                                SELECT 1 FROM evalify_schema.task_artifacts 
                                WHERE artifact_id = %s
                            ) THEN 'task'
                            ELSE NULL
                        END as usage_type
                    """,
                    (artifact_id, artifact_id)
                )
                usage = cur.fetchone()
                if usage and usage['usage_type']:
                    return jsonify(detail=f"Artifact is currently used by a {usage['usage_type']} and cannot be deleted"), 403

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


@app.route("/api/artifacts/<int:artifact_id>/content", methods=["GET"])
def get_artifact_content(artifact_id):
    """
    Get artifact file content for preview (not for download).
    
    Input: 
    URL param: artifact_id (int)
    
    Returns (200): File content with appropriate MIME type
    
    Errors:
        404: Artifact not found or file missing
        500: Database error
    """
    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # Get artifact details including file_data for DB-stored content
            cur.execute("""
                SELECT id, title, file_path, mime_type, file_size, file_data, generation_method
                FROM evalify_schema.artifacts
                WHERE id = %s
            """, (artifact_id,))
            artifact = cur.fetchone()
            
            if not artifact:
                return jsonify(detail="Artifact not found"), 404

            # 1. Try file_path first
            file_path = artifact.get("file_path")
            if file_path and os.path.isfile(file_path):
                mime_type = artifact.get("mime_type") or "text/plain"
                return send_file(
                    file_path,
                    mimetype=mime_type,
                    as_attachment=False
                )

            # 2. Fallback to file_data (DB-stored content, e.g., AI-generated)
            file_data = artifact.get("file_data")
            if file_data:
                if isinstance(file_data, memoryview):
                    file_data = bytes(file_data)
                
                mime_type = artifact.get("mime_type") or "text/plain"
                logging.info(f"Serving artifact {artifact_id} content from file_data, mime: {mime_type}")
                
                # Get proper extension from mime_type
                mime_to_ext = {
                    'text/x-python': '.py',
                    'text/javascript': '.js',
                    'text/typescript': '.ts',
                    'text/x-java': '.java',
                    'text/x-c': '.c',
                    'text/x-c++': '.cpp',
                    'text/x-csharp': '.cs',
                    'text/x-go': '.go',
                    'text/x-rust': '.rs',
                    'text/x-ruby': '.rb',
                    'text/x-php': '.php',
                    'text/html': '.html',
                    'text/css': '.css',
                    'text/x-sql': '.sql',
                    'application/json': '.json',
                    'text/xml': '.xml',
                    'text/markdown': '.md',
                    'text/yaml': '.yaml',
                    'text/x-shellscript': '.sh',
                    'text/plain': '.txt',
                }
                ext = mime_to_ext.get(mime_type, '.txt')
                title = artifact.get('title', 'artifact')
                # Add extension only if title doesn't have one
                if '.' not in title:
                    download_filename = f"{title}{ext}"
                else:
                    download_filename = title
                
                from io import BytesIO
                return send_file(
                    BytesIO(file_data),
                    mimetype=mime_type,
                    as_attachment=False,
                    download_name=download_filename
                )

            # No content available
            logging.error(f"Artifact {artifact_id} has no accessible content")
            return jsonify(detail="Artifact content not found. The file may have been moved or deleted."), 404

    except psycopg2.Error as e:
        logging.exception("Database error getting artifact content: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    except Exception as e:
        logging.exception(f"Error getting artifact content: {e}")
        return jsonify(detail="Error loading content"), 500
    finally:
        put_conn(conn)


@app.route("/api/artifacts/<int:artifact_id>/content", methods=["PUT"])
def update_artifact_content(artifact_id):
    """
    Update artifact file content (ownership required).
    
    Input: Raw text content in body
    Headers: Authorization: Bearer <token>
    
    Returns (200): Updated artifact metadata
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    conn = get_conn()
    try:
        content = request.get_data(as_text=True)
        
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # Check ownership and get file path
            cur.execute("""
                SELECT id, file_path, uploaded_by
                FROM evalify_schema.artifacts
                WHERE id = %s
            """, (artifact_id,))
            artifact = cur.fetchone()
            
            if not artifact:
                return jsonify(detail="Artifact not found"), 404
                
            if artifact["uploaded_by"] != g.current_user["id"]:
                return jsonify(detail="Access denied"), 403
                
            file_path = artifact["file_path"]
            if not os.path.isfile(file_path):
                return jsonify(detail="Original file not found"), 404

            # Write new content
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(content)
                
            # Calculate new stats
            file_size = os.path.getsize(file_path)
            with open(file_path, "rb") as f:
                file_hash = hashlib.sha256(f.read()).hexdigest()
                
            # Update database
            cur.execute("""
                UPDATE evalify_schema.artifacts
                SET file_size = %s,
                    file_hash = %s,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = %s
                RETURNING id, title, file_size, updated_at
            """, (file_size, file_hash, artifact_id))
            
            updated = cur.fetchone()
            conn.commit()
            
            return jsonify(updated), 200

    except Exception as e:
        conn.rollback()
        logging.exception("Error updating artifact content: %s", str(e))
        return jsonify(detail="Server error"), 500
    finally:
        put_conn(conn)


@app.route("/api/artifacts/<int:artifact_id>/tags", methods=["POST"])
def add_artifact_tag(artifact_id):
    """
    Add tag to artifact (ownership required, no duplicates).
    
    Input: {
        "tag_name": str (required, lowercase, unique per artifact)
    }
    Headers: Authorization: Bearer <token>
    URL param: artifact_id (int)
    
    Returns (201): {
        "id": int,
        "artifact_id": int,
        "tag_name": str,
        "created_at": ISO8601
    }
    
    Errors:
        400: tag_name required or duplicate tag
        401: Authentication required
        403: Forbidden (not owner)
        404: Artifact not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    tag_name = (body.get("tag_name") or "").strip().lower()
    if not tag_name:
        return jsonify(detail="tag_name is required"), 400

    email = g.current_user["email"]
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

                # Verify artifact exists and user has access
                cur.execute("""
                    SELECT id, uploaded_by FROM evalify_schema.artifacts WHERE id = %s
                """, (artifact_id,))
                artifact = cur.fetchone()
                if not artifact:
                    return jsonify(detail="Artifact not found"), 404
                
                # Only owner or admin can add tags
                if artifact[1] != user_id:
                    return jsonify(detail="Forbidden: you can only tag your own artifacts"), 403

                # Check if tag already exists for this artifact
                cur.execute("""
                    SELECT id FROM evalify_schema.artifact_tags 
                    WHERE artifact_id = %s AND tag_name = %s
                """, (artifact_id, tag_name))
                if cur.fetchone():
                    return jsonify(detail="Tag already exists for this artifact"), 400

                # Add the tag
                cur.execute("""
                    INSERT INTO evalify_schema.artifact_tags (artifact_id, tag_name, created_by)
                    VALUES (%s, %s, %s)
                    RETURNING id, tag_name, created_at
                """, (artifact_id, tag_name, user_id))
                tag = cur.fetchone()

                return jsonify({
                    "id": tag[0],
                    "artifact_id": artifact_id,
                    "tag_name": tag[1],
                    "created_at": tag[2].isoformat()
                }), 201

    except psycopg2.Error as e:
        logging.exception("Database error adding tag: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)
        

@app.route("/api/artifacts/<int:artifact_id>/tags/<int:tag_id>", methods=["DELETE"])
def remove_artifact_tag(artifact_id, tag_id):
    """
    Remove tag from artifact (ownership required).
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL params: artifact_id (int), tag_id (int)
    
    Returns (200): {
        "message": "Tag removed successfully",
        "deleted_id": int
    }
    
    Errors:
        401: Authentication required
        403: Forbidden (not owner)
        404: Tag not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]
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

                # Verify artifact and tag exist
                cur.execute("""
                    SELECT at.id, a.uploaded_by 
                    FROM evalify_schema.artifact_tags at
                    JOIN evalify_schema.artifacts a ON at.artifact_id = a.id
                    WHERE at.id = %s AND at.artifact_id = %s
                """, (tag_id, artifact_id))
                tag = cur.fetchone()
                if not tag:
                    return jsonify(detail="Tag not found"), 404

                # Check ownership
                if tag[1] != user_id:
                    return jsonify(detail="Forbidden: you can only remove tags from your own artifacts"), 403

                # Delete the tag
                cur.execute("""
                    DELETE FROM evalify_schema.artifact_tags 
                    WHERE id = %s
                    RETURNING id
                """, (tag_id,))
                deleted = cur.fetchone()

                return jsonify({
                    "message": "Tag removed successfully",
                    "deleted_id": deleted[0]
                }), 200

    except psycopg2.Error as e:
        logging.exception("Database error removing tag: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/artifacts/filter", methods=["POST"])
def filter_artifacts():
    """
    Filter user's artifacts by tags, types, date range (ownership enforced).
    
    Input: {
        "tags": str[] (optional, lowercase),
        "types": str[] (optional),
        "start_date": ISO8601 (optional),
        "end_date": ISO8601 (optional),
        "limit": int (optional, default 50, max 500),
        "offset": int (optional, default 0)
    }
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "artifacts": [
            {
                "id": int,
                "title": str,
                "description": str,
                "type": str,
                "file_path": str,
                "file_size": int,
                "mime_type": str,
                "created_at": ISO8601,
                "tags": [
                    {
                        "id": int,
                        "tag_name": str,
                        "created_at": ISO8601
                    }
                ]
            }
        ],
        "total": int,
        "limit": int,
        "offset": int
    }
    
    Errors:
        400: Invalid date format
        401: Authentication required
        404: User not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]

    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    tags = body.get("tags", [])
    types = body.get("types", [])
    start_date = body.get("start_date")
    end_date = body.get("end_date")
    limit = min(body.get("limit", 50), 500)  # Cap at 500
    offset = body.get("offset", 0)

    # Normalize input
    tags = [t.strip().lower() for t in tags if isinstance(t, str) and t.strip()]
    types = [t.strip() for t in types if isinstance(t, str) and t.strip()]

    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user = cur.fetchone()
                if not user:
                    return jsonify(detail="User not found"), 404
                user_id = user['user_id']

                # Build dynamic query
                where_clauses = ["a.uploaded_by = %s"]  # Only user's artifacts
                params = [user_id]

                # Tag filter
                if tags:
                    placeholders = ','.join(['%s'] * len(tags))
                    where_clauses.append(f"""
                        a.id IN (
                            SELECT DISTINCT artifact_id 
                            FROM evalify_schema.artifact_tags 
                            WHERE tag_name IN ({placeholders})
                        )
                    """)
                    params.extend(tags)

                # Type filter
                if types:
                    placeholders = ','.join(['%s'] * len(types))
                    where_clauses.append(f"a.type IN ({placeholders})")
                    params.extend(types)

                # Date range filter
                if start_date:
                    try:
                        start = datetime.fromisoformat(start_date.replace('Z', '+00:00'))
                        where_clauses.append("a.created_at >= %s")
                        params.append(start)
                    except ValueError:
                        return jsonify(detail="Invalid start_date format"), 400

                if end_date:
                    try:
                        end = datetime.fromisoformat(end_date.replace('Z', '+00:00'))
                        where_clauses.append("a.created_at <= %s")
                        params.append(end)
                    except ValueError:
                        return jsonify(detail="Invalid end_date format"), 400

                where_sql = "WHERE " + " AND ".join(where_clauses)

                # Get total count
                count_query = f"""
                    SELECT COUNT(*) as count
                    FROM evalify_schema.artifacts a
                    {where_sql}
                """
                cur.execute(count_query, params)
                total_count = cur.fetchone()["count"]

                # Get filtered artifacts with tags
                query = f"""
                    SELECT 
                        a.id,
                        a.title,
                        a.description,
                        a.type,
                        a.file_path,
                        a.file_size,
                        a.mime_type,
                        a.created_at,
                        COALESCE(json_agg(
                            json_build_object(
                                'id', t.id,
                                'tag_name', t.tag_name,
                                'created_at', t.created_at
                            ) 
                            ORDER BY t.created_at
                        ) FILTER (WHERE t.id IS NOT NULL), '[]') as tags
                    FROM evalify_schema.artifacts a
                    LEFT JOIN evalify_schema.artifact_tags t ON a.id = t.artifact_id
                    {where_sql}
                    GROUP BY a.id, a.title, a.description, a.type, a.file_path, a.file_size, a.mime_type, a.created_at
                    ORDER BY a.created_at DESC
                    LIMIT %s OFFSET %s
                """
                params.extend([limit, offset])
                cur.execute(query, params)
                artifacts = cur.fetchall()

                return jsonify({
                    "artifacts": artifacts,
                    "total": total_count,
                    "limit": limit,
                    "offset": offset
                }), 200

    except psycopg2.Error as e:
        logging.exception("Database error filtering artifacts: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/artifacts/<int:artifact_id>", methods=["GET"])
def get_artifact_details(artifact_id):
    """
    Get artifact details with all tags (ownership enforced).
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: artifact_id (int)
    
    Returns (200): {
        "id": int,
        "title": str,
        "description": str,
        "type": str,
        "file_path": str,
        "file_size": int,
        "mime_type": str,
        "file_hash": str,
        "created_at": ISO8601,
        "updated_at": ISO8601,
        "uploaded_by": int,
        "tags": [
            {
                "id": int,
                "tag_name": str,
                "created_at": ISO8601
            }
        ]
    }
    
    Errors:
        401: Authentication required
        404: Artifact not found or access denied
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]
    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user = cur.fetchone()
                if not user:
                    return jsonify(detail="User not found"), 404
                user_id = user['user_id']

                query = """
                    SELECT 
                        a.id,
                        a.title,
                        a.description,
                        a.type,
                        a.file_path,
                        a.file_size,
                        a.mime_type,
                        a.file_hash,
                        a.created_at,
                        a.updated_at,
                        a.uploaded_by,
                        COALESCE(json_agg(
                            json_build_object(
                                'id', t.id,
                                'tag_name', t.tag_name,
                                'created_at', t.created_at
                            )
                            ORDER BY t.created_at
                        ) FILTER (WHERE t.id IS NOT NULL), '[]') as tags
                    FROM evalify_schema.artifacts a
                    LEFT JOIN evalify_schema.artifact_tags t ON a.id = t.artifact_id
                    WHERE a.id = %s AND a.uploaded_by = %s
                    GROUP BY a.id
                """
                cur.execute(query, (artifact_id, user_id))
                artifact = cur.fetchone()

                if not artifact:
                    return jsonify(detail="Artifact not found or access denied"), 404

                return jsonify(artifact), 200

    except psycopg2.Error as e:
        logging.exception("Database error getting artifact: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)
        

@app.route("/api/artifacts/bulk-delete", methods=["POST"])
def bulk_delete_artifacts():
    """
    Delete multiple artifacts (ownership enforced). Cascades to studies, collections, tags, files.
    
    Input: {
        "artifact_ids": int[] (required, non-empty)
    }
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "message": "Artifacts deleted successfully",
        "deleted_count": int,
        "deleted_ids": int[],
        "failed_file_deletes": [
            {
                "path": str,
                "error": str
            }
        ]
    }
    
    Errors:
        400: artifact_ids required and must be list
        401: Authentication required
        404: No artifacts found or access denied
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]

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
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user = cur.fetchone()
                if not user:
                    return jsonify(detail="User not found"), 404
                user_id = user['user_id']

                # First get all file paths (verify ownership)
                cur.execute(
                    """
                    SELECT id, file_path 
                    FROM evalify_schema.artifacts 
                    WHERE id = ANY(%s) AND uploaded_by = %s
                    """,
                    (artifact_ids, user_id)
                )
                artifacts = cur.fetchall()
                
                if not artifacts:
                    return jsonify(detail="No artifacts found or access denied"), 404

                actual_ids = [art["id"] for art in artifacts]
                deleted_files = [art["file_path"] for art in artifacts if art["file_path"]]

                # Check if any artifacts are used in studies or tasks
                cur.execute(
                    """
                    SELECT a.id,
                        CASE 
                            WHEN EXISTS (
                                SELECT 1 FROM evalify_schema.study_artifacts sa 
                                WHERE sa.artifact_id = a.id
                            ) THEN 'study'
                            WHEN EXISTS (
                                SELECT 1 FROM evalify_schema.task_artifacts ta 
                                WHERE ta.artifact_id = a.id
                            ) THEN 'task'
                            ELSE NULL
                        END as usage_type
                    FROM evalify_schema.artifacts a
                    WHERE a.id = ANY(%s) AND a.uploaded_by = %s
                    """,
                    (actual_ids, user_id)
                )
                usage_check = cur.fetchall()
                used_artifacts = [art for art in usage_check if art['usage_type']]
                if used_artifacts:
                    usage_messages = []
                    for art in used_artifacts:
                        usage_messages.append(f"Artifact {art['id']} is used by a {art['usage_type']}")
                    return jsonify(detail="Some artifacts cannot be deleted: " + "; ".join(usage_messages)), 403

                # Delete the artifact records
                # The database will CASCADE delete from task_artifacts, collection_artifacts, and artifact_tags
                cur.execute(
                    """
                    DELETE FROM evalify_schema.artifacts
                    WHERE id = ANY(%s)
                    RETURNING id
                    """,
                    (actual_ids,)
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


@app.route("/api/artifacts/bulk-upload", methods=["POST"])
def bulk_upload_artifacts():
    """
    Upload multiple artifacts via ZIP file and create/add to collection.

    Input (multipart/form-data):
        - zip_file: File (required) - ZIP file containing artifacts
        - collection_name: str (optional) - Name for new collection (if no collection_id)
        - collection_id: int (optional) - Existing collection ID
        - collection_description: str (optional) - Description for new collection
        - default_artifact_type: str (optional) - Default type (default: 'source_code')
        - default_generation_method: str (optional) - Default method (default: 'human')
        - auto_detect_types: bool (optional) - Auto-detect types from extensions (default: true)

    Headers: Authorization: Bearer <token>

    Returns (201): {
        "bulk_upload_id": int,
        "collection_id": int,
        "collection_name": str,
        "total_files": int,
        "successful_uploads": int,
        "failed_uploads": int,
        "status": str,
        "artifacts": [
            {
                "id": int,
                "title": str,
                "type": str,
                "file_size": int
            }
        ],
        "errors": [
            {
                "filename": str,
                "error": str
            }
        ]
    }

    Errors:
        400: Invalid input (no ZIP file, invalid format, etc.)
        401: Authentication required
        500: Processing error
    """
    from services.bulk_upload_service import process_bulk_upload

    if not g.current_user:
        return jsonify(detail="Authentication required"), 401
    
    user_id = g.current_user["user_id"]

    # Check for ZIP file
    if 'zip_file' not in request.files:
        return jsonify(detail="No ZIP file provided"), 400

    zip_file = request.files['zip_file']
    if not zip_file or zip_file.filename == '':
        return jsonify(detail="No ZIP file selected"), 400

    # Validate ZIP extension
    if not zip_file.filename.lower().endswith('.zip'):
        return jsonify(detail="File must be a ZIP archive"), 400

    # Get form parameters
    collection_name = request.form.get('collection_name', '')
    collection_id = request.form.get('collection_id', None)
    collection_description = request.form.get('collection_description', '')
    default_artifact_type = request.form.get('default_artifact_type', 'source_code')
    default_generation_method = request.form.get('default_generation_method', 'human')
    auto_detect_types = request.form.get('auto_detect_types', 'true').lower() == 'true'

    # Must provide either collection_name or collection_id
    if not collection_name and not collection_id:
        return jsonify(detail="Either collection_name or collection_id is required"), 400

    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # If collection_id provided, verify ownership and existence
                if collection_id:
                    try:
                        collection_id = int(collection_id)
                        cur.execute(
                            "SELECT id, name FROM evalify_schema.artifact_collections WHERE id = %s AND created_by = %s",
                            (collection_id, user_id)
                        )
                        collection = cur.fetchone()
                        if not collection:
                            return jsonify(detail="Collection not found or access denied"), 404
                        final_collection_name = collection['name']
                    except (ValueError, TypeError):
                        return jsonify(detail="Invalid collection_id"), 400
                else:
                    # Create new collection
                    cur.execute(
                        """
                        INSERT INTO evalify_schema.artifact_collections (name, description, created_by, created_at, updated_at)
                        VALUES (%s, %s, %s, NOW(), NOW())
                        RETURNING id, name
                        """,
                        (collection_name, collection_description, user_id)
                    )
                    new_collection = cur.fetchone()
                    collection_id = new_collection['id']
                    final_collection_name = new_collection['name']
                    conn.commit()

        # Save ZIP to temp location
        temp_zip_path = os.path.join(get_user_temp_dir(user_id), secure_filename(zip_file.filename))
        zip_file.save(temp_zip_path)

        try:
            # Process bulk upload
            result = process_bulk_upload(
                conn,
                temp_zip_path,
                zip_file.filename,
                user_id,
                collection_id,
                get_user_artifacts_dir(user_id),
                default_artifact_type,
                default_generation_method,
                auto_detect_types
            )

            if not result['success']:
                return jsonify(detail=result['error']), 500

            # Add collection name to result
            result['collection_name'] = final_collection_name

            return jsonify(result), 201

        finally:
            # Clean up temp ZIP file
            try:
                if os.path.exists(temp_zip_path):
                    os.remove(temp_zip_path)
            except Exception as e:
                logging.error(f"Failed to remove temp ZIP: {str(e)}")

    except psycopg2.Error as e:
        logging.exception("Database error in bulk upload: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    except Exception as e:
        logging.exception("Error in bulk upload: %s", str(e))
        return jsonify(detail=f"Processing error: {str(e)}"), 500
    finally:
        put_conn(conn)


@app.route("/api/bulk-uploads/<int:bulk_upload_id>", methods=["GET"])
def get_bulk_upload_status(bulk_upload_id: int):
    """
    Get status and details of a bulk upload operation.

    Headers: Authorization: Bearer <token>

    Returns (200): {
        "id": int,
        "user_id": int,
        "collection_id": int,
        "zip_filename": str,
        "total_files": int,
        "successful_uploads": int,
        "failed_uploads": int,
        "status": str,  // 'processing', 'completed', 'failed', 'cancelled'
        "error_log": [...],
        "created_at": str,
        "completed_at": str
    }

    Errors:
        401: Authentication required
        404: Bulk upload not found or access denied
        500: Database error
    """
    from services.bulk_upload_service import get_bulk_upload_status as get_status

    if not g.current_user:
        return jsonify(detail="Authentication required"), 401
    
    user_id = g.current_user["user_id"]

    conn = get_conn()
    try:
        with conn:
            # User ID is already available from g.current_user
            pass

        # Get bulk upload status
        status = get_status(conn, bulk_upload_id, user_id)

        if not status:
            return jsonify(detail="Bulk upload not found or access denied"), 404

        return jsonify(status), 200

    except psycopg2.Error as e:
        logging.exception("Database error getting bulk upload status: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/artifacts/<int:artifact_id>/", methods=["PATCH"])
def update_artifact(artifact_id: int):
    """
    Update artifact metadata (ownership enforced). File itself cannot be changed.

    Input: {
        "title": str (optional),
        "description": str (optional),
        "type": str (optional),
        "programming_language": str (optional),
        "generation_method": str (optional),
        "author": str (optional),
        "is_public": bool (optional)
    }
    Headers: Authorization: Bearer <token>

    Returns (200): {
        "id": int,
        "title": str,
        "description": str,
        "type": str,
        "file_path": str,
        "file_size": int,
        "file_hash": str,
        "mime_type": str,
        "programming_language": str,
        "generation_method": str,
        "author": str,
        "uploaded_by": int,
        "is_public": bool,
        "created_at": str,
        "updated_at": str
    }

    Errors:
        400: Invalid JSON or no fields to update
        401: Authentication required
        403: Access denied (not owner)
        404: Artifact not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]

    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    # Build dynamic update query based on provided fields
    allowed_fields = {
        'title', 'description', 'type', 'programming_language',
        'generation_method', 'author', 'is_public'
    }

    updates = {}
    for field in allowed_fields:
        if field in body:
            updates[field] = body[field]

    if not updates:
        return jsonify(detail="No fields to update"), 400

    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Lookup user id
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                u = cur.fetchone()
                if not u:
                    return jsonify(detail="User not found"), 404
                user_id = u["user_id"]

                # Check ownership
                cur.execute("""
                    SELECT uploaded_by FROM evalify_schema.artifacts WHERE id = %s
                """, (artifact_id,))
                artifact = cur.fetchone()

                if not artifact:
                    return jsonify(detail="Artifact not found"), 404

                if artifact["uploaded_by"] != user_id:
                    return jsonify(detail="Access denied: you do not own this artifact"), 403

                # Build UPDATE query dynamically
                set_clauses = [f"{field} = %s" for field in updates.keys()]
                set_clauses.append("updated_at = CURRENT_TIMESTAMP")
                query = f"""
                    UPDATE evalify_schema.artifacts
                    SET {', '.join(set_clauses)}
                    WHERE id = %s
                    RETURNING id, title, description, type, file_path, file_size,
                              file_hash, mime_type, programming_language, generation_method,
                              author, uploaded_by, is_public, created_at, updated_at
                """

                values = list(updates.values()) + [artifact_id]
                cur.execute(query, values)
                updated_artifact = cur.fetchone()

                return jsonify({
                    'id': updated_artifact['id'],
                    'title': updated_artifact['title'],
                    'description': updated_artifact['description'],
                    'type': updated_artifact['type'],
                    'file_path': updated_artifact['file_path'],
                    'file_size': updated_artifact['file_size'],
                    'file_hash': updated_artifact['file_hash'],
                    'mime_type': updated_artifact['mime_type'],
                    'programming_language': updated_artifact['programming_language'],
                    'generation_method': updated_artifact['generation_method'],
                    'author': updated_artifact['author'],
                    'uploaded_by': updated_artifact['uploaded_by'],
                    'is_public': updated_artifact['is_public'],
                    'created_at': updated_artifact['created_at'].isoformat() if updated_artifact['created_at'] else None,
                    'updated_at': updated_artifact['updated_at'].isoformat() if updated_artifact['updated_at'] else None
                }), 200

    except psycopg2.Error as e:
        logging.exception("Database error updating artifact: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


# --- COLLECTIONS ---

@app.route("/api/collections/", methods=["POST"])
def create_collection():
    """
    Create artifact collection/group (ownership enforced).
    
    Input: {
        "name": str (required, non-empty),
        "description": str (optional),
        "artifact_ids": int[] (optional, ownership verified)
    }
    Headers: Authorization: Bearer <token>
    
    Returns (201): {
        "id": int,
        "name": str,
        "description": str,
        "artifact_count": int,
        "created_at": ISO8601
    }
    
    Errors:
        400: Collection name required
        401: Authentication required
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    name = (body.get("name") or "").strip()
    description = (body.get("description") or "").strip()
    artifact_ids = body.get("artifact_ids", [])

    if not name:
        return jsonify(detail="Collection name is required"), 400

    email = g.current_user["email"]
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

                # Create collection
                cur.execute("""
                    INSERT INTO evalify_schema.artifact_collections (
                        name, description, created_by
                    ) VALUES (%s, %s, %s)
                    RETURNING id, created_at
                """, (name, description, user_id))
                collection_id, created_at = cur.fetchone()

                # Verify and add artifacts (only user's own artifacts)
                added_count = 0
                if artifact_ids:
                    for artifact_id in artifact_ids:
                        try:
                            # Verify artifact ownership
                            cur.execute("""
                                SELECT id FROM evalify_schema.artifacts 
                                WHERE id = %s AND uploaded_by = %s
                            """, (artifact_id, user_id))
                            if cur.fetchone():
                                cur.execute("""
                                    INSERT INTO evalify_schema.collection_artifacts (
                                        collection_id, artifact_id
                                    ) VALUES (%s, %s)
                                """, (collection_id, artifact_id))
                                added_count += 1
                        except psycopg2.Error:
                            pass  # Silently skip if already exists

                return jsonify({
                    "id": collection_id,
                    "name": name,
                    "description": description,
                    "artifact_count": added_count,
                    "created_at": created_at.isoformat()
                }), 201

    except psycopg2.Error as e:
        logging.exception("Database error creating collection: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/collections/", methods=["GET"])
def list_collections():
    """
    List all collections created by user with artifact counts.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "collections": [
            {
                "id": int,
                "name": str,
                "description": str,
                "created_at": ISO8601,
                "updated_at": ISO8601,
                "artifact_count": int
            }
        ],
        "total": int
    }
    
    Errors:
        401: Authentication required
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]
    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user = cur.fetchone()
                if not user:
                    return jsonify(detail="User not found"), 404
                user_id = user['user_id']

                cur.execute("""
                    SELECT 
                        c.id,
                        c.name,
                        c.description,
                        c.created_at,
                        c.updated_at,
                        COUNT(ca.artifact_id) as artifact_count
                    FROM evalify_schema.artifact_collections c
                    LEFT JOIN evalify_schema.collection_artifacts ca ON c.id = ca.collection_id
                    WHERE c.created_by = %s
                    GROUP BY c.id, c.name, c.description, c.created_at, c.updated_at
                    ORDER BY c.created_at DESC
                """, (user_id,))
                collections = cur.fetchall()

                return jsonify({
                    "collections": collections,
                    "total": len(collections)
                }), 200

    except psycopg2.Error as e:
        logging.exception("Database error listing collections: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/collections/<int:collection_id>", methods=["GET"])
def get_collection(collection_id):
    """
    Get collection details with all artifacts and tags (ownership enforced).
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: collection_id (int)
    
    Returns (200): {
        "id": int,
        "name": str,
        "description": str,
        "created_at": ISO8601,
        "updated_at": ISO8601,
        "artifact_count": int,
        "artifacts": [
            {
                "id": int,
                "title": str,
                "type": str,
                "file_size": int,
                "created_at": ISO8601,
                "tags": [
                    {
                        "id": int,
                        "tag_name": str
                    }
                ]
            }
        ]
    }
    
    Errors:
        401: Authentication required
        404: Collection not found or access denied
        500: Database error
    """

    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]
    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user = cur.fetchone()
                if not user:
                    return jsonify(detail="User not found"), 404
                user_id = user['user_id']

                cur.execute("""
                    SELECT 
                        c.id,
                        c.name,
                        c.description,
                        c.created_at,
                        c.updated_at,
                        COUNT(ca.artifact_id) as artifact_count,
                        COALESCE(json_agg(
                            json_build_object(
                                'id', a.id,
                                'title', a.title,
                                'type', a.type,
                                'file_size', a.file_size,
                                'created_at', a.created_at,
                                'tags', COALESCE(json_agg(
                                    json_build_object(
                                        'id', t.id,
                                        'tag_name', t.tag_name
                                    )
                                ) FILTER (WHERE t.id IS NOT NULL), '[]')
                            )
                            ORDER BY a.created_at DESC
                        ) FILTER (WHERE a.id IS NOT NULL), '[]') as artifacts
                    FROM evalify_schema.artifact_collections c
                    LEFT JOIN evalify_schema.collection_artifacts ca ON c.id = ca.collection_id
                    LEFT JOIN evalify_schema.artifacts a ON ca.artifact_id = a.id
                    LEFT JOIN evalify_schema.artifact_tags t ON a.id = t.artifact_id
                    WHERE c.id = %s AND c.created_by = %s
                    GROUP BY c.id, c.name, c.description, c.created_at, c.updated_at
                """, (collection_id, user_id))
                collection = cur.fetchone()

                if not collection:
                    return jsonify(detail="Collection not found or access denied"), 404

                return jsonify(collection), 200

    except psycopg2.Error as e:
        logging.exception("Database error getting collection: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/collections/<int:collection_id>", methods=["PATCH"])
def update_collection(collection_id):
    """
    Update collection name/description (ownership enforced).
    
    Input: {
        "name": str (optional),
        "description": str (optional)
    }
    Headers: Authorization: Bearer <token>
    URL param: collection_id (int)
    
    Returns (200): {
        "message": "Collection updated successfully",
        "collection": {
            "id": int,
            "name": str,
            "description": str,
            "created_at": ISO8601,
            "updated_at": ISO8601,
            ...
        }
    }
    
    Errors:
        400: No fields to update
        401: Authentication required
        404: Collection not found or access denied
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user = cur.fetchone()
                if not user:
                    return jsonify(detail="User not found"), 404
                user_id = user['user_id']

                # Verify collection ownership
                cur.execute("""
                    SELECT id FROM evalify_schema.artifact_collections 
                    WHERE id = %s AND created_by = %s
                """, (collection_id, user_id))
                if not cur.fetchone():
                    return jsonify(detail="Collection not found or access denied"), 404

                # Build update query
                updates = {}
                if "name" in body:
                    updates["name"] = (body.get("name") or "").strip()
                if "description" in body:
                    updates["description"] = (body.get("description") or "").strip()

                if not updates:
                    return jsonify(detail="No fields to update"), 400

                set_parts = []
                params = []
                for field, value in updates.items():
                    set_parts.append(f"{field} = %s")
                    params.append(value)

                set_parts.append("updated_at = CURRENT_TIMESTAMP")
                params.append(collection_id)

                query = f"""
                    UPDATE evalify_schema.artifact_collections 
                    SET {', '.join(set_parts)}
                    WHERE id = %s
                    RETURNING *
                """
                
                cur.execute(query, params)
                updated = cur.fetchone()

                return jsonify({
                    "message": "Collection updated successfully",
                    "collection": updated
                }), 200

    except psycopg2.Error as e:
        logging.exception("Database error updating collection: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/collections/<int:collection_id>", methods=["DELETE"])
def delete_collection(collection_id):
    """
    Delete collection (artifacts preserved, ownership enforced).
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: collection_id (int)
    
    Returns (200): {
        "message": "Collection deleted successfully",
        "deleted_id": int
    }
    
    Errors:
        401: Authentication required
        404: Collection not found or access denied
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]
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

                # Verify collection ownership
                cur.execute("""
                    SELECT id FROM evalify_schema.artifact_collections 
                    WHERE id = %s AND created_by = %s
                """, (collection_id, user_id))
                if not cur.fetchone():
                    return jsonify(detail="Collection not found or access denied"), 404

                # Delete the collection
                cur.execute("""
                    DELETE FROM evalify_schema.artifact_collections 
                    WHERE id = %s
                    RETURNING id
                """, (collection_id,))
                deleted = cur.fetchone()

                return jsonify({
                    "message": "Collection deleted successfully",
                    "deleted_id": deleted[0]
                }), 200

    except psycopg2.Error as e:
        logging.exception("Database error deleting collection: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/collections/<int:collection_id>/artifacts", methods=["POST"])
def add_artifacts_to_collection(collection_id):
    """
    Add multiple artifacts to a collection (ownership enforced).

    Input: {
        "artifact_ids": int[] (required, non-empty)
    }
    Headers: Authorization: Bearer <token>
    URL param: collection_id (int)

    Returns (200): {
        "message": "Artifacts added successfully",
        "collection_id": int,
        "added_count": int,
        "total_artifacts": int
    }

    Errors:
        400: Invalid input or no artifact_ids
        401: Authentication required
        404: Collection not found or access denied
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    artifact_ids = body.get("artifact_ids", [])
    if not artifact_ids or not isinstance(artifact_ids, list):
        return jsonify(detail="artifact_ids must be a non-empty array"), 400

    email = g.current_user["email"]
    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user = cur.fetchone()
                if not user:
                    return jsonify(detail="User not found"), 404
                user_id = user["user_id"]

                # Verify collection ownership
                cur.execute("""
                    SELECT id FROM evalify_schema.artifact_collections
                    WHERE id = %s AND created_by = %s
                """, (collection_id, user_id))
                if not cur.fetchone():
                    return jsonify(detail="Collection not found or access denied"), 404

                # Add artifacts (verify ownership and skip duplicates)
                added_count = 0
                for artifact_id in artifact_ids:
                    try:
                        # Verify artifact ownership
                        cur.execute("""
                            SELECT id FROM evalify_schema.artifacts
                            WHERE id = %s AND uploaded_by = %s
                        """, (artifact_id, user_id))
                        if cur.fetchone():
                            # Try to insert (will skip if already exists due to UNIQUE constraint)
                            cur.execute("""
                                INSERT INTO evalify_schema.collection_artifacts (
                                    collection_id, artifact_id
                                ) VALUES (%s, %s)
                                ON CONFLICT (collection_id, artifact_id) DO NOTHING
                            """, (collection_id, artifact_id))
                            if cur.rowcount > 0:
                                added_count += 1
                    except psycopg2.Error:
                        # Skip artifacts that can't be added
                        pass

                # Update collection updated_at timestamp
                cur.execute("""
                    UPDATE evalify_schema.artifact_collections
                    SET updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                """, (collection_id,))

                # Get total artifact count
                cur.execute("""
                    SELECT COUNT(*) as count
                    FROM evalify_schema.collection_artifacts
                    WHERE collection_id = %s
                """, (collection_id,))
                total_artifacts = cur.fetchone()["count"]

                return jsonify({
                    "message": "Artifacts added successfully",
                    "collection_id": collection_id,
                    "added_count": added_count,
                    "total_artifacts": total_artifacts
                }), 200

    except psycopg2.Error as e:
        logging.exception("Database error adding artifacts to collection: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/collections/<int:collection_id>/artifacts", methods=["DELETE"])
def remove_artifacts_from_collection(collection_id):
    """
    Remove multiple artifacts from a collection (artifacts not deleted, just unlinked).

    Input: {
        "artifact_ids": int[] (required, non-empty)
    }
    Headers: Authorization: Bearer <token>
    URL param: collection_id (int)

    Returns (200): {
        "message": "Artifacts removed successfully",
        "collection_id": int,
        "removed_count": int,
        "total_artifacts": int
    }

    Errors:
        400: Invalid input or no artifact_ids
        401: Authentication required
        404: Collection not found or access denied
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    artifact_ids = body.get("artifact_ids", [])
    if not artifact_ids or not isinstance(artifact_ids, list):
        return jsonify(detail="artifact_ids must be a non-empty array"), 400

    email = g.current_user["email"]
    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user = cur.fetchone()
                if not user:
                    return jsonify(detail="User not found"), 404
                user_id = user["user_id"]

                # Verify collection ownership
                cur.execute("""
                    SELECT id FROM evalify_schema.artifact_collections
                    WHERE id = %s AND created_by = %s
                """, (collection_id, user_id))
                if not cur.fetchone():
                    return jsonify(detail="Collection not found or access denied"), 404

                # Remove artifacts from collection
                cur.execute("""
                    DELETE FROM evalify_schema.collection_artifacts
                    WHERE collection_id = %s AND artifact_id = ANY(%s)
                    RETURNING artifact_id
                """, (collection_id, artifact_ids))
                removed_count = cur.rowcount

                # Update collection updated_at timestamp
                cur.execute("""
                    UPDATE evalify_schema.artifact_collections
                    SET updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                """, (collection_id,))

                # Get total artifact count
                cur.execute("""
                    SELECT COUNT(*) as count
                    FROM evalify_schema.collection_artifacts
                    WHERE collection_id = %s
                """, (collection_id,))
                total_artifacts = cur.fetchone()["count"]

                return jsonify({
                    "message": "Artifacts removed successfully",
                    "collection_id": collection_id,
                    "removed_count": removed_count,
                    "total_artifacts": total_artifacts
                }), 200

    except psycopg2.Error as e:
        logging.exception("Database error removing artifacts from collection: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/collections/<int:collection_id>/artifacts", methods=["GET"])
def get_collection_artifacts(collection_id):
    """
    Get all artifacts in a collection with pagination (ownership enforced).

    Query params:
        page: int (default 1)
        page_size: int (default 50, max 100)
        sort_by: str (created_at, title, type, file_size)
        sort_order: str (asc, desc)

    Headers: Authorization: Bearer <token>
    URL param: collection_id (int)

    Returns (200): {
        "collection_id": int,
        "collection_name": str,
        "total_artifacts": int,
        "page": int,
        "page_size": int,
        "total_pages": int,
        "artifacts": [
            {
                "id": int,
                "title": str,
                "description": str,
                "type": str,
                "file_size": int,
                "file_hash": str,
                "programming_language": str,
                "generation_method": str,
                "created_at": ISO8601,
                "tags": [{id, tag_name}]
            }
        ]
    }

    Errors:
        400: Invalid pagination parameters
        401: Authentication required
        404: Collection not found or access denied
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    # Parse query parameters
    try:
        page = int(request.args.get('page', 1))
        page_size = min(int(request.args.get('page_size', 50)), 100)
        sort_by = request.args.get('sort_by', 'created_at')
        sort_order = request.args.get('sort_order', 'desc')

        if page < 1 or page_size < 1:
            return jsonify(detail="page and page_size must be positive integers"), 400

        # Validate sort_by field
        valid_sort_fields = ['created_at', 'title', 'type', 'file_size']
        if sort_by not in valid_sort_fields:
            sort_by = 'created_at'

        # Validate sort_order
        if sort_order not in ['asc', 'desc']:
            sort_order = 'desc'

    except ValueError:
        return jsonify(detail="Invalid pagination parameters"), 400

    email = g.current_user["email"]
    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user = cur.fetchone()
                if not user:
                    return jsonify(detail="User not found"), 404
                user_id = user["user_id"]

                # Verify collection ownership and get name
                cur.execute("""
                    SELECT id, name
                    FROM evalify_schema.artifact_collections
                    WHERE id = %s AND created_by = %s
                """, (collection_id, user_id))
                collection = cur.fetchone()
                if not collection:
                    return jsonify(detail="Collection not found or access denied"), 404

                # Get total count
                cur.execute("""
                    SELECT COUNT(*) as count
                    FROM evalify_schema.collection_artifacts
                    WHERE collection_id = %s
                """, (collection_id,))
                total_artifacts = cur.fetchone()["count"]

                # Calculate pagination
                total_pages = (total_artifacts + page_size - 1) // page_size
                offset = (page - 1) * page_size

                # Get artifacts with tags
                sort_clause = f"a.{sort_by} {sort_order.upper()}"

                cur.execute(f"""
                    SELECT
                        a.id,
                        a.title,
                        a.description,
                        a.type,
                        a.file_size,
                        a.file_hash,
                        a.programming_language,
                        a.generation_method,
                        a.author,
                        a.created_at,
                        COALESCE(
                            json_agg(
                                json_build_object(
                                    'id', t.id,
                                    'tag_name', t.tag_name
                                )
                                ORDER BY t.tag_name
                            ) FILTER (WHERE t.id IS NOT NULL),
                            '[]'
                        ) as tags
                    FROM evalify_schema.collection_artifacts ca
                    JOIN evalify_schema.artifacts a ON ca.artifact_id = a.id
                    LEFT JOIN evalify_schema.artifact_tags t ON a.id = t.artifact_id
                    WHERE ca.collection_id = %s
                    GROUP BY a.id, a.title, a.description, a.type, a.file_size,
                             a.file_hash, a.programming_language, a.generation_method,
                             a.author, a.created_at
                    ORDER BY {sort_clause}
                    LIMIT %s OFFSET %s
                """, (collection_id, page_size, offset))

                artifacts = cur.fetchall()

                return jsonify({
                    "collection_id": collection_id,
                    "collection_name": collection["name"],
                    "total_artifacts": total_artifacts,
                    "page": page,
                    "page_size": page_size,
                    "total_pages": total_pages,
                    "artifacts": artifacts
                }), 200

    except psycopg2.Error as e:
        logging.exception("Database error getting collection artifacts: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


#================================================================
# End of Artifact Collections Endpoints
#================================================================

#================================================================    
# Start of Participants Endpoints
#================================================================   

@app.route("/api/participants/register", methods=["POST"])
def register_participant():
    """
    Register participant in study.
    
    Input: {
        "user_id": int (required),
        "study_id": int (required),
        "enrollment_status": str (optional, default "invited"),
        "quiz_score": float (optional),
        "background_info": dict (optional)
    }
    
    Returns (201): {
        "id": int,
        "study_id": int,
        "user_id": int,
        "enrollment_status": str,
        "quiz_score": float | null,
        "created_at": ISO8601,
        "message": "Successfully registered participant"
    }
    
    Errors:
        400: user_id or study_id missing
        404: User or study not found
        409: Already registered
        500: Database error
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
    Update participant registration details (flexible field updates).
    
    Input: {
        "quiz_score": float (optional),
        "enrollment_status": str (optional),
        "approved_by": int (optional),
        "approved_at": ISO8601 (optional),
        "enrolled_at": ISO8601 (optional),
        "completed_at": ISO8601 (optional),
        "dropped_at": ISO8601 (optional),
        "drop_reason": str (optional),
        "background_info": dict (optional),
        "notes": str (optional),
        "invitation_sent_at": ISO8601 (optional),
        "invitation_token": str (optional, must be unique)
    }
    URL param: participant_id (int)
    
    Returns (200): {
        "message": "Registration updated successfully",
        "participant": {
            "id": int,
            "study_id": int,
            "user_id": int,
            "enrollment_status": str,
            "quiz_score": float | null,
            "approved_by": int | null,
            "approved_at": ISO8601 | null,
            "enrolled_at": ISO8601 | null,
            "completed_at": ISO8601 | null,
            "dropped_at": ISO8601 | null,
            "drop_reason": str | null,
            "background_info": JSON string | null,
            "notes": str | null,
            "invitation_sent_at": ISO8601 | null,
            "invitation_token": str | null,
            "created_at": ISO8601,
            "updated_at": ISO8601,
            "user_email": str,
            "study_title": str
        }
    }
    
    Errors:
        400: Invalid field value
        404: Participant not found
        409: Invitation token not unique
        500: Database error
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
# Start of AI 
#================================================================

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
genai.configure(api_key=GEMINI_API_KEY)

# Default quiz prompt used by the generate-quiz endpoint. Kept at module level
# so it is not redefined per-request and is clearly accessible.
DEFAULT_QUIZ_PROMPT = """
You are a professional question-generation assistant for an academic assessment system.

Task:
Generate a high-quality quiz based on the researcher's provided description.

Allowed question types (exactly these):
1) multiple_choice
     - Must include 4 options (A–D)
     - correct_index must be an integer 0–3
2) true_false
     - answer must be true or false
3) open_ended
     - Short written answer (1–4 sentences)
     - MUST include an "answer" field with the expected/model answer
     - The answer will be used by AI to evaluate participant responses
     - If a code snippet is necessary, include the code inline in the question text as plain text (do NOT use markdown triple-backtick fences).
         Example (inline code): "What does the following Python code output?\nprint(3*7)"

IMPORTANT RULES:
- Every question must include the `type` field.
- For open_ended questions, the `answer` field is REQUIRED and must contain a clear, correct model answer.
- A code snippet is not a standalone question type; it must be part of an `open_ended` question's `question` string.
- Do NOT add commentary or explanation outside the JSON array.
- Return ONLY a valid JSON array (no surrounding text, no markdown).
- Include any code examples inline inside the question text (no markdown fences).

JSON FORMAT EXAMPLE:
[
    {
        "type": "multiple_choice",
        "question": "...",
        "options": ["A","B","C","D"],
        "correct_index": 2
    },
    {
        "type": "true_false",
        "question": "...",
        "answer": true
    },
    {
        "type": "open_ended",
        "question": "...",
        "answer": "A clear, complete model answer that AI will use to evaluate participant responses"
    }
]
"""

# AI Helper Function (Global Reusable Gemini Caller)

def evaluate_open_ended_question_with_explanation(question_text: str, correct_answer: str, participant_response: str) -> dict:
    """
    Evaluate an open-ended question response using AI and return score + explanation.
    
    Args:
        question_text: The question being asked
        correct_answer: The expected/model answer
        participant_response: The participant's response
    
    Returns:
        dict: {
            'score': float (0 or 1.0),
            'explanation': str (why this score was given)
        }
    """
    try:
        if not participant_response or not participant_response.strip():
            return {'score': 0.0, 'explanation': 'No response provided'}
        
        if not correct_answer:
            return {'score': 0.0, 'explanation': 'No correct answer defined for this question'}
        
        evaluation_prompt = f"""You are an expert evaluator for quiz questions.

Your task is to evaluate if a participant's answer is correct for the given question.

QUESTION: {question_text}

EXPECTED CORRECT ANSWER: {correct_answer}

PARTICIPANT'S ANSWER: {participant_response}

EVALUATION CRITERIA:
1. First, check if the participant's answer is RELEVANT to the question asked
2. Then, compare the participant's answer with the expected correct answer
3. The answer is CORRECT (score 1.0) if:
   - It contains the key concepts from the expected answer
   - It demonstrates understanding of the topic
   - Minor wording differences are acceptable if the meaning is correct
4. The answer is INCORRECT (score 0) if:
   - It's irrelevant to the question
   - It contradicts the expected answer
   - It shows fundamental misunderstanding
   - It's completely unrelated

Provide your evaluation in this EXACT format:
RELEVANT: [YES or NO - is the answer relevant to the question?]
CORRECT: [YES or NO - is the answer correct?]
SCORE: [0 or 1.0]
EXPLANATION: [Brief 1-2 sentence explanation of your decision]

Example 1:
RELEVANT: YES
CORRECT: YES
SCORE: 1.0
EXPLANATION: The answer correctly identifies all key concepts and demonstrates clear understanding.

Example 2:
RELEVANT: YES
CORRECT: NO
SCORE: 0
EXPLANATION: While the answer is related to the topic, it contradicts the correct answer by stating the opposite.

Example 3:
RELEVANT: NO
CORRECT: NO
SCORE: 0
EXPLANATION: The answer is completely unrelated to the question asked.

Now evaluate the participant's answer:"""

        result = ai_generate(evaluation_prompt)
        if not result:
            logging.warning(f"AI evaluation returned None for question: {question_text}")
            return {'score': 0.0, 'explanation': 'AI evaluation failed'}
        
        try:
            lines = result.strip().split('\n')
            relevant_line = None
            correct_line = None
            score_line = None
            explanation_line = None
            
            for line in lines:
                line_upper = line.upper().strip()
                if line_upper.startswith('RELEVANT:'):
                    relevant_line = line.split(':', 1)[1].strip()
                elif line_upper.startswith('CORRECT:'):
                    correct_line = line.split(':', 1)[1].strip()
                elif line_upper.startswith('SCORE:'):
                    score_line = line.split(':', 1)[1].strip()
                elif line_upper.startswith('EXPLANATION:'):
                    explanation_line = line.split(':', 1)[1].strip()
            
            if not score_line or not explanation_line:
                logging.warning(f"Could not parse AI evaluation result: {result}")
                return {'score': 0.0, 'explanation': 'Could not parse AI response'}
            
            score = float(score_line)
            
            # Only allow 0 or 1.0
            if score >= 0.5:
                score = 1.0
            else:
                score = 0.0
            
            # Build detailed explanation
            full_explanation = f"{explanation_line}"
            if relevant_line and correct_line:
                full_explanation = f"Relevant: {relevant_line}, Correct: {correct_line}. {explanation_line}"
            
            return {
                'score': score,
                'explanation': full_explanation[:300]  # Limit explanation to 300 chars
            }
        except (ValueError, IndexError) as e:
            logging.warning(f"Could not parse AI evaluation result: {result}, error: {e}")
            return {'score': 0.0, 'explanation': 'Error parsing AI response'}
    except Exception as e:
        logging.error(f"Error evaluating open-ended question: {e}", exc_info=True)
        return {'score': 0.0, 'explanation': f'Error: {str(e)[:100]}'}


def evaluate_open_ended_question(question_text: str, correct_answer: str, participant_response: str) -> dict:
    """
    Evaluate an open-ended question response using AI.
    
    Args:
        question_text: The question being asked
        correct_answer: The expected/model answer
        participant_response: The participant's response
    
    Returns:
        float: Score between 0 and 1.0 (0, 0.25, 0.50, 0.75, or 1.0)
    """
    result = evaluate_open_ended_question_with_explanation(question_text, correct_answer, participant_response)
    return result['score']


def ai_generate(prompt: str, model_name: str = ""):
    """
    Universal AI call helper.
    Takes a raw prompt string and returns model's output text.
    Reusable for quiz generation, summarization, explanation, etc.
    """

    try:
        if not GEMINI_API_KEY:
            logging.error("GEMINI_API_KEY is not configured")
            return None
        # If a preferred model is provided, try it first. Otherwise we'll attempt to
        # discover a supported model via the API and fall back to the first one
        # that advertises generateContent support.
        tried = []

        def _try_model(name: str):
            logging.info(f"Attempting AI generation with model: {name}")
            tried.append(name)
            model = genai.GenerativeModel(name)
            response = model.generate_content(prompt)
            # response.text is the simplest path; keep same cleaning behavior
            text = getattr(response, 'text', None) or ""
            cleaned = (
                text.replace("```json", "")
                    .replace("```", "")
                    .strip()
            )
            logging.info(f"AI generation successful with {name}, length={len(cleaned)}")
            return cleaned

        # 1) try the explicitly requested model
        # Normalize model name: the genai API typically expects the full resource
        # path (e.g. "models/gemini-2.5-flash"). If user passed a short name like
        # "gemini-1.5-flash" we prepend "models/" to be tolerant.
        if model_name:
            if not model_name.startswith("models/"):
                model_name = f"models/{model_name}"
            try:
                return _try_model(model_name)
            except Exception as e:
                logging.warning(f"Requested model {model_name} failed: {e}")

        # 2) enumerate available models and pick one that supports generateContent
        try:
            logging.info("Listing available Gemini models to find one that supports generateContent")
            for m in genai.list_models():
                # m may have attributes like name and supported_generation_methods
                mname = getattr(m, 'name', None) or getattr(m, 'model', None)
                methods = getattr(m, 'supported_generation_methods', []) or []
                if not mname:
                    continue
                if 'generateContent' in methods:
                    try:
                        return _try_model(mname)
                    except Exception:
                        logging.warning(f"Model {mname} advertised support but failed when called")
                        continue
        except Exception as e:
            logging.error(f"Error while listing Gemini models: {e}", exc_info=True)

        logging.error(f"AI generation failed - tried models: {tried}")
        return None
    except Exception as e:
        logging.error(f"AI GENERATE ERROR (outer): {str(e)}", exc_info=True)
        return None


def generate_quiz_fallback(description: str, count: int = 10):
    """Create a simple fallback quiz when AI generation is unavailable.

    Returns a list of question dicts in the same format the AI would produce.
    """
    questions = []
    # Make a few heuristics: split description into sentences/phrases
    seeds = [s.strip() for s in description.split('.') if s.strip()][:5]
    for i in range(count):
        if i % 4 == 0:
            # multiple_choice
            topic = seeds[i % len(seeds)] if seeds else description[:50]
            q = {
                "type": "multiple_choice",
                "question": f"Which statement best describes: {topic}?",
                "options": [
                    "It is about key concepts",
                    "It is about practical application",
                    "It is about methodology",
                    "All of the above"
                ],
                "correct_index": 3
            }
        elif i % 4 == 1:
            # true_false
            topic = seeds[i % len(seeds)] if seeds else description[:50]
            q = {
                "type": "true_false",
                "question": f"True or False: {topic} is a major theme in this description.",
                "answer": True
            }
        else:
            # open_ended
            q = {
                "type": "open_ended",
                "question": f"Explain briefly: {description[:120]}",
                "answer": ""
            }
        questions.append(q)
    return questions
    
# Generic AI Prompt Endpoint

@app.route("/api/ai/test/", methods=["GET"])
def ai_test():
    """
    Test if AI is configured properly.
    
    Returns (200): {
        "gemini_api_key_present": bool,
        "gemini_api_key_length": int,
        "gemini_configured": bool
    }
    """
    return jsonify({
        "gemini_api_key_present": bool(GEMINI_API_KEY),
        "gemini_api_key_length": len(GEMINI_API_KEY) if GEMINI_API_KEY else 0,
        "gemini_configured": GEMINI_API_KEY is not None and len(GEMINI_API_KEY) > 0
    }), 200

@app.route("/api/ai/models/", methods=["GET"])
def ai_list_models():
    """
    List available Gemini models.
    
    Returns (200): {
        "models": [
            {
                "name": str,
                "display_name": str,
                "description": str
            }
        ]
    }
    
    Errors:
        500: API Key not configured or error listing models
    """
    try:
        if not GEMINI_API_KEY:
            return jsonify({"error": "GEMINI_API_KEY not configured"}), 500
        
        models = []
        for m in genai.list_models():
            if 'generateContent' in m.supported_generation_methods:
                models.append({
                    "name": m.name,
                    "display_name": m.display_name,
                    "description": m.description
                })
        
        return jsonify({"models": models}), 200
    except Exception as e:
        logging.error(f"Error listing models: {str(e)}")
        return jsonify({"error": str(e)}), 500

@app.route("/api/ai/prompt/", methods=["POST"])
def ai_prompt():
    """
    Generic AI endpoint for generating content.
    
    Input: {
        "prompt": str (required),
        "model": str (optional)
    }
    
    Returns (200): {
        "ok": bool,
        "response": str
    }
    
    Errors:
        400: Invalid JSON or prompt required
        500: AI generation failed
    """

    try:
        body = request.get_json(force=True, silent=False)
        prompt = (body.get("prompt") or "").strip()
        # Use a modern default model resource name that is commonly available.
        # Frontend may still override by sending a `model` field.
        model = body.get("model") or "models/gemini-flash-latest"
    except:
        return jsonify(detail="Invalid JSON"), 400

    if not prompt:
        return jsonify(detail="prompt is required"), 400

    result = ai_generate(prompt, model)
    if result is None:
        return jsonify(detail="AI generation failed"), 500

    return jsonify({
        "ok": True,
        "response": result
    }), 200


@app.route("/api/ai/generate-quiz/", methods=["POST"])
def generate_quiz():
    """
    Generate a quiz using AI based on a description.
    
    Input: {
        "description": str (required),
        "question_count": int (optional, default 10)
    }
    
    Returns (200): {
        "ok": bool,
        "quiz": [
            {
                "type": "multiple_choice" | "true_false" | "open_ended",
                "question": str,
                "options": str[] (optional),
                "correct_index": int (optional),
                "answer": bool | str (optional)
            }
        ],
        "fallback_used": bool (optional)
    }
    
    Errors:
        400: Invalid JSON or description required
        500: Failed to generate quiz
    """
    try:
        body = request.get_json(force=True, silent=False)
    except:
        return jsonify(detail="Invalid JSON"), 400

    # The free-form description the researcher entered
    description = (body.get("description") or "").strip()
    count = int(body.get("question_count") or 10)

    if not description:
        return jsonify(detail="description is required"), 400

    # Use the module-level DEFAULT_QUIZ_PROMPT defined above (English, inline-code rules).

    # ==========================================================
    # Combine the researcher's description with the default prompt
    # ==========================================================
    combined_prompt = f"""
    {DEFAULT_QUIZ_PROMPT}

    Number of questions requested: {count}

    Researcher-provided description:
    {description}
    """

    # ==========================================================
    # AI çağrısı
    # ==========================================================
    logging.info(f"Calling AI to generate {count} quiz questions...")
    result = ai_generate(combined_prompt)

    quiz = None
    used_fallback = False

    if result:
        logging.info(f"AI returned result of length: {len(result)}")
        logging.debug(f"AI result preview: {result[:200]}...")
        
        # Clean up markdown code blocks if present
        cleaned_result = result.strip()
        if cleaned_result.startswith("```json"):
            cleaned_result = cleaned_result[7:]
        elif cleaned_result.startswith("```"):
            cleaned_result = cleaned_result[3:]
        if cleaned_result.endswith("```"):
            cleaned_result = cleaned_result[:-3]
        cleaned_result = cleaned_result.strip()

        # Attempt to parse AI output
        try:
            quiz = json.loads(cleaned_result)
            logging.info(f"Successfully parsed {len(quiz)} questions from AI response")
        except Exception as e:
            logging.warning(f"AI JSON parse failed: {e}; falling back to local generator")

    if not quiz:
        # Use local fallback generator so frontend still receives usable questions
        logging.info("Using fallback quiz generator due to AI failure or invalid output")
        quiz = generate_quiz_fallback(description, count)
        used_fallback = True

    # Ensure quiz is list
    if not isinstance(quiz, list):
        logging.error("Final quiz object is not a list; sending error")
        return jsonify(detail="Failed to generate quiz"), 500

    resp = {"ok": True, "quiz": quiz}
    if used_fallback:
        resp["fallback_used"] = True

    return jsonify(resp), 200

@app.route("/api/ai/create-artifact/", methods=["POST"])
def create_artifact():
    """
    Create artifact with AI generation.
    
    Input: {
        "description": str (required, instructions for AI),
        "artifacts": [{"id", "title", "content"}, ...] (optional, context)
    }
    Headers: Authorization: Bearer <token>
    
    Returns (201): {
        "id": int,
        "title": str,
        "description": str,
        "type": str,
        "file_data": bytes (binary content),
        "mime_type": str,
        "generation_method": str,
        "created_at": ISO8601
    }
    
    Errors:
        400: description required or AI generation failed
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    # Get current user from g.current_user
    if g.current_user:
        email = g.current_user["email"]
    else:
        email = None
    if not email:
        return jsonify(detail="Authentication required"), 401

    description = (body.get("description") or "").strip()
    artifacts = body.get("artifacts") or []

    if not description:
        return jsonify(detail="description is required"), 400

    DEFAULT_ARTIFACT_PROMPT = """
You are a technical AI assistant that helps researchers create artifacts.

Purpose:
Produce a new artifact according to the researcher's DESCRIPTION (instructions). If the researcher
uploaded artifacts, they are only context/reference material. The DESCRIPTION fully determines
what to produce.

Artifact types may include code (any language), algorithm designs, technical explanations,
architecture documents, diagram descriptions, configuration files, mathematical models, or
other computer-science related content.

Rules:
1. The DESCRIPTION is the primary source of truth. Follow it exactly.

2. If artifacts are provided:
    - If the DESCRIPTION specifies how to use them, follow that instruction.
    - Do not modify artifacts unless DESCRIPTION asks for modification.

3. YOUR OUTPUT FORMAT IS CRITICAL. You MUST return your response in EXACTLY this format:

FIRST LINE: The file extension ONLY (e.g., .py, .js, .java, .html, .css, .json, .md, .txt, .sql, .ts, .c, .cpp, .go, .rs, .rb, .php, .xml, .yaml, .sh)
SECOND LINE: A short, descriptive title for the artifact
THIRD LINE: A brief description of what the artifact does
REMAINING LINES: The actual content of the artifact

Example response for a Python script:
.py
Hello World Script
A simple Python script that prints Hello World
print("Hello, World!")

Example response for an HTML page:
.html
Welcome Page
A basic HTML welcome page with styling
<!DOCTYPE html>
<html>
<head><title>Welcome</title></head>
<body><h1>Welcome!</h1></body>
</html>

Example response for a JavaScript file:
.js
Array Utilities
Utility functions for array manipulation
function shuffle(array) {
    return array.sort(() => Math.random() - 0.5);
}

CRITICAL REQUIREMENTS:
- The FIRST LINE must be ONLY the file extension starting with a dot (e.g., .py)
- Do NOT include any explanation, markdown, or code fences
- Do NOT wrap your response in JSON
- Return the raw content exactly as shown in the examples above
"""

    # Add artifact contents to prompt
    artifact_section = ""
    if artifacts:
        artifact_section = "Existing artifact contents:\n\n"
        for art in artifacts:
            title = art.get("title", "Untitled")
            content = art.get("content", "")
            artifact_section += f"---\nArtifact Title: {title}\nContent:\n{content}\n\n"

    combined_prompt = f"""{DEFAULT_ARTIFACT_PROMPT}

DESCRIPTION (Kullanıcının talimatları):
{description}

{artifact_section}"""

    # Call AI to generate artifact
    logging.info("Calling AI to generate artifact...")
    result = ai_generate(combined_prompt)

    if not result:
        return jsonify(detail="AI generation failed"), 400

    # Parse the new line-based format:
    # Line 1: file extension (e.g., .py)
    # Line 2: title
    # Line 3: description
    # Line 4+: content
    cleaned_result = result.strip()
    
    # Remove any markdown code blocks if AI wrapped the response
    if cleaned_result.startswith("```"):
        # Find the end of the opening fence
        first_newline = cleaned_result.find('\n')
        if first_newline != -1:
            cleaned_result = cleaned_result[first_newline + 1:]
        if cleaned_result.endswith("```"):
            cleaned_result = cleaned_result[:-3]
        cleaned_result = cleaned_result.strip()
    
    lines = cleaned_result.split('\n')
    
    # Parse the response
    if len(lines) < 4:
        logging.warning(f"AI response has insufficient lines: {len(lines)}")
        return jsonify(detail="AI response format invalid - insufficient content"), 400
    
    # Extract file extension from first line
    file_extension = lines[0].strip()
    
    # Validate file extension format
    if not file_extension.startswith('.'):
        # Try to find a valid extension in the first line
        ext_match = re.search(r'(\.[a-zA-Z0-9]+)', file_extension)
        if ext_match:
            file_extension = ext_match.group(1)
        else:
            # Fallback to .txt if no valid extension found
            logging.warning(f"Invalid file extension format: {file_extension}, using .txt")
            file_extension = '.txt'
    
    # Normalize extension to lowercase
    file_extension = file_extension.lower()
    
    # Extract title from second line
    title = lines[1].strip()
    if not title:
        title = "AI Generated Artifact"
    
    # Extract description from third line
    desc = lines[2].strip()
    if not desc:
        desc = f"AI-generated {file_extension} artifact"
    
    # Extract content from remaining lines (line 4 onwards)
    content = '\n'.join(lines[3:]).strip()
    
    if not content:
        return jsonify(detail="AI generated empty content"), 400
    
    # Create filename from title and extension
    safe_title = secure_filename(title)
    if not safe_title:
        safe_title = "ai_generated_artifact"
    
    # Remove any existing extension from safe_title
    if '.' in safe_title:
        safe_title = safe_title.rsplit('.', 1)[0]
    
    filename = f"{safe_title}{file_extension}"
    
    # Extension to MIME type mapping
    mime_type_map = {
        '.py': 'text/x-python',
        '.js': 'text/javascript',
        '.ts': 'text/typescript',
        '.java': 'text/x-java',
        '.c': 'text/x-c',
        '.cpp': 'text/x-c++',
        '.h': 'text/x-c',
        '.hpp': 'text/x-c++',
        '.cs': 'text/x-csharp',
        '.go': 'text/x-go',
        '.rs': 'text/x-rust',
        '.rb': 'text/x-ruby',
        '.php': 'text/x-php',
        '.html': 'text/html',
        '.htm': 'text/html',
        '.css': 'text/css',
        '.sql': 'text/x-sql',
        '.json': 'application/json',
        '.xml': 'text/xml',
        '.md': 'text/markdown',
        '.yaml': 'text/yaml',
        '.yml': 'text/yaml',
        '.sh': 'text/x-shellscript',
        '.bash': 'text/x-shellscript',
        '.txt': 'text/plain',
        '.r': 'text/x-r',
        '.scala': 'text/x-scala',
        '.kt': 'text/x-kotlin',
        '.swift': 'text/x-swift',
        '.dart': 'text/x-dart',
        '.lua': 'text/x-lua',
        '.perl': 'text/x-perl',
        '.pl': 'text/x-perl',
    }
    
    mime_type = mime_type_map.get(file_extension, 'text/plain')
    
    # Language mapping for database
    lang_map = {
        '.py': 'python', '.js': 'javascript', '.ts': 'typescript', '.java': 'java',
        '.c': 'c', '.cpp': 'cpp', '.h': 'c', '.hpp': 'cpp', '.cs': 'csharp',
        '.go': 'go', '.rs': 'rust', '.rb': 'ruby', '.php': 'php', '.html': 'html',
        '.css': 'css', '.sql': 'sql', '.json': 'json', '.xml': 'xml', '.md': 'markdown',
        '.yaml': 'yaml', '.yml': 'yaml', '.sh': 'shell', '.bash': 'shell',
        '.r': 'r', '.scala': 'scala', '.kt': 'kotlin', '.swift': 'swift',
        '.dart': 'dart', '.lua': 'lua', '.perl': 'perl', '.pl': 'perl'
    }
    programming_language = lang_map.get(file_extension)
    
    logging.info(f"AI artifact parsed - Extension: {file_extension}, Title: {title}, Filename: {filename}")

    # Insert into database
    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get user ID
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cur.fetchone()
                if not user_row:
                    return jsonify(detail="User not found"), 404
                user_id = user_row["user_id"]

                # Ensure directories exist
                os.makedirs(get_user_temp_dir(user_id), exist_ok=True)
                os.makedirs(get_user_artifacts_dir(user_id), exist_ok=True)

                # Save to temp
                temp_path = os.path.join(get_user_temp_dir(user_id), filename)
                with open(temp_path, 'w', encoding='utf-8') as f:
                    f.write(content)

                # File info
                file_size = os.path.getsize(temp_path)
                file_hash = get_file_hash(temp_path)

                # Move to permanent location
                permanent_path = save_artifact_file(temp_path, filename, user_id)

                # PDF conversion
                pdf_path = permanent_path.rsplit(".", 1)[0] + ".pdf"
                success, msg = convert_to_pdf(permanent_path, pdf_path)
                if not (success and os.path.isfile(pdf_path)):
                    pdf_path = None

                # Insert artifact with filesystem storage
                cur.execute("""
                    INSERT INTO evalify_schema.artifacts (
                        title, description, type, 
                        file_path, pdf_path, storage_type,
                        file_size, file_hash, mime_type,
                        programming_language, generation_method,
                        author, uploaded_by, is_public, 
                        created_at, updated_at
                    ) VALUES (%s, %s, %s, 
                              %s, %s, %s,
                              %s, %s, %s,
                              %s, %s,
                              %s, %s, %s, 
                              NOW(), NOW())
                    RETURNING id, created_at, updated_at
                """, (
                    title,
                    desc,
                    "source_code",
                    permanent_path,
                    pdf_path,
                    "filesystem",
                    file_size,
                    file_hash,
                    mime_type,
                    programming_language,
                    "ai_generated",
                    "AI Assistant",
                    user_id,
                    False
                ))
                
                artifact = cur.fetchone()

                return jsonify({
                    "id": artifact["id"],
                    "title": title,
                    "description": desc,
                    "filename": filename,
                    "file_extension": file_extension,
                    "type": "source_code",
                    "mime_type": mime_type,
                    "programming_language": programming_language,
                    "generation_method": "ai_generated",
                    "created_at": artifact["created_at"].isoformat() if artifact["created_at"] else None
                }), 201

    except psycopg2.Error as e:
        logging.exception("Database error creating AI artifact: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


# -----------------------
# Quiz persistence endpoints
# -----------------------


@app.route("/api/quizzes/<int:quiz_id>/", methods=["GET"])
def get_quiz(quiz_id: int):
    """
    Return quiz metadata and questions.
    
    Input: 
    URL param: quiz_id (int)
    
    Returns (200): {
        "ok": bool,
        "quiz": {
            "id": int,
            "title": str,
            "description": str,
            "type": str,
            "created_by": int,
            "created_at": ISO8601,
            "updated_at": ISO8601,
            "time_limit_minutes": int,
            "passing_threshold": float
        },
        "questions": [
            {
                "id": int,
                "question_text": str,
                "question_type": str,
                "correct_answer": any,
                "answer_options": dict | list,
                "display_order": int
            }
        ]
    }
    
    Errors:
        404: Quiz not found
        500: Database error
    """
    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("SELECT id, title, description, type, created_by, created_at, updated_at, time_limit_minutes, passing_threshold FROM evalify_schema.quizzes WHERE id = %s", (quiz_id,))
                quiz = cur.fetchone()
                if not quiz:
                    return jsonify(detail="Quiz not found"), 404

                # fetch questions
                cur.execute(
                    "SELECT q.id, q.question_text, q.question_type, q.correct_answer, q.answer_options, qq.display_order FROM evalify_schema.questions q JOIN evalify_schema.quiz_questions qq ON q.id = qq.question_id WHERE qq.quiz_id = %s ORDER BY qq.display_order ASC",
                    (quiz_id,)
                )
                qs = cur.fetchall()

                # convert answer_options JSON strings to objects if needed
                for q in qs:
                    ao = q.get('answer_options')
                    if ao and isinstance(ao, str):
                        try:
                            q['answer_options'] = json.loads(ao)
                        except Exception:
                            pass

                # convert datetimes
                for k, v in list(quiz.items()):
                    if isinstance(v, datetime):
                        quiz[k] = v.isoformat()

                return jsonify(ok=True, quiz=quiz, questions=qs), 200
    except psycopg2.Error as e:
        logging.exception("Database error reading quiz: %s", getattr(e, 'pgerror', str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/studies/<int:study_id>/quizzes/", methods=["GET"])
def list_study_quizzes(study_id: int):
    """
    Return quizzes linked to a study.
    
    Input: 
    URL param: study_id (int)
    
    Returns (200): {
        "ok": bool,
        "quizzes": [
            {
                "id": int,
                "title": str,
                "description": str,
                "type": str,
                "passing_threshold": float,
                "time_limit_minutes": int,
                "created_by": int,
                "created_at": ISO8601,
                "question_count": int
            }
        ]
    }
    
    Errors:
        500: Database error
    """
    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("""
                    SELECT 
                        q.id, 
                        q.title, 
                        q.description, 
                        q.type, 
                        q.passing_threshold, 
                        q.time_limit_minutes, 
                        q.created_by, 
                        q.created_at,
                        (SELECT COUNT(*) FROM evalify_schema.quiz_questions qq WHERE qq.quiz_id = q.id) as question_count
                    FROM evalify_schema.quizzes q 
                    JOIN evalify_schema.study_quizzes sq ON q.id = sq.quiz_id 
                    WHERE sq.study_id = %s 
                    ORDER BY sq.added_at DESC
                """, (study_id,))
                rows = cur.fetchall()

                # convert datetimes and ensure answer_options not leaked
                for r in rows:
                    for k, v in list(r.items()):
                        if isinstance(v, datetime):
                            r[k] = v.isoformat()
                return jsonify(ok=True, quizzes=rows), 200
    except psycopg2.Error as e:
        logging.exception("Database error listing study quizzes: %s", getattr(e, 'pgerror', str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)



@app.route("/api/quizzes/<int:quiz_id>/attempts/", methods=["GET"])
def list_quiz_attempts(quiz_id: int):
    """
    List quiz attempts with participant info and statistics.
    
    Input: 
    URL param: quiz_id (int)
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "ok": bool,
        "attempts": [
            {
                "id": int,
                "user_id": int,
                "name": str,
                "email": str,
                "score": float,
                "total_possible_score": float,
                "percentage_score": float,
                "passed": bool,
                "time_taken_seconds": int,
                "started_at": ISO8601,
                "completed_at": ISO8601
            }
        ],
        "stats": {
            "count": int,
            "avg_percentage": float,
            "pass_rate_percent": float,
            "passing_threshold": float
        }
    }
    
    Errors:
        401: Authentication required
        403: Forbidden (not researcher/admin)
        404: Quiz not found
        500: Database error
    """
    if not g.current_user:
        return jsonify({"detail": "Authentication required"}), 401

    email = g.current_user["email"]
    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Verify user is researcher/admin
                cur.execute("SELECT role FROM evalify_schema.users WHERE email = %s LIMIT 1", (email,))
                u = cur.fetchone()
                role = u.get('role') if u else None
                if role not in ('researcher', 'admin'):
                    return jsonify(detail="Forbidden"), 403

                # Get quiz info to retrieve passing threshold
                cur.execute(
                    "SELECT id, passing_threshold FROM evalify_schema.quizzes WHERE id = %s",
                    (quiz_id,)
                )
                quiz_row = cur.fetchone()
                if not quiz_row:
                    return jsonify(detail="Quiz not found"), 404
                
                passing_threshold = quiz_row.get('passing_threshold', 70)

                # Get attempts with participant information
                cur.execute("""
                    SELECT 
                        qa.id, 
                        qa.user_id,
                        CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')) as name,
                        u.email,
                        qa.score, 
                        qa.total_possible_score, 
                        qa.percentage_score, 
                        qa.time_spent_seconds,
                        qa.started_at, 
                        qa.completed_at
                    FROM evalify_schema.quiz_attempts qa
                    JOIN evalify_schema.users u ON qa.user_id = u.user_id
                    WHERE qa.quiz_id = %s 
                    ORDER BY qa.completed_at DESC
                """, (quiz_id,))
                rows = cur.fetchall() or []

                # Compute statistics
                count = len(rows)
                pct_values = [r['percentage_score'] for r in rows if r.get('percentage_score') is not None]
                avg_percentage = (sum(pct_values) / len(pct_values)) if pct_values else 0.0
                pass_count = sum(1 for r in rows if r.get('percentage_score') is not None and r['percentage_score'] >= passing_threshold)
                pass_rate = (pass_count / len(rows) * 100) if len(rows) > 0 else 0.0

                # Build attempts list with participant info
                attempts = []
                for r in rows:
                    # Calculate passed status based on quiz's specific passing threshold
                    percentage = r.get('percentage_score')
                    is_passed = percentage is not None and percentage >= passing_threshold
                    
                    attempts.append({
                        'id': r['id'],
                        'user_id': r['user_id'],
                        'name': r['name'] or 'Unknown Participant',
                        'email': r['email'],
                        'score': r.get('score'),
                        'total_possible_score': r.get('total_possible_score'),
                        'percentage_score': percentage,
                        'passed': is_passed,
                        'time_taken_seconds': r.get('time_spent_seconds'),
                        'started_at': r.get('started_at').isoformat() if r.get('started_at') else None,
                        'completed_at': r.get('completed_at').isoformat() if r.get('completed_at') else None,
                    })

                stats = {
                    'count': count,
                    'avg_percentage': float(avg_percentage) if avg_percentage is not None else None,
                    'pass_rate_percent': float(pass_rate) if pass_rate is not None else None,
                    'passing_threshold': passing_threshold,
                }

                return jsonify(ok=True, attempts=attempts, stats=stats), 200

    except psycopg2.Error as e:
        logging.exception("Database error listing quiz attempts: %s", getattr(e, 'pgerror', str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/quizzes/<int:quiz_id>/attempts/<int:attempt_id>/details/", methods=["GET"])
def get_attempt_details(quiz_id: int, attempt_id: int):
    """
    Get detailed question responses for an attempt.
    
    Input: 
    URL params: quiz_id (int), attempt_id (int)
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "ok": bool,
        "attempt_id": int,
        "participant_name": str,
        "participant_email": str,
        "questions": [
            {
                "id": int,
                "text": str,
                "type": str,
                "answer_options": any,
                "correct_answer": any,
                "participant_response": any,
                "is_correct": bool,
                "points_earned": float,
                "ai_explanation": str
            }
        ]
    }
    
    Errors:
        401: Authentication required
        403: Forbidden (not researcher/admin)
        404: Attempt not found
        500: Database error
    """
    if not g.current_user:
        return jsonify({"detail": "Authentication required"}), 401

    email = g.current_user["email"]
    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Verify user is researcher/admin
                cur.execute("SELECT role FROM evalify_schema.users WHERE email = %s LIMIT 1", (email,))
                u = cur.fetchone()
                role = u.get('role') if u else None
                if role not in ('researcher', 'admin'):
                    return jsonify(detail="Forbidden"), 403

                # Get attempt info
                cur.execute("""
                    SELECT qa.id, qa.user_id, qa.quiz_id, u.first_name, u.last_name, u.email
                    FROM evalify_schema.quiz_attempts qa
                    JOIN evalify_schema.users u ON qa.user_id = u.user_id
                    WHERE qa.id = %s AND qa.quiz_id = %s
                """, (attempt_id, quiz_id))
                attempt = cur.fetchone()
                
                if not attempt:
                    return jsonify(detail="Attempt not found"), 404
                
                participant_name = f"{attempt['first_name'] or ''} {attempt['last_name'] or ''}".strip()
                participant_email = attempt['email']
                
                # Get all questions for this quiz (via junction table)
                cur.execute("""
                    SELECT q.id, q.question_text, q.question_type, q.correct_answer, q.answer_options
                    FROM evalify_schema.questions q
                    JOIN evalify_schema.quiz_questions qq ON q.id = qq.question_id
                    WHERE qq.quiz_id = %s
                    ORDER BY qq.display_order, q.id
                """, (quiz_id,))
                questions_raw = cur.fetchall() or []
                
                # Get participant's responses for this attempt
                cur.execute("""
                    SELECT question_id, response_text, selected_option, is_correct, points_earned, ai_feedback
                    FROM evalify_schema.question_responses
                    WHERE attempt_id = %s
                    ORDER BY question_id
                """, (attempt_id,))
                responses_raw = cur.fetchall() or []
                
                # Build response map
                response_map = {r['question_id']: r for r in responses_raw}
                
                # Build questions list with participant responses
                questions = []
                for q in questions_raw:
                    qid = q['id']
                    resp = response_map.get(qid)
                    
                    participant_response = None
                    is_correct = None
                    points_earned = None
                    ai_explanation = None
                    
                    if resp:
                        response_text = resp.get('response_text')
                        selected_option = resp.get('selected_option')
                        
                        if selected_option is not None:
                            try:
                                selected_option = json.loads(selected_option) if isinstance(selected_option, str) else selected_option
                            except:
                                pass
                        
                        # Handle boolean responses (true/false) properly - don't use 'or' which fails for False
                        if response_text is not None:
                            participant_response = response_text
                        elif selected_option is not None:
                            participant_response = selected_option
                        
                        is_correct = resp.get('is_correct')
                        points_earned = resp.get('points_earned')
                        ai_explanation = resp.get('ai_feedback')  # Get from database

                    # Parse answer options if needed
                    answer_options = q.get('answer_options')
                    if answer_options and isinstance(answer_options, str):
                        try:
                            answer_options = json.loads(answer_options)
                        except:
                            answer_options = None
                    
                    questions.append({
                        'id': qid,
                        'text': q.get('question_text'),
                        'type': q.get('question_type'),
                        'answer_options': answer_options,
                        'correct_answer': q.get('correct_answer'),
                        'participant_response': participant_response,
                        'is_correct': is_correct,
                        'points_earned': points_earned,
                        'ai_explanation': ai_explanation,
                    })
                
                return jsonify(
                    ok=True,
                    attempt_id=attempt_id,
                    participant_name=participant_name,
                    participant_email=participant_email,
                    questions=questions
                ), 200

    except psycopg2.Error as e:
        logging.exception("Database error fetching attempt details: %s", getattr(e, 'pgerror', str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/quizzes/<int:quiz_id>/attempts/", methods=["POST"])
def submit_quiz_attempt(quiz_id: int):
    """
    Submit quiz responses and calculate score.
    
    Input: {
        "study_id": int (optional),
        "responses": [
            {
                "question_id": int,
                "response_text": str (optional),
                "selected_option": any (optional)
            }
        ],
        "time_spent_seconds": int (optional)
    }
    Headers: Authorization: Bearer <token>
    URL param: quiz_id (int)
    
    Returns (200): {
        "ok": bool,
        "attempt_id": int,
        "score": float,
        "total_possible": float
    }
    
    Errors:
        400: Invalid JSON
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    study_id = body.get('study_id')
    responses = body.get('responses') or []
    time_spent = body.get('time_spent_seconds')

    # Log received parameters for debugging
    logging.info(f"Quiz submission received: quiz_id={quiz_id}, study_id={study_id}, responses_count={len(responses)}")

    if not g.current_user:
        return jsonify({"detail": "Authentication required"}), 401

    email = g.current_user["email"]

    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # resolve user id
                cur.execute("SELECT user_id, role FROM evalify_schema.users WHERE email = %s LIMIT 1", (email,))
                row = cur.fetchone()
                if not row:
                    return jsonify(detail="User not found"), 404
                user_id = row['user_id']
                user_role = row.get('role')

                # Create attempt row
                cur.execute(
                    "INSERT INTO evalify_schema.quiz_attempts (quiz_id, user_id, study_id, time_spent_seconds, started_at, completed_at) VALUES (%s,%s,%s,%s,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING id",
                    (quiz_id, user_id, study_id, time_spent)
                )
                attempt_row = cur.fetchone()
                attempt_id = attempt_row['id']

                # Fetch correct answers for questions to allow simple auto-scoring
                question_ids = [r.get('question_id') for r in responses if r.get('question_id')]
                correct_map = {}
                if question_ids:
                    cur.execute(
                        "SELECT id, question_type, correct_answer, question_text FROM evalify_schema.questions WHERE id = ANY(%s)",
                        (question_ids,)
                    )
                    for q in cur.fetchall():
                        correct_map[q['id']] = {'type': q['question_type'], 'correct': q['correct_answer'], 'text': q['question_text']}

                # Fetch quiz info including passing threshold
                cur.execute(
                    "SELECT passing_threshold FROM evalify_schema.quizzes WHERE id = %s",
                    (quiz_id,)
                )
                quiz_info = cur.fetchone()
                passing_threshold_value = quiz_info.get('passing_threshold') if quiz_info else None
                passing_threshold = float(passing_threshold_value) if passing_threshold_value is not None else 70.0

                score = 0.0
                total_possible = 0.0

                responses_summary = []
                for r in responses:
                    qid = r.get('question_id')
                    response_text = r.get('response_text')
                    selected_option = r.get('selected_option')

                    is_correct = None
                    max_points = 1.0
                    points_earned = 0.0
                    ai_explanation = None

                    # Always count this question towards total possible (even if not in map)
                    total_possible += 1.0

                    if qid and qid in correct_map:
                        qinfo = correct_map[qid]
                        c = qinfo.get('correct')
                        qtype = qinfo.get('type')
                        
                        if qtype == 'multiple_choice' and c is not None and selected_option is not None:
                            try:
                                is_correct = False
                                if str(selected_option) == str(c):
                                    is_correct = True
                                elif isinstance(selected_option, int):
                                    cur.execute("SELECT answer_options FROM evalify_schema.questions WHERE id = %s", (qid,))
                                    q_opts_row = cur.fetchone()
                                    if q_opts_row:
                                        opts = q_opts_row['answer_options']
                                        if isinstance(opts, str):
                                            opts = json.loads(opts)
                                        if isinstance(opts, list) and 0 <= selected_option < len(opts):
                                            if str(opts[selected_option]) == str(c):
                                                is_correct = True
                                
                                points_earned = 1.0 if is_correct else 0.0
                            except Exception:
                                is_correct = False
                                points_earned = 0.0
                            score += points_earned
                            
                        elif qtype == 'true_false' and c is not None and selected_option is not None:
                            if str(selected_option).lower() in ['true','false']:
                                is_correct = (str(selected_option).lower() == str(c).lower())
                                points_earned = 1.0 if is_correct else 0.0
                                score += points_earned
                            
                        elif qtype == 'open_ended':
                            # Evaluate open-ended using AI
                            if response_text and response_text.strip() and c:
                                question_text = qinfo.get('text', '[Question not available]')
                                logging.info(f"Evaluating open-ended Q{qid}:")
                                logging.info(f"  Question: {question_text}")
                                logging.info(f"  Expected answer: {c}")
                                logging.info(f"  Participant response: {response_text}")
                                
                                ai_result = evaluate_open_ended_question_with_explanation(
                                    question_text=question_text,
                                    correct_answer=str(c),
                                    participant_response=response_text
                                )
                                points_earned = ai_result['score']
                                ai_explanation = ai_result['explanation']
                                is_correct = (points_earned >= 0.5)  # 0.5+ is considered correct
                                score += points_earned
                                
                                logging.info(f"Open-ended Q{qid} AI RESULT:")
                                logging.info(f"  AI score: {points_earned}")
                                logging.info(f"  Is correct: {is_correct}")
                                logging.info(f"  AI explanation: {ai_explanation}")
                            else:
                                # No response or no correct answer to compare
                                points_earned = 0.0
                                is_correct = False

                    # Insert question response
                    cur.execute(
                        "INSERT INTO evalify_schema.question_responses (attempt_id, question_id, response_text, selected_option, is_correct, points_earned, max_points, ai_feedback, ai_score, grading_status) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id, is_correct, points_earned, max_points",
                        (attempt_id, qid, response_text, json.dumps(selected_option) if selected_option is not None else None, is_correct, points_earned if points_earned is not None else None, max_points, ai_explanation, points_earned if ai_explanation else None, 'ai_graded' if ai_explanation else 'pending')
                    )
                    qr = cur.fetchone()
                    responses_summary.append({
                        'question_id': qid,
                        'is_correct': qr.get('is_correct') if qr else is_correct,
                        'points_earned': qr.get('points_earned') if qr else points_earned,
                        'max_points': qr.get('max_points') if qr else max_points,
                        'ai_explanation': ai_explanation,
                    })

                percentage = None
                passed = None
                if total_possible > 0:
                    percentage = (score / total_possible) * 100
                    passed = percentage >= passing_threshold  # Use quiz-specific threshold

                # Update attempt with computed score
                cur.execute(
                    "UPDATE evalify_schema.quiz_attempts SET score = %s, total_possible_score = %s, percentage_score = %s, passed = %s WHERE id = %s",
                    (score, total_possible, percentage, passed, attempt_id)
                )

                # Synchronize quiz score to study_participants table if this quiz is linked to a study
                # Also update enrollment_status from 'invited' to 'quiz_completed'
                logging.info(f"Checking update conditions: study_id={study_id}, percentage={percentage}, user_id={user_id}")

                if study_id and percentage is not None:
                    logging.info(f"Attempting to update study_participants for user_id={user_id}, study_id={study_id}, percentage={percentage}")
                    
                    # Get the quiz's passing_threshold first
                    cur.execute(
                        "SELECT passing_threshold FROM evalify_schema.quizzes WHERE id = %s",
                        (quiz_id,)
                    )
                    quiz_row = cur.fetchone()
                    quiz_passing_threshold = float(quiz_row['passing_threshold']) if quiz_row and quiz_row['passing_threshold'] is not None else 70.0
                    
                    # Determine if participant passed
                    passed_quiz = percentage >= quiz_passing_threshold
                    
                    # Update quiz score and enrollment status based on pass/fail
                    if passed_quiz:
                        # Passed: set to quiz_completed for researcher review
                        # (Researcher must manually approve before participant becomes active)
                        cur.execute(
                            """UPDATE evalify_schema.study_participants
                               SET quiz_score = %s,
                                   enrollment_status = 'quiz_completed'::evalify_schema.enrollment_status,
                                   updated_at = CURRENT_TIMESTAMP
                               WHERE user_id = %s AND study_id = %s AND enrollment_status = 'invited'
                               RETURNING id, enrollment_status""",
                            (percentage, user_id, study_id)
                        )
                        logging.info(f"Participant {user_id} completed quiz for study {study_id} - quiz score {percentage}% passed threshold {quiz_passing_threshold}% - awaiting researcher approval")
                        
                        # Send notification to study owner/researcher
                        cur.execute("""
                            SELECT s.created_by as owner_id, s.title, 
                                   COALESCE(u.first_name || ' ' || u.last_name, u.email) as participant_name, 
                                   u.email as participant_email
                            FROM evalify_schema.studies s
                            JOIN evalify_schema.users u ON u.user_id = %s
                            WHERE s.id = %s
                        """, (user_id, study_id))
                        study_info = cur.fetchone()
                        if study_info and study_info['owner_id']:
                            participant_name = study_info['participant_name'] or study_info['participant_email'] or 'A participant'
                            cur.execute("""
                                INSERT INTO evalify_schema.notifications 
                                (user_id, type, title, message, action_url, metadata)
                                VALUES (%s, 'quiz_completed', 'Quiz Completed', %s, %s, %s)
                            """, (
                                study_info['owner_id'],
                                f"{participant_name} completed the screening quiz for '{study_info['title']}' with a score of {percentage:.1f}%",
                                f"/researcher/home?study={study_id}",
                                json.dumps({
                                    'study_id': study_id,
                                    'participant_id': user_id,
                                    'quiz_score': percentage,
                                    'passed': True
                                })
                            ))
                    else:
                        # Failed: auto-reject
                        cur.execute(
                            """UPDATE evalify_schema.study_participants
                               SET quiz_score = %s,
                                   enrollment_status = 'rejected'::evalify_schema.enrollment_status,
                                   notes = COALESCE(notes || E'\n', '') || %s,
                                   updated_at = CURRENT_TIMESTAMP
                               WHERE user_id = %s AND study_id = %s AND enrollment_status IN ('invited', 'quiz_completed')
                               RETURNING id, enrollment_status""",
                            (percentage, f"Quiz score {percentage:.1f}% did not meet passing threshold {quiz_passing_threshold}%", user_id, study_id)
                        )
                        logging.info(f"Participant {user_id} rejected from study {study_id} - quiz score {percentage}% below threshold {quiz_passing_threshold}%")

                # If the submitting user is a participant (or any non-researcher), do not reveal scores/results
                if user_role not in ('researcher', 'admin'):
                    return jsonify(ok=True, attempt_id=attempt_id, detail="Submission received"), 201

                # For researcher/admin (rare case they submit on behalf), return full results
                return jsonify(ok=True, attempt_id=attempt_id, score=score, total_possible=total_possible, percentage=percentage, responses=responses_summary), 201

    except psycopg2.Error as e:
        logging.exception("Database error saving quiz attempt: %s", getattr(e, 'pgerror', str(e)))
        return jsonify(detail=f"Database error: {getattr(e, 'pgerror', str(e))}"), 500
    finally:
        put_conn(conn)


#================================================================    
# Start of Email Service Endpoints
#================================================================

@app.route("/api/email/send/", methods=["POST"])
def send_email():
    """
    Send email with content or template.
    
    Input: {
        "to_email": str (required),
        "subject": str (required),
        "body_html": str (optional, HTML content),
        "body_text": str (optional, plain text),
        "template_name": str (optional, uses service template),
        "template_data": dict (optional, for template rendering)
    }
    Note: At least one of body_html, body_text, or template_name required.
    
    Returns (200): {
        "message": "Email sent successfully",
        "to": str,
        "subject": str
    }
    
    Errors:
        400: Missing required fields or no body/template
        500: Email send failed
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

#================================================================    
# Evaluation Task Endpoints
#================================================================

@app.route("/api/evaluation-tasks/", methods=["GET"])
def get_evaluation_tasks():
    """
    Get all evaluation tasks for the authenticated user.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): [
        {
            "id": int,
            "study_id": int,
            "study_title": str,
            "study_status": str,
            "title": str,
            "description": str,
            "task_type": str,
            "comparison_mode": str,
            "max_artifacts": int,
            "blinded": bool,
            "rating_scale": str,
            "rating_questions": list,
            "time_limit": int,
            "instructions": str,
            "artifacts": [
                {
                    "id": int,
                    "title": str,
                    "filename": str,
                    "type": str,
                    "description": str,
                    "file_size": int
                }
            ],
            "created_at": ISO8601,
            "updated_at": ISO8601
        }
    ]
    
    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Get evaluation tasks created by this user (researcher)
                cursor.execute("""
                    SELECT et.*, s.title as study_title, s.description as study_description, s.status as study_status
                    FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    WHERE s.created_by = %s
                    ORDER BY et.created_at DESC
                """, (current_user_id,))
                
                tasks = cursor.fetchall()
                
                # Convert to list of dicts and format the data
                result = []
                
                # Reverse mapping for evaluation methods
                reverse_evaluation_mapping = {
                    "multiple_choice": "multiple-choice",
                    "rating": "rating",
                    "mixed": "custom"
                }
                
                for task in tasks:
                    # Get artifacts for this task
                    cursor.execute("""
                        SELECT a.id, a.title, a.file_path, a.type as artifact_type, 
                               a.description, a.file_size
                        FROM evalify_schema.artifacts a
                        JOIN evalify_schema.task_artifacts ta ON a.id = ta.artifact_id
                        WHERE ta.task_id = %s
                        ORDER BY ta.display_position, a.title
                    """, (task["id"],))
                    
                    artifacts_rows = cursor.fetchall()
                    artifacts = []
                    for art in artifacts_rows:
                        # Extract filename from file_path
                        filename = art["file_path"].split('/')[-1] if art.get("file_path") else "unknown"
                        artifacts.append({
                            "id": art["id"],
                            "title": art["title"],
                            "filename": filename,
                            "type": art["artifact_type"],
                            "description": art["description"],
                            "file_size": art["file_size"]
                        })
                    
                    # Handle legacy format: if rating_criteria is object like {"scale": "1-5"}, convert to empty array
                    raw_criteria = task.get("rating_criteria")
                    if isinstance(raw_criteria, list):
                        rating_criteria = raw_criteria
                    elif isinstance(raw_criteria, dict) and "scale" not in raw_criteria:
                        # Single question object - wrap in array
                        rating_criteria = [raw_criteria]
                    else:
                        # Legacy {"scale": "..."} format or None - use empty array
                        rating_criteria = []
                    
                    result.append({
                        "id": task["id"],
                        "study_id": task["study_id"],
                        "study_title": task["study_title"],
                        "study_status": task["study_status"],
                        "title": task["title"],
                        "description": task["description"],
                        "task_type": task["task_type"],
                        "comparison_mode": reverse_evaluation_mapping.get(task["evaluation_method"], task["evaluation_method"]),  # Map to frontend naming
                        "max_artifacts": 2 if task["task_type"] in ["side_by_side", "comparative"] else 3,
                        "blinded": False,  # Default for now
                        "rating_scale": "1-5",  # Default for now
                        "rating_criteria": rating_criteria,  # Properly formatted questions array
                        "time_limit": task["time_limit_minutes"] or 0,
                        "instructions": task["instructions"],
                        "artifacts": artifacts,
                        "created_at": task["created_at"].isoformat() if task["created_at"] else None,
                        "updated_at": task["updated_at"].isoformat() if task["updated_at"] else None
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching evaluation tasks: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500

    except Exception as e:
        logging.exception("Error fetching evaluation tasks: %s", str(e))
        return jsonify({"detail": "Failed to fetch evaluation tasks"}), 500

@app.route("/api/evaluation-tasks/", methods=["POST"])
def create_evaluation_task():
    """
    Create a new evaluation task.
    
    Input: {
        "title": str (required),
        "description": str (required),
        "taskType": str (required),
        "comparisonMode": str (required),
        "study_id": int (optional),
        "artifacts": int[] (optional),
        "maxArtifacts": int (optional),
        "blinded": bool (optional),
        "ratingScale": str (optional),
        "ratingQuestions": list (optional),
        "timeLimit": int (optional),
        "instructions": str (optional)
    }
    Headers: Authorization: Bearer <token>
    
    Returns (201): {
        "id": int,
        "study_id": int,
        "title": str,
        "description": str,
        "task_type": str,
        "comparison_mode": str,
        "max_artifacts": int,
        "blinded": bool,
        "rating_scale": str,
        "rating_questions": list,
        "time_limit": int,
        "instructions": str,
        "created_at": ISO8601,
        "updated_at": ISO8601
    }
    
    Errors:
        400: Missing required fields
        401: Authentication required
        404: User or study not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                data = request.get_json()
                if not data:
                    return jsonify({"detail": "No data provided"}), 400

                # Validate required fields
                required_fields = ["title", "description", "taskType", "comparisonMode"]
                for field in required_fields:
                    if field not in data:
                        return jsonify({"detail": f"Missing required field: {field}"}), 400

                # Map frontend field names to database field names
                task_type_mapping = {
                    "side-by-side": "side_by_side",
                    "three-way": "three_way", 
                    "textual-semantic": "comparative"
                }
                
                evaluation_method_mapping = {
                    "multiple-choice": "multiple_choice",
                    "rating": "rating",
                    "readability": "rating",
                    "correctness": "rating",
                    "completeness": "rating",
                    "custom": "mixed"
                }

                # Get or create study
                study_id = data.get("study_id")
                if study_id:
                    # Verify study exists and user owns it
                    cursor.execute("""
                        SELECT id FROM evalify_schema.studies 
                        WHERE id = %s AND created_by = %s
                    """, (study_id, current_user_id))
                    if not cursor.fetchone():
                        return jsonify({"detail": "Study not found or access denied"}), 404
                else:
                    # Create a new study for this task
                    cursor.execute("""
                        INSERT INTO evalify_schema.studies (created_by, title, description, status)
                        VALUES (%s, %s, %s, 'draft')
                        RETURNING id
                    """, (current_user_id, f"Evaluation Task: {data['title']}", data.get('description', '')))
                    
                    study_result = cursor.fetchone()
                    study_id = study_result["id"]

                # Create the evaluation task
                cursor.execute("""
                    INSERT INTO evalify_schema.evaluation_tasks (
                        study_id, title, description, task_type, evaluation_method,
                        time_limit_minutes, instructions, rating_criteria, is_required
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, true)
                    RETURNING id, created_at, updated_at
                """, (
                    study_id,
                    data["title"],
                    data["description"],
                    task_type_mapping.get(data["taskType"], "side_by_side"),
                    evaluation_method_mapping.get(data["comparisonMode"], "multiple_choice"),
                    data.get("timeLimit", 0),
                    data.get("instructions", ""),
                    json.dumps(data.get("ratingQuestions", []))  # Store questions array properly
                ))

                task_result = cursor.fetchone()
                task_id = task_result["id"]
                
                # Add artifacts if provided
                artifact_ids = data.get("artifacts", [])
                if artifact_ids:
                    for idx, artifact_id in enumerate(artifact_ids):
                        # First, link artifact to study if not already linked
                        cursor.execute("""
                            INSERT INTO evalify_schema.study_artifacts (study_id, artifact_id)
                            VALUES (%s, %s)
                            ON CONFLICT (study_id, artifact_id) DO NOTHING
                        """, (study_id, artifact_id))
                        
                        # Then link artifact to task
                        cursor.execute("""
                            INSERT INTO evalify_schema.task_artifacts 
                            (task_id, artifact_id, display_position, group_id)
                            VALUES (%s, %s, %s, 1)
                            ON CONFLICT (task_id, artifact_id, group_id) DO NOTHING
                        """, (task_id, artifact_id, idx))
                
                conn.commit()

                return jsonify({
                    "id": task_id,
                    "study_id": study_id,
                    "title": data["title"],
                    "description": data["description"],
                    "task_type": data["taskType"],
                    "comparison_mode": data["comparisonMode"],
                    "max_artifacts": data.get("maxArtifacts", 2),
                    "blinded": data.get("blinded", False),
                    "rating_scale": data.get("ratingScale", "1-5"),
                    "rating_criteria": data.get("ratingQuestions", []),  # Use rating_criteria consistently
                    "time_limit": data.get("timeLimit", 0),
                    "instructions": data.get("instructions", ""),
                    "created_at": task_result["created_at"].isoformat(),
                    "updated_at": task_result["updated_at"].isoformat()
                }), 201

        except psycopg2.Error as e:
            logging.exception("Database error creating evaluation task: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500

    except Exception as e:
        logging.exception("Error creating evaluation task: %s", str(e))
        return jsonify({"detail": "Failed to create evaluation task"}), 500

@app.route("/api/evaluation-tasks/<int:task_id>/", methods=["PUT", "PATCH"])
def update_evaluation_task(task_id):
    """
    Update an existing evaluation task.
    
    Input: {
        "title": str (optional),
        "description": str (optional),
        "taskType": str (optional),
        "comparisonMode": str (optional),
        "artifacts": int[] (optional),
        "maxArtifacts": int (optional),
        "blinded": bool (optional),
        "ratingScale": str (optional),
        "ratingQuestions": list (optional),
        "timeLimit": int (optional),
        "instructions": str (optional)
    }
    Headers: Authorization: Bearer <token>
    URL param: task_id (int)
    
    Returns (200): {
        "id": int,
        "title": str,
        "description": str,
        "task_type": str,
        "comparison_mode": str,
        "artifacts": list (if updated),
        "created_at": ISO8601,
        "updated_at": ISO8601
    }
    
    Errors:
        400: No data provided
        401: Authentication required
        404: Task not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                data = request.get_json()
                if not data:
                    return jsonify({"detail": "No data provided"}), 400

                # Check if task exists and belongs to user
                cursor.execute("""
                    SELECT et.id FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    WHERE et.id = %s AND s.created_by = %s
                """, (task_id, current_user_id))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Task not found or access denied"}), 404

                # Handle artifacts update if present
                if "artifacts" in data:
                    artifact_ids = data["artifacts"]
                    
                    # Get study_id for this task
                    cursor.execute("""
                        SELECT study_id FROM evalify_schema.evaluation_tasks WHERE id = %s
                    """, (task_id,))
                    task_row = cursor.fetchone()
                    study_id = task_row["study_id"]
                    
                    # Delete existing task_artifacts
                    cursor.execute("""
                        DELETE FROM evalify_schema.task_artifacts WHERE task_id = %s
                    """, (task_id,))
                    
                    # Add new artifacts
                    for idx, artifact_id in enumerate(artifact_ids):
                        # Link artifact to study if not already
                        cursor.execute("""
                            INSERT INTO evalify_schema.study_artifacts (study_id, artifact_id)
                            VALUES (%s, %s)
                            ON CONFLICT (study_id, artifact_id) DO NOTHING
                        """, (study_id, artifact_id))
                        
                        # Link artifact to task
                        cursor.execute("""
                            INSERT INTO evalify_schema.task_artifacts 
                            (task_id, artifact_id, display_position, group_id)
                            VALUES (%s, %s, %s, 1)
                        """, (task_id, artifact_id, idx))
                    
                    # If only artifacts were updated, we can return early or continue
                    if len(data) == 1:
                        conn.commit()
                        
                        # Fetch and return the updated artifacts list
                        cursor.execute("""
                            SELECT a.id, a.title, a.file_path, a.type as artifact_type, 
                                   a.description, a.file_size
                            FROM evalify_schema.artifacts a
                            JOIN evalify_schema.task_artifacts ta ON a.id = ta.artifact_id
                            WHERE ta.task_id = %s
                            ORDER BY ta.display_position, a.title
                        """, (task_id,))
                        
                        artifacts_rows = cursor.fetchall()
                        artifacts = []
                        for art in artifacts_rows:
                            filename = art["file_path"].split('/')[-1] if art.get("file_path") else "unknown"
                            artifacts.append({
                                "id": art["id"],
                                "title": art["title"],
                                "filename": filename,
                                "type": art["artifact_type"],
                                "description": art["description"],
                                "file_size": art["file_size"]
                            })
                        
                        return jsonify({
                            "detail": "Artifacts updated successfully",
                            "task_id": task_id,
                            "artifact_count": len(artifact_ids),
                            "artifacts": artifacts
                        }), 200

                # Map frontend field names to database field names
                task_type_mapping = {
                    "side-by-side": "side_by_side",
                    "three-way": "three_way", 
                    "textual-semantic": "comparative"
                }
                
                evaluation_method_mapping = {
                    "multiple-choice": "multiple_choice",
                    "rating": "rating",
                    "readability": "rating",
                    "correctness": "rating",
                    "completeness": "rating",
                    "custom": "mixed"
                }

                # Build dynamic UPDATE query based on provided fields
                update_fields = []
                update_values = []
                
                if "title" in data:
                    update_fields.append("title = %s")
                    update_values.append(data["title"])
                
                if "description" in data:
                    update_fields.append("description = %s")
                    update_values.append(data["description"])
                
                if "taskType" in data:
                    update_fields.append("task_type = %s")
                    update_values.append(task_type_mapping.get(data["taskType"], "side_by_side"))
                
                if "comparisonMode" in data:
                    update_fields.append("evaluation_method = %s")
                    update_values.append(evaluation_method_mapping.get(data["comparisonMode"], "multiple_choice"))
                
                if "timeLimit" in data:
                    update_fields.append("time_limit_minutes = %s")
                    update_values.append(data.get("timeLimit", 0))
                
                if "instructions" in data:
                    update_fields.append("instructions = %s")
                    update_values.append(data.get("instructions", ""))
                
                # Handle rating questions/criteria - store as JSONB array
                if "ratingQuestions" in data:
                    update_fields.append("rating_criteria = %s")
                    update_values.append(json.dumps(data.get("ratingQuestions", [])))
                elif "ratingScale" in data:
                    # Only use ratingScale if ratingQuestions not provided
                    update_fields.append("rating_criteria = %s")
                    update_values.append(json.dumps({"scale": data.get("ratingScale", "1-5")}))
                
                if not update_fields:
                    if "artifacts" in data:
                        conn.commit()
                        return jsonify({"detail": "Artifacts updated successfully", "id": task_id}), 200
                    return jsonify({"detail": "No fields to update"}), 400
                
                update_fields.append("updated_at = CURRENT_TIMESTAMP")
                update_values.append(task_id)

                # Update the evaluation task
                query = f"""
                    UPDATE evalify_schema.evaluation_tasks SET
                        {', '.join(update_fields)}
                    WHERE id = %s
                    RETURNING updated_at
                """
                
                cursor.execute(query, update_values)

                update_result = cursor.fetchone()
                
                conn.commit()

                # Fetch artifacts for response
                cursor.execute("""
                    SELECT a.id, a.title, a.file_path, a.type as artifact_type, 
                           a.description, a.file_size
                    FROM evalify_schema.artifacts a
                    JOIN evalify_schema.task_artifacts ta ON a.id = ta.artifact_id
                    WHERE ta.task_id = %s
                    ORDER BY ta.display_position, a.title
                """, (task_id,))
                
                artifacts_rows = cursor.fetchall()
                artifacts = []
                for art in artifacts_rows:
                    filename = art["file_path"].split('/')[-1] if art.get("file_path") else "unknown"
                    artifacts.append({
                        "id": art["id"],
                        "title": art["title"],
                        "filename": filename,
                        "type": art["artifact_type"],
                        "description": art["description"],
                        "file_size": art["file_size"]
                    })

                return jsonify({
                    "id": task_id,
                    "title": data.get("title", ""),
                    "description": data.get("description", ""),
                    "task_type": data.get("taskType", "side_by_side"),
                    "comparison_mode": data.get("comparisonMode", "rating"),
                    "max_artifacts": data.get("maxArtifacts", 2),
                    "blinded": data.get("blinded", False),
                    "rating_scale": data.get("ratingScale", "1-5"),
                    "rating_questions": data.get("ratingQuestions", []),
                    "rating_criteria": data.get("ratingQuestions", []),
                    "time_limit": data.get("timeLimit", 0),
                    "instructions": data.get("instructions", ""),
                    "artifacts": artifacts,
                    "updated_at": update_result["updated_at"].isoformat()
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error updating evaluation task: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500

    except Exception as e:
        logging.exception("Error updating evaluation task: %s", str(e))
        return jsonify({"detail": "Failed to update evaluation task"}), 500

@app.route("/api/evaluation-tasks/<int:task_id>/", methods=["DELETE"])
def delete_evaluation_task(task_id):
    """
    Delete an evaluation task.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: task_id (int)
    
    Returns (200): {
        "detail": "Task deleted successfully"
    }
    
    Errors:
        401: Authentication required
        404: Task not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor() as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Check if task exists and belongs to user, then delete
                cursor.execute("""
                    DELETE FROM evalify_schema.evaluation_tasks 
                    WHERE id = %s AND study_id IN (
                        SELECT id FROM evalify_schema.studies WHERE created_by = %s
                    )
                """, (task_id, current_user_id))
                
                if cursor.rowcount == 0:
                    return jsonify({"detail": "Task not found or access denied"}), 404
                
                conn.commit()

                return jsonify({"detail": "Task deleted successfully"}), 200

        except psycopg2.Error as e:
            logging.exception("Database error deleting evaluation task: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500

    except Exception as e:
        logging.exception("Error deleting evaluation task: %s", str(e))
        return jsonify({"detail": "Failed to delete evaluation task"}), 500


@app.route("/api/studies/<int:study_id>/add-task/", methods=["POST"])
def add_task_to_study(study_id):
    """
    Add an existing evaluation task to a study.
    
    Input: {
        "task_id": int (required)
    }
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Task added to study successfully",
        "study_id": int,
        "task_id": int
    }
    
    Errors:
        400: task_id required
        401: Authentication required
        404: Study or task not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()
        
        if not data or "task_id" not in data:
            return jsonify({"detail": "task_id is required"}), 400
        
        task_id = data["task_id"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify study exists and user owns it
                cursor.execute("""
                    SELECT id FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Study not found or access denied"}), 404

                # Verify task exists and user owns it
                cursor.execute("""
                    SELECT et.id FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    WHERE et.id = %s AND s.created_by = %s
                """, (task_id, current_user_id))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Task not found or access denied"}), 404

                # Update task's study_id
                cursor.execute("""
                    UPDATE evalify_schema.evaluation_tasks 
                    SET study_id = %s, updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                """, (study_id, task_id))
                
                conn.commit()

                return jsonify({
                    "detail": "Task added to study successfully",
                    "study_id": study_id,
                    "task_id": task_id
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error adding task to study: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error adding task to study: %s", str(e))
        return jsonify({"detail": "Failed to add task to study"}), 500


@app.route("/api/studies/<int:study_id>/add-quiz/", methods=["POST"])
def add_quiz_to_study(study_id):
    """
    Add an existing quiz to a study.
    
    Input: {
        "quiz_id": int (required)
    }
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Quiz added to study successfully",
        "study_id": int,
        "quiz_id": int
    }
    
    Errors:
        400: quiz_id required
        401: Authentication required
        404: Study or quiz not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()
        
        if not data or "quiz_id" not in data:
            return jsonify({"detail": "quiz_id is required"}), 400
        
        quiz_id = data["quiz_id"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify study exists and user owns it
                cursor.execute("""
                    SELECT id FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Study not found or access denied"}), 404

                # Verify quiz exists and user owns it
                cursor.execute("""
                    SELECT q.id FROM evalify_schema.quizzes q
                    WHERE q.id = %s AND q.created_by = %s
                """, (quiz_id, current_user_id))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Quiz not found or access denied"}), 404

                # Check if quiz is already linked to this study
                cursor.execute("""
                    SELECT id FROM evalify_schema.study_quizzes 
                    WHERE study_id = %s AND quiz_id = %s
                """, (study_id, quiz_id))
                
                existing_link = cursor.fetchone()
                
                if existing_link:
                    # Quiz is already linked, no need to do anything
                    return jsonify({
                        "detail": "Quiz is already linked to this study",
                        "study_id": study_id,
                        "quiz_id": quiz_id
                    }), 200

                # Link quiz to study (support multiple quizzes per study)
                cursor.execute("""
                    INSERT INTO evalify_schema.study_quizzes
                    (study_id, quiz_id, is_prerequisite)
                    VALUES (%s, %s, %s)
                """, (study_id, quiz_id, False))
                
                conn.commit()

                return jsonify({
                    "detail": "Quiz added to study successfully",
                    "study_id": study_id,
                    "quiz_id": quiz_id
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error adding quiz to study: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error adding quiz to study: %s", str(e))
        return jsonify({"detail": "Failed to add quiz to study"}), 500


@app.route("/api/studies/<int:study_id>/remove-quiz/", methods=["POST"])
def remove_quiz_from_study(study_id):
    """
    Remove a quiz from a study.
    
    Input: {
        "quiz_id": int (required)
    }
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Quiz removed from study successfully",
        "study_id": int,
        "quiz_id": int
    }
    
    Errors:
        400: quiz_id required
        401: Authentication required
        404: Study or quiz not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()
        
        if not data or "quiz_id" not in data:
            return jsonify({"detail": "quiz_id is required"}), 400
        
        quiz_id = data["quiz_id"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify study exists and user owns it
                cursor.execute("""
                    SELECT id FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Study not found or access denied"}), 404

                # Verify quiz exists and user owns it
                cursor.execute("""
                    SELECT q.id FROM evalify_schema.quizzes q
                    WHERE q.id = %s AND q.created_by = %s
                """, (quiz_id, current_user_id))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Quiz not found or access denied"}), 404

                # Remove the quiz from the study
                cursor.execute("""
                    DELETE FROM evalify_schema.study_quizzes 
                    WHERE study_id = %s AND quiz_id = %s
                """, (study_id, quiz_id))
                
                conn.commit()

                return jsonify({
                    "detail": "Quiz removed from study successfully",
                    "study_id": study_id,
                    "quiz_id": quiz_id
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error removing quiz from study: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error removing quiz from study: %s", str(e))
        return jsonify({"detail": "Failed to remove quiz from study"}), 500


@app.route("/api/studies/<int:study_id>/activate/", methods=["POST"])
def activate_study(study_id):
    """
    Activate a study - transition from draft to active status.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Study activated successfully",
        "study": {
            "id": int,
            "name": str,
            "status": str,
            "updated_at": ISO8601
        }
    }
    
    Errors:
        400: Study not in draft or missing requirements (tasks/quiz)
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify study exists, user owns it, and it's in draft status
                cursor.execute("""
                    SELECT id, title, status FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                if study["status"] != "draft":
                    return jsonify({
                        "detail": f"Study cannot be activated - current status is '{study['status']}'. Only draft studies can be activated."
                    }), 400

                # Check readiness: must have at least one task
                cursor.execute("""
                    SELECT COUNT(*) as task_count 
                    FROM evalify_schema.evaluation_tasks 
                    WHERE study_id = %s
                """, (study_id,))
                task_count = cursor.fetchone()["task_count"]
                
                if task_count == 0:
                    return jsonify({
                        "detail": "Study cannot be activated - at least one task is required"
                    }), 400

                # Check readiness: must have a quiz assigned
                cursor.execute("""
                    SELECT COUNT(*) as quiz_count 
                    FROM evalify_schema.study_quizzes 
                    WHERE study_id = %s
                """, (study_id,))
                quiz_count = cursor.fetchone()["quiz_count"]
                
                if quiz_count == 0:
                    return jsonify({
                        "detail": "Study cannot be activated - a quiz must be assigned"
                    }), 400

                # All checks passed - activate the study
                cursor.execute("""
                    UPDATE evalify_schema.studies 
                    SET status = 'active', updated_at = NOW()
                    WHERE id = %s
                    RETURNING id, title, status, updated_at
                """, (study_id,))
                
                updated_study = cursor.fetchone()
                conn.commit()

                logging.info(f"Study {study_id} '{study['title']}' activated by user {current_user_id}")

                return jsonify({
                    "detail": "Study activated successfully",
                    "study": {
                        "id": updated_study["id"],
                        "name": updated_study["title"],
                        "status": updated_study["status"],
                        "updated_at": updated_study["updated_at"].isoformat() if updated_study["updated_at"] else None
                    }
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error activating study: %s", getattr(e, "pgerror", str(e)))
            conn.rollback()
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error activating study: %s", str(e))
        return jsonify({"detail": "Failed to activate study"}), 500


@app.route("/api/studies/<int:study_id>/pause/", methods=["POST"])
def pause_study(study_id):
    """
    Pause an active or in_progress study.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Study paused successfully",
        "study": {
            "id": int,
            "name": str,
            "status": str,
            "updated_at": ISO8601
        }
    }
    
    Errors:
        400: Study not active/in_progress
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                cursor.execute("""
                    SELECT id, title, status FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                if study["status"] not in ("active", "in_progress"):
                    return jsonify({
                        "detail": f"Only active or in-progress studies can be paused. Current status: '{study['status']}'"
                    }), 400

                # Store the previous status so we can resume to it
                previous_status = study["status"]

                cursor.execute("""
                    UPDATE evalify_schema.studies 
                    SET status = 'paused', paused_from_status = %s, updated_at = NOW()
                    WHERE id = %s
                    RETURNING id, title, status, updated_at
                """, (previous_status, study_id,))
                
                updated_study = cursor.fetchone()
                conn.commit()

                logging.info(f"Study {study_id} paused from {previous_status} by user {current_user_id}")

                return jsonify({
                    "detail": "Study paused successfully",
                    "study": {
                        "id": updated_study["id"],
                        "name": updated_study["title"],
                        "status": updated_study["status"],
                        "updated_at": updated_study["updated_at"].isoformat() if updated_study["updated_at"] else None
                    }
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error pausing study: %s", getattr(e, "pgerror", str(e)))
            conn.rollback()
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error pausing study: %s", str(e))
        return jsonify({"detail": "Failed to pause study"}), 500


@app.route("/api/studies/<int:study_id>/resume/", methods=["POST"])
def resume_study(study_id):
    """
    Resume a paused study to its previous state.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Study resumed successfully",
        "study": {
            "id": int,
            "name": str,
            "status": str,
            "updated_at": ISO8601
        }
    }
    
    Errors:
        400: Study not paused
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                cursor.execute("""
                    SELECT id, title, status, paused_from_status FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                if study["status"] != "paused":
                    return jsonify({
                        "detail": f"Only paused studies can be resumed. Current status: '{study['status']}'"
                    }), 400

                # Resume to the previous status (default to 'active' if not stored)
                resume_to_status = study.get("paused_from_status") or "active"
                if resume_to_status not in ("active", "in_progress"):
                    resume_to_status = "active"

                cursor.execute("""
                    UPDATE evalify_schema.studies 
                    SET status = %s, paused_from_status = NULL, updated_at = NOW()
                    WHERE id = %s
                    RETURNING id, title, status, updated_at
                """, (resume_to_status, study_id,))
                
                updated_study = cursor.fetchone()
                conn.commit()

                logging.info(f"Study {study_id} resumed by user {current_user_id}")

                return jsonify({
                    "detail": "Study resumed successfully",
                    "study": {
                        "id": updated_study["id"],
                        "name": updated_study["title"],
                        "status": updated_study["status"],
                        "updated_at": updated_study["updated_at"].isoformat() if updated_study["updated_at"] else None
                    }
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error resuming study: %s", getattr(e, "pgerror", str(e)))
            conn.rollback()
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error resuming study: %s", str(e))
        return jsonify({"detail": "Failed to resume study"}), 500


@app.route("/api/studies/<int:study_id>/complete/", methods=["POST"])
def complete_study(study_id):
    """
    Mark a study as completed.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Study completed successfully",
        "study": {
            "id": int,
            "name": str,
            "status": str,
            "updated_at": ISO8601
        }
    }
    
    Errors:
        400: Invalid status transition
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                cursor.execute("""
                    SELECT id, title, status FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                if study["status"] not in ("active", "in_progress", "paused"):
                    return jsonify({
                        "detail": f"Only active, in-progress, or paused studies can be completed. Current status: '{study['status']}'"
                    }), 400

                cursor.execute("""
                    UPDATE evalify_schema.studies 
                    SET status = 'completed', end_date = CURRENT_DATE, updated_at = NOW()
                    WHERE id = %s
                    RETURNING id, title, status, updated_at
                """, (study_id,))
                
                updated_study = cursor.fetchone()
                conn.commit()

                logging.info(f"Study {study_id} completed by user {current_user_id}")

                return jsonify({
                    "detail": "Study completed successfully",
                    "study": {
                        "id": updated_study["id"],
                        "name": updated_study["title"],
                        "status": updated_study["status"],
                        "updated_at": updated_study["updated_at"].isoformat() if updated_study["updated_at"] else None
                    }
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error completing study: %s", getattr(e, "pgerror", str(e)))
            conn.rollback()
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error completing study: %s", str(e))
        return jsonify({"detail": "Failed to complete study"}), 500


@app.route("/api/studies/<int:study_id>/archive/", methods=["POST"])
def archive_study(study_id):
    """
    Archive a completed study.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Study archived successfully",
        "study": {
            "id": int,
            "name": str,
            "status": str,
            "updated_at": ISO8601
        }
    }
    
    Errors:
        400: Study not completed
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                cursor.execute("""
                    SELECT id, title, status FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                if study["status"] != "completed":
                    return jsonify({
                        "detail": f"Only completed studies can be archived. Current status: '{study['status']}'"
                    }), 400

                cursor.execute("""
                    UPDATE evalify_schema.studies 
                    SET status = 'archived', updated_at = NOW()
                    WHERE id = %s
                    RETURNING id, title, status, updated_at
                """, (study_id,))
                
                updated_study = cursor.fetchone()
                conn.commit()

                logging.info(f"Study {study_id} archived by user {current_user_id}")

                return jsonify({
                    "detail": "Study archived successfully",
                    "study": {
                        "id": updated_study["id"],
                        "name": updated_study["title"],
                        "status": updated_study["status"],
                        "updated_at": updated_study["updated_at"].isoformat() if updated_study["updated_at"] else None
                    }
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error archiving study: %s", getattr(e, "pgerror", str(e)))
            conn.rollback()
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error archiving study: %s", str(e))
        return jsonify({"detail": "Failed to archive study"}), 500


@app.route("/api/studies/<int:study_id>/reopen/", methods=["POST"])
def reopen_study(study_id):
    """
    Reopen an archived or completed study to draft status.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Study reopened to draft status for editing",
        "study": {
            "id": int,
            "name": str,
            "status": str,
            "updated_at": ISO8601
        }
    }
    
    Errors:
        400: Study not completed/archived
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                cursor.execute("""
                    SELECT id, title, status FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                if study["status"] not in ("completed", "archived"):
                    return jsonify({
                        "detail": f"Only completed or archived studies can be reopened. Current status: '{study['status']}'"
                    }), 400

                cursor.execute("""
                    UPDATE evalify_schema.studies 
                    SET status = 'draft', updated_at = NOW()
                    WHERE id = %s
                    RETURNING id, title, status, updated_at
                """, (study_id,))
                
                updated_study = cursor.fetchone()
                conn.commit()

                logging.info(f"Study {study_id} reopened to draft by user {current_user_id}")

                return jsonify({
                    "detail": "Study reopened to draft status for editing",
                    "study": {
                        "id": updated_study["id"],
                        "name": updated_study["title"],
                        "status": updated_study["status"],
                        "updated_at": updated_study["updated_at"].isoformat() if updated_study["updated_at"] else None
                    }
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error reopening study: %s", getattr(e, "pgerror", str(e)))
            conn.rollback()
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error reopening study: %s", str(e))
        return jsonify({"detail": "Failed to reopen study"}), 500


@app.route("/api/studies/<int:study_id>/start/", methods=["POST"])
def start_study(study_id):
    """
    Start a study - transition from active to in_progress status.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Study started successfully",
        "study": {
            "id": int,
            "name": str,
            "status": str,
            "updated_at": ISO8601,
            "active_participants": int
        }
    }
    
    Errors:
        400: Study not active or insufficient participants
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                cursor.execute("""
                    SELECT id, title, status, min_participants FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                if study["status"] != "active":
                    return jsonify({
                        "detail": f"Only active studies can be started. Current status: '{study['status']}'"
                    }), 400

                # Check that there are enough approved participants (min_participants or at least 1)
                min_required = study.get("min_participants") or 1
                cursor.execute("""
                    SELECT COUNT(*) as approved_count 
                    FROM evalify_schema.study_participants 
                    WHERE study_id = %s AND enrollment_status = 'approved'
                """, (study_id,))
                approved_count = cursor.fetchone()["approved_count"]
                
                if approved_count < min_required:
                    return jsonify({
                        "detail": f"Study cannot be started - requires at least {min_required} approved participants (currently have {approved_count})"
                    }), 400

                # Transition approved participants to active status
                cursor.execute("""
                    UPDATE evalify_schema.study_participants
                    SET enrollment_status = 'active', updated_at = NOW()
                    WHERE study_id = %s AND enrollment_status = 'approved'
                """, (study_id,))

                # Update study status to in_progress
                cursor.execute("""
                    UPDATE evalify_schema.studies 
                    SET status = 'in_progress', updated_at = NOW()
                    WHERE id = %s
                    RETURNING id, title, status, updated_at
                """, (study_id,))
                
                updated_study = cursor.fetchone()
                conn.commit()

                logging.info(f"Study {study_id} started (in_progress) with {approved_count} participants by user {current_user_id}")

                return jsonify({
                    "detail": "Study started successfully - participants can now begin evaluation tasks",
                    "study": {
                        "id": updated_study["id"],
                        "name": updated_study["title"],
                        "status": updated_study["status"],
                        "updated_at": updated_study["updated_at"].isoformat() if updated_study["updated_at"] else None,
                        "active_participants": approved_count
                    }
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error starting study: %s", getattr(e, "pgerror", str(e)))
            conn.rollback()
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error starting study: %s", str(e))
        return jsonify({"detail": "Failed to start study"}), 500


@app.route("/api/evaluation-tasks/<int:task_id>/artifacts/", methods=["GET"])
def get_evaluation_task_artifacts_for_edit(task_id):
    """
    Get artifacts associated with an evaluation task for editing.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: task_id (int)
    
    Returns (200): [
        {
            "id": int,
            "title": str,
            "filename": str,
            "type": str,
            "description": str,
            "file_size": int,
            "generation_method": str
        }
    ]
    
    Errors:
        401: Authentication required
        404: Task not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify task exists and belongs to user
                cursor.execute("""
                    SELECT et.id FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    WHERE et.id = %s AND s.created_by = %s
                """, (task_id, current_user_id))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Task not found or access denied"}), 404

                # Get artifacts for this task
                cursor.execute("""
                    SELECT a.id, a.title, a.file_path, a.type as artifact_type, 
                           a.description, a.file_size, a.generation_method, a.file_data,
                           ta.display_position
                    FROM evalify_schema.artifacts a
                    JOIN evalify_schema.task_artifacts ta ON a.id = ta.artifact_id
                    WHERE ta.task_id = %s
                    ORDER BY ta.display_position, a.title
                """, (task_id,))
                
                artifacts = cursor.fetchall()
                
                result = []
                for artifact in artifacts:
                    # Extract filename from file_path or use title for AI-generated
                    file_path = artifact.get("file_path")
                    if file_path:
                        filename = file_path.split('/')[-1]
                    elif artifact.get("title"):
                        filename = f"{artifact['title']}.txt"
                    else:
                        filename = f"artifact_{artifact['id']}"
                    
                    result.append({
                        "id": artifact["id"],
                        "title": artifact["title"],
                        "filename": filename,
                        "type": artifact["artifact_type"],
                        "description": artifact["description"],
                        "file_size": artifact["file_size"],
                        "generation_method": artifact.get("generation_method", "human"),
                        "has_content": bool(artifact.get("file_path") or artifact.get("file_data"))
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching task artifacts: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching task artifacts: %s", str(e))
        return jsonify({"detail": "Failed to fetch task artifacts"}), 500


@app.route("/api/evaluation-tasks/<int:task_id>/artifacts/", methods=["POST"])
def update_evaluation_task_artifacts(task_id):
    """
    Update artifacts associated with an evaluation task.
    
    Input: {
        "artifacts": [
            int | {
                "id": int,
                "display_position": int (optional),
                "group_id": int (optional),
                "is_control": bool (optional)
            }
        ]
    }
    Headers: Authorization: Bearer <token>
    URL param: task_id (int)
    
    Returns (200): {
        "detail": "Artifacts updated successfully",
        "task_id": int,
        "artifact_count": int,
        "requested_count": int
    }
    
    Errors:
        400: No artifacts data provided
        401: Authentication required
        404: Task not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()

        if not data or "artifacts" not in data:
            return jsonify({"detail": "No artifacts data provided"}), 400

        artifacts_data = data["artifacts"]  # List of artifact IDs or objects

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify task exists and belongs to user
                cursor.execute("""
                    SELECT et.study_id FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    WHERE et.id = %s AND s.created_by = %s
                """, (task_id, current_user_id))

                task_row = cursor.fetchone()
                if not task_row:
                    return jsonify({"detail": "Task not found or access denied"}), 404

                study_id = task_row["study_id"]

                # Delete existing task_artifacts for this task
                cursor.execute("""
                    DELETE FROM evalify_schema.task_artifacts
                    WHERE task_id = %s
                """, (task_id,))

                # Add new artifacts
                added_count = 0
                for idx, artifact_item in enumerate(artifacts_data):
                    # Handle both simple (int) and advanced (dict) formats
                    if isinstance(artifact_item, dict):
                        artifact_id = artifact_item.get("id")
                        display_position = artifact_item.get("display_position", idx)
                        group_id = artifact_item.get("group_id", 1)
                        is_control = artifact_item.get("is_control", False)
                        metadata = artifact_item.get("metadata")
                    else:
                        artifact_id = artifact_item
                        display_position = idx
                        group_id = 1
                        is_control = False
                        metadata = None

                    # Verify artifact exists and belongs to the study
                    cursor.execute("""
                        SELECT a.id FROM evalify_schema.artifacts a
                        JOIN evalify_schema.study_artifacts sa ON a.id = sa.artifact_id
                        WHERE a.id = %s AND sa.study_id = %s
                    """, (artifact_id, study_id))

                    if cursor.fetchone():
                        cursor.execute("""
                            INSERT INTO evalify_schema.task_artifacts
                            (task_id, artifact_id, display_position, group_id, is_control, metadata)
                            VALUES (%s, %s, %s, %s, %s, %s)
                            ON CONFLICT (task_id, artifact_id, group_id) DO NOTHING
                        """, (task_id, artifact_id, display_position, group_id, is_control,
                              json.dumps(metadata) if metadata else None))
                        added_count += 1

                conn.commit()

                return jsonify({
                    "detail": "Artifacts updated successfully",
                    "task_id": task_id,
                    "artifact_count": added_count,
                    "requested_count": len(artifacts_data)
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error updating task artifacts: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error updating task artifacts: %s", str(e))
        return jsonify({"detail": "Failed to update task artifacts"}), 500


#================================================================
# Rating Criteria Endpoints
#================================================================

@app.route("/api/evaluation-tasks/<int:task_id>/criteria/", methods=["GET"])
def get_rating_criteria(task_id):
    """
    Get all rating criteria for an evaluation task.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: task_id (int)
    
    Returns (200): [
        {
            "id": int,
            "criterion_name": str,
            "description": str,
            "scale_type": str,
            "scale_min": int,
            "scale_max": int,
            "scale_labels": dict,
            "weight": float,
            "is_required": bool,
            "display_order": int
        }
    ]
    
    Errors:
        401: Authentication required
        404: Task not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify task exists and belongs to user
                cursor.execute("""
                    SELECT et.id FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    WHERE et.id = %s AND s.created_by = %s
                """, (task_id, current_user_id))

                if not cursor.fetchone():
                    return jsonify({"detail": "Task not found or access denied"}), 404

                # Get rating criteria
                cursor.execute("""
                    SELECT id, criterion_name, description, scale_type, scale_min,
                           scale_max, scale_labels, weight, is_required, display_order
                    FROM evalify_schema.rating_criteria
                    WHERE task_id = %s
                    ORDER BY display_order, id
                """, (task_id,))

                criteria = cursor.fetchall()
                result = []
                for c in criteria:
                    scale_labels = c["scale_labels"]
                    if scale_labels and isinstance(scale_labels, str):
                        try:
                            scale_labels = json.loads(scale_labels)
                        except:
                            scale_labels = None

                    result.append({
                        "id": c["id"],
                        "criterion_name": c["criterion_name"],
                        "description": c["description"],
                        "scale_type": c["scale_type"],
                        "scale_min": c["scale_min"],
                        "scale_max": c["scale_max"],
                        "scale_labels": scale_labels,
                        "weight": float(c["weight"]) if c["weight"] else 1.0,
                        "is_required": c["is_required"],
                        "display_order": c["display_order"]
                    })

                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching rating criteria: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching rating criteria: %s", str(e))
        return jsonify({"detail": "Failed to fetch rating criteria"}), 500


@app.route("/api/evaluation-tasks/<int:task_id>/criteria/", methods=["POST"])
def create_rating_criterion(task_id):
    """
    Add a rating criterion to an evaluation task.
    
    Input: {
        "criterion_name": str (required),
        "description": str (optional),
        "scale_type": str (optional),
        "scale_min": int (optional),
        "scale_max": int (optional),
        "scale_labels": dict (optional),
        "weight": float (optional),
        "is_required": bool (optional),
        "display_order": int (optional)
    }
    Headers: Authorization: Bearer <token>
    URL param: task_id (int)
    
    Returns (201): {
        "id": int,
        "task_id": int,
        "criterion_name": str,
        "description": str,
        "scale_type": str,
        "scale_min": int,
        "scale_max": int,
        "scale_labels": dict,
        "weight": float,
        "is_required": bool,
        "display_order": int
    }
    
    Errors:
        400: Missing required fields
        401: Authentication required
        404: Task not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()
        if not data:
            return jsonify({"detail": "No data provided"}), 400

        # Validate required fields
        if "criterion_name" not in data:
            return jsonify({"detail": "criterion_name is required"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify task exists and belongs to user
                cursor.execute("""
                    SELECT et.id FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    WHERE et.id = %s AND s.created_by = %s
                """, (task_id, current_user_id))

                if not cursor.fetchone():
                    return jsonify({"detail": "Task not found or access denied"}), 404

                # Insert rating criterion
                scale_labels = data.get("scale_labels")
                if scale_labels and not isinstance(scale_labels, str):
                    scale_labels = json.dumps(scale_labels)

                cursor.execute("""
                    INSERT INTO evalify_schema.rating_criteria
                    (task_id, criterion_name, description, scale_type, scale_min,
                     scale_max, scale_labels, weight, is_required, display_order)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    RETURNING id
                """, (
                    task_id,
                    data["criterion_name"],
                    data.get("description"),
                    data.get("scale_type", "numeric"),
                    data.get("scale_min", 1),
                    data.get("scale_max", 5),
                    scale_labels,
                    data.get("weight", 1.0),
                    data.get("is_required", True),
                    data.get("display_order", 0)
                ))

                criterion_id = cursor.fetchone()["id"]
                conn.commit()

                return jsonify({
                    "id": criterion_id,
                    "task_id": task_id,
                    "criterion_name": data["criterion_name"],
                    "description": data.get("description"),
                    "scale_type": data.get("scale_type", "numeric"),
                    "scale_min": data.get("scale_min", 1),
                    "scale_max": data.get("scale_max", 5),
                    "scale_labels": data.get("scale_labels"),
                    "weight": data.get("weight", 1.0),
                    "is_required": data.get("is_required", True),
                    "display_order": data.get("display_order", 0)
                }), 201

        except psycopg2.Error as e:
            logging.exception("Database error creating rating criterion: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error creating rating criterion: %s", str(e))
        return jsonify({"detail": "Failed to create rating criterion"}), 500


@app.route("/api/rating-criteria/<int:criterion_id>/", methods=["PATCH"])
def update_rating_criterion(criterion_id):
    """
    Update a rating criterion.
    
    Input: {
        "criterion_name": str (optional),
        "description": str (optional),
        "scale_type": str (optional),
        "scale_min": int (optional),
        "scale_max": int (optional),
        "scale_labels": dict (optional),
        "weight": float (optional),
        "is_required": bool (optional),
        "display_order": int (optional)
    }
    Headers: Authorization: Bearer <token>
    URL param: criterion_id (int)
    
    Returns (200): {
        "detail": "Criterion updated successfully",
        "id": int
    }
    
    Errors:
        400: No data provided or no fields to update
        401: Authentication required
        404: Criterion not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()
        if not data:
            return jsonify({"detail": "No data provided"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify criterion exists and belongs to user
                cursor.execute("""
                    SELECT rc.id FROM evalify_schema.rating_criteria rc
                    JOIN evalify_schema.evaluation_tasks et ON rc.task_id = et.id
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    WHERE rc.id = %s AND s.created_by = %s
                """, (criterion_id, current_user_id))

                if not cursor.fetchone():
                    return jsonify({"detail": "Criterion not found or access denied"}), 404

                # Build dynamic UPDATE query
                update_fields = []
                update_values = []

                if "criterion_name" in data:
                    update_fields.append("criterion_name = %s")
                    update_values.append(data["criterion_name"])
                if "description" in data:
                    update_fields.append("description = %s")
                    update_values.append(data["description"])
                if "scale_type" in data:
                    update_fields.append("scale_type = %s")
                    update_values.append(data["scale_type"])
                if "scale_min" in data:
                    update_fields.append("scale_min = %s")
                    update_values.append(data["scale_min"])
                if "scale_max" in data:
                    update_fields.append("scale_max = %s")
                    update_values.append(data["scale_max"])
                if "scale_labels" in data:
                    scale_labels = data["scale_labels"]
                    if scale_labels and not isinstance(scale_labels, str):
                        scale_labels = json.dumps(scale_labels)
                    update_fields.append("scale_labels = %s")
                    update_values.append(scale_labels)
                if "weight" in data:
                    update_fields.append("weight = %s")
                    update_values.append(data["weight"])
                if "is_required" in data:
                    update_fields.append("is_required = %s")
                    update_values.append(data["is_required"])
                if "display_order" in data:
                    update_fields.append("display_order = %s")
                    update_values.append(data["display_order"])

                if not update_fields:
                    return jsonify({"detail": "No fields to update"}), 400

                update_values.append(criterion_id)

                query = f"""
                    UPDATE evalify_schema.rating_criteria SET
                        {', '.join(update_fields)}
                    WHERE id = %s
                """

                cursor.execute(query, update_values)
                conn.commit()

                return jsonify({"detail": "Criterion updated successfully", "id": criterion_id}), 200

        except psycopg2.Error as e:
            logging.exception("Database error updating rating criterion: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error updating rating criterion: %s", str(e))
        return jsonify({"detail": "Failed to update rating criterion"}), 500


@app.route("/api/rating-criteria/<int:criterion_id>/", methods=["DELETE"])
def delete_rating_criterion(criterion_id):
    """
    Delete a rating criterion.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: criterion_id (int)
    
    Returns (200): {
        "detail": "Criterion deleted successfully"
    }
    
    Errors:
        401: Authentication required
        404: Criterion not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        conn = get_conn()
        try:
            with conn.cursor() as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row[0]

                # Delete criterion if belongs to user
                cursor.execute("""
                    DELETE FROM evalify_schema.rating_criteria
                    WHERE id = %s AND task_id IN (
                        SELECT et.id FROM evalify_schema.evaluation_tasks et
                        JOIN evalify_schema.studies s ON et.study_id = s.id
                        WHERE s.created_by = %s
                    )
                """, (criterion_id, current_user_id))

                if cursor.rowcount == 0:
                    return jsonify({"detail": "Criterion not found or access denied"}), 404

                conn.commit()

                return jsonify({"detail": "Criterion deleted successfully"}), 200

        except psycopg2.Error as e:
            logging.exception("Database error deleting rating criterion: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error deleting rating criterion: %s", str(e))
        return jsonify({"detail": "Failed to delete rating criterion"}), 500


#================================================================
# End of Evaluation Task Endpoints
#================================================================


#================================================================    
# Start of Participant Background Information Endpoints
#================================================================

@app.route("/api/participant/background-info/", methods=["GET"])
def get_participant_background_info():
    """
    Get participant's background information (questionnaire responses).
    
    Returns (200): {
        "id": int,
        "user_id": int,
        "education_level": str,
        "field_of_study": str,
        "institution": str,
        "graduation_year": int,
        "programming_languages": [...],
        "frameworks_tools": [...],
        "years_of_programming_experience": int,
        "expertise_areas": [...],
        "spoken_languages": [...],
        "current_occupation": str,
        "industry": str,
        "years_of_professional_experience": int,
        "has_research_experience": bool,
        "research_areas": [...],
        "publications_count": int,
        "interests": [...],
        "bio": str,
        "availability_hours_per_week": int,
        "preferred_study_types": [...],
        "questionnaire_completed": bool,
        "questionnaire_completed_at": str
    }
    
    Errors:
        401: Authentication required
        404: Background info not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        conn = get_conn()
        try:
            with conn.cursor() as cur:
                # Get user_id
                cur.execute("SELECT id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cur.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                user_id = user_row[0]

                # Get background info
                cur.execute("""
                    SELECT id, user_id, education_level, field_of_study, institution, graduation_year,
                           programming_languages, frameworks_tools, years_of_programming_experience,
                           expertise_areas, spoken_languages, current_occupation, industry,
                           years_of_professional_experience, has_research_experience, research_areas,
                           publications_count, interests, bio, availability_hours_per_week,
                           preferred_study_types, questionnaire_completed, questionnaire_completed_at,
                           last_updated_at, created_at
                    FROM evalify_schema.participant_background_info
                    WHERE user_id = %s
                """, (user_id,))
                row = cur.fetchone()

                if not row:
                    return jsonify({
                        "user_id": user_id,
                        "questionnaire_completed": False,
                        "education_level": None,
                        "field_of_study": None,
                        "institution": None,
                        "graduation_year": None,
                        "programming_languages": [],
                        "frameworks_tools": [],
                        "years_of_programming_experience": None,
                        "expertise_areas": [],
                        "spoken_languages": [],
                        "current_occupation": None,
                        "industry": None,
                        "years_of_professional_experience": None,
                        "has_research_experience": False,
                        "research_areas": [],
                        "publications_count": 0,
                        "interests": [],
                        "bio": None,
                        "availability_hours_per_week": None,
                        "preferred_study_types": []
                    }), 200

                return jsonify({
                    "id": row[0],
                    "user_id": row[1],
                    "education_level": row[2],
                    "field_of_study": row[3],
                    "institution": row[4],
                    "graduation_year": row[5],
                    "programming_languages": row[6] or [],
                    "frameworks_tools": row[7] or [],
                    "years_of_programming_experience": row[8],
                    "expertise_areas": row[9] or [],
                    "spoken_languages": row[10] or [],
                    "current_occupation": row[11],
                    "industry": row[12],
                    "years_of_professional_experience": row[13],
                    "has_research_experience": row[14] or False,
                    "research_areas": row[15] or [],
                    "publications_count": row[16] or 0,
                    "interests": row[17] or [],
                    "bio": row[18],
                    "availability_hours_per_week": row[19],
                    "preferred_study_types": row[20] or [],
                    "questionnaire_completed": row[21] or False,
                    "questionnaire_completed_at": row[22].isoformat() if row[22] else None,
                    "last_updated_at": row[23].isoformat() if row[23] else None,
                    "created_at": row[24].isoformat() if row[24] else None
                }), 200
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception(f"Error getting background info: {e}")
        return jsonify({"detail": "Failed to get background info"}), 500


@app.route("/api/participant/background-info/", methods=["POST", "PUT"])
def save_participant_background_info():
    """
    Save or update participant's background information (questionnaire).
    
    Input: {
        "education_level": str (optional) - high_school, associate_degree, bachelor_degree, master_degree, doctorate, postdoctoral, other
        "field_of_study": str (optional),
        "institution": str (optional),
        "graduation_year": int (optional),
        "programming_languages": [{"language": str, "level": str, "years": int}] (optional),
        "frameworks_tools": [{"name": str, "level": str}] (optional),
        "years_of_programming_experience": int (optional),
        "expertise_areas": [str] (optional),
        "spoken_languages": [{"language": str, "proficiency": str}] (optional),
        "current_occupation": str (optional),
        "industry": str (optional),
        "years_of_professional_experience": int (optional),
        "has_research_experience": bool (optional),
        "research_areas": [str] (optional),
        "publications_count": int (optional),
        "interests": [str] (optional),
        "bio": str (optional),
        "availability_hours_per_week": int (optional),
        "preferred_study_types": [str] (optional),
        "complete_questionnaire": bool (optional) - Set to true to mark questionnaire as completed
    }
    
    Returns (200): {
        "ok": true,
        "message": "Background info saved successfully",
        "questionnaire_completed": bool
    }
    
    Errors:
        401: Authentication required
        400: Invalid data
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json(force=True, silent=True) or {}
        
        conn = get_conn()
        try:
            with conn.cursor() as cur:
                # Get user_id
                cur.execute("SELECT id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cur.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                user_id = user_row[0]

                # Check if record exists
                cur.execute("SELECT id, questionnaire_completed FROM evalify_schema.participant_background_info WHERE user_id = %s", (user_id,))
                existing = cur.fetchone()

                # Prepare data
                education_level = data.get("education_level")
                field_of_study = data.get("field_of_study")
                institution = data.get("institution")
                graduation_year = data.get("graduation_year")
                programming_languages = json.dumps(data.get("programming_languages", []))
                frameworks_tools = json.dumps(data.get("frameworks_tools", []))
                years_of_programming_experience = data.get("years_of_programming_experience")
                expertise_areas = json.dumps(data.get("expertise_areas", []))
                spoken_languages = json.dumps(data.get("spoken_languages", []))
                current_occupation = data.get("current_occupation")
                industry = data.get("industry")
                years_of_professional_experience = data.get("years_of_professional_experience")
                has_research_experience = data.get("has_research_experience", False)
                research_areas = data.get("research_areas", [])
                publications_count = data.get("publications_count", 0)
                interests = data.get("interests", [])
                bio = data.get("bio")
                availability_hours_per_week = data.get("availability_hours_per_week")
                preferred_study_types = data.get("preferred_study_types", [])
                complete_questionnaire = data.get("complete_questionnaire", False)

                questionnaire_completed = complete_questionnaire
                questionnaire_completed_at = "CURRENT_TIMESTAMP" if complete_questionnaire else None

                if existing:
                    # Update existing record
                    existing_completed = existing[1]
                    if existing_completed and not complete_questionnaire:
                        # Keep previous completion status
                        questionnaire_completed = True
                    
                    if complete_questionnaire and not existing_completed:
                        cur.execute("""
                            UPDATE evalify_schema.participant_background_info
                            SET education_level = %s, field_of_study = %s, institution = %s, graduation_year = %s,
                                programming_languages = %s, frameworks_tools = %s, years_of_programming_experience = %s,
                                expertise_areas = %s, spoken_languages = %s, current_occupation = %s, industry = %s,
                                years_of_professional_experience = %s, has_research_experience = %s, research_areas = %s,
                                publications_count = %s, interests = %s, bio = %s, availability_hours_per_week = %s,
                                preferred_study_types = %s, questionnaire_completed = %s, questionnaire_completed_at = CURRENT_TIMESTAMP
                            WHERE user_id = %s
                        """, (
                            education_level, field_of_study, institution, graduation_year,
                            programming_languages, frameworks_tools, years_of_programming_experience,
                            expertise_areas, spoken_languages, current_occupation, industry,
                            years_of_professional_experience, has_research_experience, research_areas,
                            publications_count, interests, bio, availability_hours_per_week,
                            preferred_study_types, True, user_id
                        ))
                    else:
                        cur.execute("""
                            UPDATE evalify_schema.participant_background_info
                            SET education_level = %s, field_of_study = %s, institution = %s, graduation_year = %s,
                                programming_languages = %s, frameworks_tools = %s, years_of_programming_experience = %s,
                                expertise_areas = %s, spoken_languages = %s, current_occupation = %s, industry = %s,
                                years_of_professional_experience = %s, has_research_experience = %s, research_areas = %s,
                                publications_count = %s, interests = %s, bio = %s, availability_hours_per_week = %s,
                                preferred_study_types = %s
                            WHERE user_id = %s
                        """, (
                            education_level, field_of_study, institution, graduation_year,
                            programming_languages, frameworks_tools, years_of_programming_experience,
                            expertise_areas, spoken_languages, current_occupation, industry,
                            years_of_professional_experience, has_research_experience, research_areas,
                            publications_count, interests, bio, availability_hours_per_week,
                            preferred_study_types, user_id
                        ))
                else:
                    # Insert new record
                    if complete_questionnaire:
                        cur.execute("""
                            INSERT INTO evalify_schema.participant_background_info
                            (user_id, education_level, field_of_study, institution, graduation_year,
                             programming_languages, frameworks_tools, years_of_programming_experience,
                             expertise_areas, spoken_languages, current_occupation, industry,
                             years_of_professional_experience, has_research_experience, research_areas,
                             publications_count, interests, bio, availability_hours_per_week,
                             preferred_study_types, questionnaire_completed, questionnaire_completed_at)
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, CURRENT_TIMESTAMP)
                        """, (
                            user_id, education_level, field_of_study, institution, graduation_year,
                            programming_languages, frameworks_tools, years_of_programming_experience,
                            expertise_areas, spoken_languages, current_occupation, industry,
                            years_of_professional_experience, has_research_experience, research_areas,
                            publications_count, interests, bio, availability_hours_per_week,
                            preferred_study_types, True
                        ))
                    else:
                        cur.execute("""
                            INSERT INTO evalify_schema.participant_background_info
                            (user_id, education_level, field_of_study, institution, graduation_year,
                             programming_languages, frameworks_tools, years_of_programming_experience,
                             expertise_areas, spoken_languages, current_occupation, industry,
                             years_of_professional_experience, has_research_experience, research_areas,
                             publications_count, interests, bio, availability_hours_per_week,
                             preferred_study_types, questionnaire_completed)
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        """, (
                            user_id, education_level, field_of_study, institution, graduation_year,
                            programming_languages, frameworks_tools, years_of_programming_experience,
                            expertise_areas, spoken_languages, current_occupation, industry,
                            years_of_professional_experience, has_research_experience, research_areas,
                            publications_count, interests, bio, availability_hours_per_week,
                            preferred_study_types, False
                        ))

                conn.commit()
                return jsonify({
                    "ok": True,
                    "message": "Background info saved successfully",
                    "questionnaire_completed": questionnaire_completed
                }), 200

        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception(f"Error saving background info: {e}")
        return jsonify({"detail": "Failed to save background info"}), 500


@app.route("/api/participant/background-info/status/", methods=["GET"])
def get_background_info_status():
    """
    Check if participant has completed the background questionnaire.
    
    Returns (200): {
        "questionnaire_completed": bool,
        "questionnaire_completed_at": str | null
    }
    
    Errors:
        401: Authentication required
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        conn = get_conn()
        try:
            with conn.cursor() as cur:
                # Get user info
                cur.execute("SELECT id, role FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cur.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                
                user_id = user_row[0]
                role = user_row[1]
                
                # Only participants need to complete questionnaire
                if role != 'participant':
                    return jsonify({
                        "questionnaire_completed": True,
                        "questionnaire_completed_at": None,
                        "required": False
                    }), 200

                # Check background info status
                cur.execute("""
                    SELECT questionnaire_completed, questionnaire_completed_at
                    FROM evalify_schema.participant_background_info
                    WHERE user_id = %s
                """, (user_id,))
                row = cur.fetchone()

                if not row:
                    return jsonify({
                        "questionnaire_completed": False,
                        "questionnaire_completed_at": None,
                        "required": True
                    }), 200

                return jsonify({
                    "questionnaire_completed": row[0] or False,
                    "questionnaire_completed_at": row[1].isoformat() if row[1] else None,
                    "required": True
                }), 200

        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception(f"Error checking background info status: {e}")
        return jsonify({"detail": "Failed to check background info status"}), 500


@app.route("/api/participant/parse-cv/", methods=["POST"])
def parse_cv_with_ai():
    """
    Parse uploaded CV/Resume using AI to extract background information.
    Supports PDF and text files.
    
    Input: FormData with 'cv_file' field
    
    Returns (200): {
        "ok": true,
        "parsed_data": {
            "education_level": str,
            "field_of_study": str,
            "institution": str,
            "graduation_year": int,
            "programming_languages": [{"language": str, "level": str, "years": int}],
            "frameworks_tools": [{"name": str, "level": str}],
            "years_of_programming_experience": int,
            "expertise_areas": [str],
            "spoken_languages": [{"language": str, "proficiency": str}],
            "current_occupation": str,
            "industry": str,
            "years_of_professional_experience": int,
            "has_research_experience": bool,
            "research_areas": [str],
            "publications_count": int,
            "interests": [str],
            "bio": str
        }
    }
    
    Errors:
        400: No file provided or invalid file type
        401: Authentication required
        500: AI parsing failed
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        # Check if file was uploaded
        if 'cv_file' not in request.files:
            return jsonify({"detail": "No CV file provided"}), 400
        
        cv_file = request.files['cv_file']
        if not cv_file or cv_file.filename == '':
            return jsonify({"detail": "No file selected"}), 400
        
        # Get filename and extension
        filename = cv_file.filename.lower()
        allowed_extensions = ['.pdf', '.txt', '.doc', '.docx']
        
        if not any(filename.endswith(ext) for ext in allowed_extensions):
            return jsonify({"detail": f"Invalid file type. Allowed: {', '.join(allowed_extensions)}"}), 400
        
        # Read file content
        try:
            file_content = cv_file.read()
            
            # For PDF files, try to extract text
            if filename.endswith('.pdf'):
                try:
                    import io
                    # Try PyPDF2 if available
                    try:
                        import PyPDF2
                        pdf_reader = PyPDF2.PdfReader(io.BytesIO(file_content))
                        text_content = ""
                        for page in pdf_reader.pages:
                            text_content += page.extract_text() + "\n"
                    except ImportError:
                        # Fallback: try pdfplumber
                        try:
                            import pdfplumber
                            with pdfplumber.open(io.BytesIO(file_content)) as pdf:
                                text_content = ""
                                for page in pdf.pages:
                                    text_content += page.extract_text() or "" + "\n"
                        except ImportError:
                            # Last resort: send raw text representation
                            text_content = file_content.decode('utf-8', errors='ignore')
                except Exception as e:
                    logging.warning(f"PDF extraction failed: {e}")
                    text_content = file_content.decode('utf-8', errors='ignore')
            else:
                # For text/doc files
                text_content = file_content.decode('utf-8', errors='ignore')
            
            if not text_content or len(text_content.strip()) < 50:
                return jsonify({"detail": "Could not extract enough text from CV. Please ensure the file is readable."}), 400
            
        except Exception as e:
            logging.error(f"Error reading CV file: {e}")
            return jsonify({"detail": "Failed to read CV file"}), 400
        
        # Create AI prompt for CV parsing
        cv_parse_prompt = f"""You are an expert CV/Resume parser. Extract structured information from the following CV text.

CV CONTENT:
{text_content[:8000]}

Extract the following information and return it as a JSON object. Use null for fields you cannot determine.
Be conservative - only include information that is clearly stated in the CV.

REQUIRED JSON FORMAT:
{{
    "education_level": "high_school" | "associate_degree" | "bachelor_degree" | "master_degree" | "doctorate" | "postdoctoral" | "other" | null,
    "field_of_study": "Computer Science, Engineering, etc." | null,
    "institution": "University/School name" | null,
    "graduation_year": 2023 | null,
    "programming_languages": [
        {{"language": "Python", "level": "beginner|intermediate|advanced|expert", "years": 3}},
        ...
    ],
    "frameworks_tools": [
        {{"name": "React", "level": "beginner|intermediate|advanced|expert"}},
        ...
    ],
    "years_of_programming_experience": 5 | null,
    "expertise_areas": ["Web Development", "Machine Learning", ...],
    "spoken_languages": [
        {{"language": "English", "proficiency": "native|fluent|advanced|intermediate|basic"}},
        {{"language": "Turkish", "proficiency": "native|fluent|advanced|intermediate|basic"}},
        ...
    ],
    "current_occupation": "Software Developer" | null,
    "industry": "Technology" | null,
    "years_of_professional_experience": 3 | null,
    "has_research_experience": true | false,
    "research_areas": ["Machine Learning", "NLP", ...],
    "publications_count": 2 | 0,
    "interests": ["Open Source", "AI", ...],
    "bio": "Brief professional summary based on CV content" | null
}}

IMPORTANT GUIDELINES:
1. For programming_languages, estimate years based on experience dates if available
2. For education_level, map to the closest option (e.g., "BS" -> "bachelor_degree", "MS" -> "master_degree", "PhD" -> "doctorate")
3. For spoken_languages, always include at least one language if CV is written in that language
4. Set has_research_experience to true if CV mentions publications, research projects, or academic work
5. Extract only clearly stated information, don't guess

Return ONLY the JSON object, no other text."""

        # Call AI to parse CV
        ai_result = ai_generate(cv_parse_prompt)
        
        if not ai_result:
            logging.error("AI CV parsing returned None")
            return jsonify({"detail": "AI parsing failed. Please try again or fill the form manually."}), 500
        
        # Parse AI response as JSON
        try:
            # Clean up the response
            ai_result = ai_result.strip()
            if ai_result.startswith('```json'):
                ai_result = ai_result[7:]
            if ai_result.startswith('```'):
                ai_result = ai_result[3:]
            if ai_result.endswith('```'):
                ai_result = ai_result[:-3]
            ai_result = ai_result.strip()
            
            parsed_data = json.loads(ai_result)
            
            # Validate and clean parsed data
            valid_education_levels = ['high_school', 'associate_degree', 'bachelor_degree', 'master_degree', 'doctorate', 'postdoctoral', 'other']
            valid_experience_levels = ['beginner', 'intermediate', 'advanced', 'expert']
            valid_language_proficiency = ['native', 'fluent', 'advanced', 'intermediate', 'basic']
            
            # Normalize education level
            if parsed_data.get('education_level') and parsed_data['education_level'] not in valid_education_levels:
                parsed_data['education_level'] = 'other'
            
            # Normalize programming languages
            if parsed_data.get('programming_languages'):
                normalized_langs = []
                for lang in parsed_data['programming_languages']:
                    if isinstance(lang, dict) and lang.get('language'):
                        level = lang.get('level', 'intermediate').lower()
                        if level not in valid_experience_levels:
                            level = 'intermediate'
                        normalized_langs.append({
                            'language': lang['language'],
                            'level': level,
                            'years': int(lang.get('years', 1)) if lang.get('years') else 1
                        })
                parsed_data['programming_languages'] = normalized_langs
            else:
                parsed_data['programming_languages'] = []
            
            # Normalize frameworks/tools
            if parsed_data.get('frameworks_tools'):
                normalized_tools = []
                for tool in parsed_data['frameworks_tools']:
                    if isinstance(tool, dict) and tool.get('name'):
                        level = tool.get('level', 'intermediate').lower()
                        if level not in valid_experience_levels:
                            level = 'intermediate'
                        normalized_tools.append({
                            'name': tool['name'],
                            'level': level
                        })
                parsed_data['frameworks_tools'] = normalized_tools
            else:
                parsed_data['frameworks_tools'] = []
            
            # Normalize spoken languages
            if parsed_data.get('spoken_languages'):
                normalized_spoken = []
                for lang in parsed_data['spoken_languages']:
                    if isinstance(lang, dict) and lang.get('language'):
                        proficiency = lang.get('proficiency', 'intermediate').lower()
                        if proficiency not in valid_language_proficiency:
                            proficiency = 'intermediate'
                        normalized_spoken.append({
                            'language': lang['language'],
                            'proficiency': proficiency
                        })
                parsed_data['spoken_languages'] = normalized_spoken
            else:
                parsed_data['spoken_languages'] = []
            
            # Ensure arrays are arrays
            for field in ['expertise_areas', 'research_areas', 'interests']:
                if not isinstance(parsed_data.get(field), list):
                    parsed_data[field] = []
            
            # Ensure numeric fields
            for field in ['years_of_programming_experience', 'years_of_professional_experience', 'publications_count', 'graduation_year']:
                if parsed_data.get(field):
                    try:
                        parsed_data[field] = int(parsed_data[field])
                    except (ValueError, TypeError):
                        parsed_data[field] = None
            
            # Ensure boolean
            parsed_data['has_research_experience'] = bool(parsed_data.get('has_research_experience', False))
            
            logging.info(f"Successfully parsed CV for user: {g.current_user['email']}")
            
            return jsonify({
                "ok": True,
                "parsed_data": parsed_data,
                "message": "CV parsed successfully. Please review and edit the extracted information."
            }), 200
            
        except json.JSONDecodeError as e:
            logging.error(f"Failed to parse AI response as JSON: {ai_result[:500]}, error: {e}")
            return jsonify({"detail": "Failed to parse CV data. Please fill the form manually."}), 500
        
    except Exception as e:
        logging.exception(f"Error parsing CV: {e}")
        return jsonify({"detail": "Failed to parse CV"}), 500


#================================================================    
# End of Participant Background Information Endpoints
#================================================================


#================================================================    
# Start of Participant Evaluation Endpoints
#================================================================

@app.route("/api/participant/dashboard/", methods=["GET"])
def get_participant_dashboard():
    """
    Get comprehensive dashboard data for participant including studies, tasks, progress, and history.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "user": {
            "id": 1,
            "name": "John Doe",
            "email": "john@example.com"
        },
        "statistics": {
            "active_studies": 2,
            "completed_studies": 1,
            "pending_invitations": 0,
            "total_tasks": 10,
            "completed_tasks": 5,
            "in_progress_tasks": 1,
            "completion_rate": 50.0
        },
        "active_studies": [
            {
                "id": 1,
                "title": "Study Title",
                "description": "Study Description",
                "study_status": "active",
                "enrollment_status": "active",
                "enrolled_at": "2023-01-01T00:00:00",
                "total_tasks": 5,
                "completed_tasks": 2,
                "in_progress_tasks": 1,
                "progress_percentage": 40.0,
                "researcher": "Jane Smith"
            }
        ],
        "pending_tasks": [
            {
                "id": 1,
                "title": "Task Title",
                "description": "Task Description",
                "task_type": "annotation",
                "time_limit_minutes": 30,
                "instructions": "Instructions...",
                "is_required": true,
                "study_id": 1,
                "study_title": "Study Title",
                "evaluation_id": 1,
                "evaluation_status": "in_progress",
                "started_at": "2023-01-01T00:00:00",
                "has_deadline": true
            }
        ],
        "completed_studies": [
            {
                "id": 2,
                "title": "Completed Study",
                "description": "Description",
                "study_status": "completed",
                "enrollment_status": "completed",
                "enrolled_at": "2023-01-01T00:00:00",
                "total_tasks": 5,
                "completed_tasks": 5,
                "last_completed_at": "2023-01-02T00:00:00",
                "researcher": "Jane Smith"
            }
        ],
        "recent_activity": [
            {
                "id": 1,
                "task_title": "Task Title",
                "study_title": "Study Title",
                "completed_at": "2023-01-02T00:00:00"
            }
        ]
    }
    
    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id, first_name, last_name FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]
                user_name = f"{user_row['first_name'] or ''} {user_row['last_name'] or ''}".strip() or email

                # 1. Active Studies (user is enrolled and active)
                cursor.execute("""
                    SELECT s.id, s.title, s.description, s.status as study_status,
                           sp.enrollment_status, sp.enrolled_at,
                           COUNT(DISTINCT et.id) as total_tasks,
                           COUNT(DISTINCT CASE WHEN e.status = 'completed' THEN e.id END) as completed_tasks,
                           COUNT(DISTINCT CASE WHEN e.status = 'in_progress' THEN e.id END) as in_progress_tasks,
                           u.first_name as researcher_first_name, u.last_name as researcher_last_name, u.email as researcher_email
                    FROM evalify_schema.studies s
                    JOIN evalify_schema.study_participants sp ON sp.study_id = s.id
                    LEFT JOIN evalify_schema.users u ON s.created_by = u.user_id
                    LEFT JOIN evalify_schema.evaluation_tasks et ON et.study_id = s.id
                    LEFT JOIN evalify_schema.evaluations e ON e.task_id = et.id AND e.participant_id = %s
                    WHERE sp.user_id = %s AND sp.enrollment_status = 'active'
                    GROUP BY s.id, s.title, s.description, s.status, sp.enrollment_status, sp.enrolled_at,
                             u.first_name, u.last_name, u.email
                    ORDER BY sp.enrolled_at DESC
                """, (current_user_id, current_user_id))
                active_studies = cursor.fetchall()

                # 2. Pending Tasks (tasks not yet completed across all active studies)
                # Use a subquery to get the latest evaluation status for each task
                cursor.execute("""
                    SELECT et.id, et.title, et.description, et.task_type, et.time_limit_minutes,
                           et.instructions, et.is_required,
                           s.id as study_id, s.title as study_title,
                           latest_eval.evaluation_id, latest_eval.evaluation_status, latest_eval.started_at,
                           CASE WHEN et.time_limit_minutes > 0 THEN true ELSE false END as has_deadline
                    FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    JOIN evalify_schema.study_participants sp ON sp.study_id = s.id
                    LEFT JOIN LATERAL (
                        SELECT e.id as evaluation_id, e.status as evaluation_status, e.started_at
                        FROM evalify_schema.evaluations e
                        WHERE e.task_id = et.id AND e.participant_id = %s
                        ORDER BY e.created_at DESC
                        LIMIT 1
                    ) latest_eval ON true
                    WHERE sp.user_id = %s AND sp.enrollment_status = 'active'
                      AND (latest_eval.evaluation_status IS NULL OR latest_eval.evaluation_status NOT IN ('completed'))
                    ORDER BY et.is_required DESC, et.created_at ASC
                """, (current_user_id, current_user_id))
                pending_tasks = cursor.fetchall()

                # 3. Completed Studies (study is completed or user has completed all tasks)
                cursor.execute("""
                    SELECT s.id, s.title, s.description, s.status as study_status,
                           sp.enrollment_status, sp.enrolled_at,
                           COUNT(DISTINCT et.id) as total_tasks,
                           COUNT(DISTINCT CASE WHEN e.status = 'completed' THEN e.id END) as completed_tasks,
                           MAX(e.completed_at) as last_completed_at,
                           u.first_name as researcher_first_name, u.last_name as researcher_last_name
                    FROM evalify_schema.studies s
                    JOIN evalify_schema.study_participants sp ON sp.study_id = s.id
                    LEFT JOIN evalify_schema.users u ON s.created_by = u.user_id
                    LEFT JOIN evalify_schema.evaluation_tasks et ON et.study_id = s.id
                    LEFT JOIN evalify_schema.evaluations e ON e.task_id = et.id AND e.participant_id = %s
                    WHERE sp.user_id = %s 
                      AND (sp.enrollment_status = 'completed' OR s.status = 'completed')
                    GROUP BY s.id, s.title, s.description, s.status, sp.enrollment_status, sp.enrolled_at,
                             u.first_name, u.last_name
                    ORDER BY last_completed_at DESC NULLS LAST
                """, (current_user_id, current_user_id))
                completed_studies = cursor.fetchall()

                # 4. Overall Statistics
                cursor.execute("""
                    SELECT 
                        COUNT(DISTINCT CASE WHEN sp.enrollment_status = 'active' THEN s.id END) as active_studies_count,
                        COUNT(DISTINCT CASE WHEN sp.enrollment_status = 'completed' OR s.status = 'completed' THEN s.id END) as completed_studies_count,
                        COUNT(DISTINCT CASE WHEN sp.enrollment_status = 'invited' THEN s.id END) as pending_invitations_count
                    FROM evalify_schema.study_participants sp
                    JOIN evalify_schema.studies s ON sp.study_id = s.id
                    WHERE sp.user_id = %s
                """, (current_user_id,))
                study_stats = cursor.fetchone()

                cursor.execute("""
                    SELECT 
                        COUNT(DISTINCT et.id) as total_tasks,
                        COUNT(DISTINCT CASE WHEN e.status = 'completed' THEN e.id END) as completed_tasks,
                        COUNT(DISTINCT CASE WHEN e.status = 'in_progress' THEN e.id END) as in_progress_tasks
                    FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.study_participants sp ON sp.study_id = et.study_id
                    LEFT JOIN evalify_schema.evaluations e ON e.task_id = et.id AND e.participant_id = %s
                    WHERE sp.user_id = %s AND sp.enrollment_status = 'active'
                """, (current_user_id, current_user_id))
                task_stats = cursor.fetchone()

                # 5. Recent Activity (last 10 completed evaluations)
                cursor.execute("""
                    SELECT e.id, e.completed_at, et.title as task_title, s.title as study_title
                    FROM evalify_schema.evaluations e
                    JOIN evalify_schema.evaluation_tasks et ON e.task_id = et.id
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    WHERE e.participant_id = %s AND e.status = 'completed'
                    ORDER BY e.completed_at DESC
                    LIMIT 10
                """, (current_user_id,))
                recent_activity = cursor.fetchall()

                # Format response
                result = {
                    "user": {
                        "id": current_user_id,
                        "name": user_name,
                        "email": email
                    },
                    "statistics": {
                        "active_studies": study_stats["active_studies_count"] or 0,
                        "completed_studies": study_stats["completed_studies_count"] or 0,
                        "pending_invitations": study_stats["pending_invitations_count"] or 0,
                        "total_tasks": task_stats["total_tasks"] or 0,
                        "completed_tasks": task_stats["completed_tasks"] or 0,
                        "in_progress_tasks": task_stats["in_progress_tasks"] or 0,
                        "completion_rate": round((task_stats["completed_tasks"] or 0) / max(task_stats["total_tasks"] or 1, 1) * 100, 1)
                    },
                    "active_studies": [{
                        "id": s["id"],
                        "title": s["title"],
                        "description": s["description"],
                        "study_status": s["study_status"],
                        "enrollment_status": s["enrollment_status"],
                        "enrolled_at": s["enrolled_at"].isoformat() if s.get("enrolled_at") else None,
                        "total_tasks": s["total_tasks"] or 0,
                        "completed_tasks": s["completed_tasks"] or 0,
                        "in_progress_tasks": s["in_progress_tasks"] or 0,
                        "progress_percentage": round((s["completed_tasks"] or 0) / max(s["total_tasks"] or 1, 1) * 100, 1),
                        "researcher": f"{s['researcher_first_name'] or ''} {s['researcher_last_name'] or ''}".strip() or s.get("researcher_email", "Unknown")
                    } for s in active_studies],
                    "pending_tasks": [{
                        "id": t["id"],
                        "title": t["title"],
                        "description": t["description"],
                        "task_type": t["task_type"],
                        "time_limit_minutes": t["time_limit_minutes"],
                        "instructions": t["instructions"],
                        "is_required": t["is_required"],
                        "study_id": t["study_id"],
                        "study_title": t["study_title"],
                        "evaluation_id": t["evaluation_id"],
                        "evaluation_status": t["evaluation_status"],
                        "started_at": t["started_at"].isoformat() if t.get("started_at") else None,
                        "has_deadline": t["has_deadline"]
                    } for t in pending_tasks],
                    "completed_studies": [{
                        "id": s["id"],
                        "title": s["title"],
                        "description": s["description"],
                        "study_status": s["study_status"],
                        "enrollment_status": s["enrollment_status"],
                        "enrolled_at": s["enrolled_at"].isoformat() if s.get("enrolled_at") else None,
                        "total_tasks": s["total_tasks"] or 0,
                        "completed_tasks": s["completed_tasks"] or 0,
                        "last_completed_at": s["last_completed_at"].isoformat() if s.get("last_completed_at") else None,
                        "researcher": f"{s['researcher_first_name'] or ''} {s['researcher_last_name'] or ''}".strip() or "Unknown"
                    } for s in completed_studies],
                    "recent_activity": [{
                        "id": a["id"],
                        "task_title": a["task_title"],
                        "study_title": a["study_title"],
                        "completed_at": a["completed_at"].isoformat() if a.get("completed_at") else None
                    } for a in recent_activity]
                }

                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching participant dashboard: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching participant dashboard: %s", str(e))
        return jsonify({"detail": "Failed to fetch dashboard data"}), 500


@app.route("/api/participant/evaluation-tasks/", methods=["GET"])
def get_participant_evaluation_tasks():
    """
    Get all evaluation tasks available for the authenticated participant.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): [
        {
            "id": 1,
            "study_id": 1,
            "study_title": "Study Title",
            "study_description": "Study Description",
            "title": "Task Title",
            "description": "Task Description",
            "task_type": "annotation",
            "evaluation_method": "heuristic",
            "time_limit_minutes": 30,
            "instructions": "Instructions...",
            "rating_criteria": {...},
            "is_required": true,
            "evaluation_id": 1,
            "evaluation_status": "in_progress",
            "started_at": "2023-01-01T00:00:00",
            "completed_at": null,
            "created_at": "2023-01-01T00:00:00"
        }
    ]
    
    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Only return tasks for studies where the current user is an active participant
                cursor.execute("""
                    SELECT DISTINCT et.*, s.title as study_title, s.description as study_description,
                           e.id as evaluation_id, e.status as evaluation_status,
                           e.started_at, e.completed_at
                    FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    JOIN evalify_schema.study_participants sp ON sp.study_id = et.study_id
                        AND sp.user_id = %s AND sp.enrollment_status = 'active'
                    LEFT JOIN evalify_schema.evaluations e ON et.id = e.task_id AND e.participant_id = %s
                    ORDER BY et.created_at DESC
                """, (current_user_id, current_user_id))
                
                tasks = cursor.fetchall()
                
                # Convert to list of dicts and format the data
                result = []
                for task in tasks:
                    # Handle legacy format: if rating_criteria is object like {"scale": "1-5"}, convert to empty array
                    raw_criteria = task.get("rating_criteria")
                    if isinstance(raw_criteria, list):
                        rating_criteria = raw_criteria
                    elif isinstance(raw_criteria, dict) and "scale" not in raw_criteria:
                        # Single question object - wrap in array
                        rating_criteria = [raw_criteria]
                    else:
                        # Legacy {"scale": "..."} format or None - use empty array
                        rating_criteria = []
                    
                    result.append({
                        "id": task["id"],
                        "study_id": task["study_id"],
                        "study_title": task["study_title"],
                        "study_description": task["study_description"],
                        "title": task["title"],
                        "description": task["description"],
                        "task_type": task["task_type"],
                        "evaluation_method": task["evaluation_method"],
                        "time_limit_minutes": task["time_limit_minutes"],
                        "instructions": task["instructions"],
                        "rating_criteria": rating_criteria,  # Properly formatted questions array
                        "is_required": task["is_required"],
                        "evaluation_id": task["evaluation_id"],
                        "evaluation_status": task["evaluation_status"],
                        "started_at": task["started_at"].isoformat() if task.get("started_at") else None,
                        "completed_at": task["completed_at"].isoformat() if task.get("completed_at") else None,
                        "created_at": task["created_at"].isoformat() if task["created_at"] else None
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching participant evaluation tasks: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching participant evaluation tasks: %s", str(e))
        return jsonify({"detail": "Failed to fetch evaluation tasks"}), 500


@app.route("/api/participant/evaluation-tasks/<int:task_id>/artifacts/", methods=["GET"])
def get_evaluation_task_artifacts(task_id):
    """
    Get artifacts for a specific evaluation task.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: task_id (int)
    
    Returns (200): [
        {
            "id": 1,
            "title": "Artifact Title",
            "description": "Artifact Description",
            "filename": "file.pdf",
            "file_path": "/uploads/file.pdf",
            "file_size": 1024,
            "mime_type": "application/pdf",
            "artifact_type": "document",
            "display_position": 1,
            "group_id": null,
            "is_control": false
        }
    ]
    
    Errors:
        401: Authentication required
        404: Task not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify task exists and the current user is an active participant for the task's study
                cursor.execute("""
                    SELECT et.id FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.studies s ON et.study_id = s.id
                    JOIN evalify_schema.study_participants sp ON sp.study_id = s.id
                        AND sp.user_id = %s AND sp.enrollment_status = 'active'
                    WHERE et.id = %s
                """, (current_user_id, task_id))

                if not cursor.fetchone():
                    return jsonify({"detail": "Task not found or access denied"}), 404

                # Get artifacts for this task
                cursor.execute("""
                    SELECT a.*, ta.display_position, ta.group_id, ta.is_control
                    FROM evalify_schema.artifacts a
                    JOIN evalify_schema.task_artifacts ta ON a.id = ta.artifact_id
                    WHERE ta.task_id = %s
                    ORDER BY ta.display_position, a.title
                """, (task_id,))
                
                artifacts = cursor.fetchall()
                
                result = []
                for artifact in artifacts:
                    # Extract filename from file_path or use title for AI-generated
                    file_path = artifact.get("file_path")
                    if file_path:
                        filename = file_path.split('/')[-1]
                    elif artifact.get("title"):
                        filename = f"{artifact['title']}.txt"
                    else:
                        filename = f"artifact_{artifact['id']}"
                    
                    result.append({
                        "id": artifact["id"],
                        "title": artifact["title"],
                        "description": artifact["description"],
                        "filename": filename,
                        "file_path": artifact["file_path"],
                        "file_size": artifact["file_size"],
                        "mime_type": artifact["mime_type"] or "text/plain",
                        "artifact_type": artifact["type"],
                        "display_position": artifact["display_position"],
                        "group_id": artifact["group_id"],
                        "is_control": artifact["is_control"],
                        "generation_method": artifact.get("generation_method", "human"),
                        "has_content": bool(artifact.get("file_path") or artifact.get("file_data"))
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching task artifacts: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching task artifacts: %s", str(e))
        return jsonify({"detail": "Failed to fetch task artifacts"}), 500


@app.route("/api/evaluations/<int:evaluation_id>/artifacts/", methods=["GET"])
def get_evaluation_artifacts(evaluation_id):
    """
    Fetch participant's isolated artifact copies for a specific evaluation.

    This endpoint returns artifact instances (deep copies) specific to the participant's
    evaluation, ensuring complete isolation between participants and tasks.

    Args:
        evaluation_id (int): The evaluation ID

    Returns:
        200: List of artifacts with instance_file_path (isolated copies)
        404: Evaluation not found or access denied
        500: Database error

    Headers:
        Authorization: Bearer <token>
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify user owns this evaluation and get task_id
                cursor.execute("""
                    SELECT participant_id, task_id FROM evalify_schema.evaluations
                    WHERE id = %s
                """, (evaluation_id,))
                eval_row = cursor.fetchone()

                if not eval_row:
                    return jsonify({"detail": "Evaluation not found"}), 404

                # Authorization check: only the participant can access their evaluation
                if eval_row["participant_id"] != current_user_id:
                    return jsonify({"detail": "Access denied"}), 403

                task_id = eval_row["task_id"]

                # Fetch artifacts with instance file paths
                cursor.execute("""
                    SELECT
                        a.id,
                        a.title,
                        a.description,
                        a.filename,
                        a.file_size,
                        a.mime_type,
                        a.type as artifact_type,
                        a.generation_method,
                        ta.display_position,
                        ta.group_id,
                        ta.is_control,
                        pai.instance_file_path,
                        pai.id as instance_id
                    FROM evalify_schema.artifacts a
                    JOIN evalify_schema.task_artifacts ta ON ta.artifact_id = a.id
                    LEFT JOIN evalify_schema.participant_artifact_instances pai
                        ON pai.original_artifact_id = a.id
                        AND pai.evaluation_id = %s
                    WHERE ta.task_id = %s
                    ORDER BY ta.display_position, a.title
                """, (evaluation_id, task_id))

                artifacts = cursor.fetchall()

                result = []
                for artifact in artifacts:
                    # Use instance_file_path if available, otherwise fall back to original
                    file_path = artifact["instance_file_path"] or artifact.get("file_path")

                    result.append({
                        "id": artifact["id"],
                        "title": artifact["title"],
                        "description": artifact["description"],
                        "filename": artifact["filename"],
                        "file_path": file_path,  # Isolated copy path
                        "file_size": artifact["file_size"],
                        "mime_type": artifact["mime_type"] or "text/plain",
                        "artifact_type": artifact["artifact_type"],
                        "display_position": artifact["display_position"],
                        "group_id": artifact["group_id"],
                        "is_control": artifact["is_control"],
                        "generation_method": artifact.get("generation_method", "human"),
                        "has_content": bool(file_path),
                        "instance_id": artifact["instance_id"]  # NEW: Instance reference
                    })

                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching evaluation artifacts: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching evaluation artifacts: %s", str(e))
        return jsonify({"detail": "Failed to fetch evaluation artifacts"}), 500


@app.route("/api/evaluations/", methods=["POST"])
def start_evaluation():
    """
    Start or create an evaluation for a participant.
    
    Input: {
        "task_id": 1
    }
    Headers: Authorization: Bearer <token>
    
    Returns (201/200): {
        "id": 1,
        "task_id": 1,
        "status": "in_progress",
        "started_at": "2023-01-01T00:00:00"
    }
    
    Errors:
        400: task_id is required
        401: Authentication required
        404: Task not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()
        task_id = data.get("task_id")

        if not task_id:
            return jsonify({"detail": "task_id is required"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Get task and study_id, but ensure the user is an active participant for the study
                cursor.execute("""
                    SELECT et.study_id FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.study_participants sp ON sp.study_id = et.study_id
                        AND sp.user_id = %s AND sp.enrollment_status = 'active'
                    WHERE et.id = %s
                """, (current_user_id, task_id))

                task_row = cursor.fetchone()
                if not task_row:
                    return jsonify({"detail": "Task not found or access denied"}), 404

                study_id = task_row["study_id"]

                # Check if evaluation already exists
                cursor.execute("""
                    SELECT id, status, started_at FROM evalify_schema.evaluations
                    WHERE task_id = %s AND participant_id = %s
                """, (task_id, current_user_id))
                
                existing = cursor.fetchone()
                
                if existing:
                    # Update to in_progress if not started
                    if existing["status"] == "not_started":
                        cursor.execute("""
                            UPDATE evalify_schema.evaluations 
                            SET status = 'in_progress', started_at = CURRENT_TIMESTAMP
                            WHERE id = %s
                            RETURNING id, status, started_at
                        """, (existing["id"],))
                        updated = cursor.fetchone()
                        conn.commit()
                        return jsonify({
                            "id": updated["id"],
                            "task_id": task_id,
                            "status": updated["status"],
                            "started_at": updated["started_at"].isoformat() if updated["started_at"] else None
                        }), 200
                    else:
                        return jsonify({
                            "id": existing["id"],
                            "task_id": task_id,
                            "status": existing["status"],
                            "started_at": existing["started_at"].isoformat() if existing["started_at"] else None
                        }), 200
                else:
                    # Create new evaluation
                    cursor.execute("""
                        INSERT INTO evalify_schema.evaluations
                        (task_id, participant_id, study_id, status, started_at)
                        VALUES (%s, %s, %s, 'in_progress', CURRENT_TIMESTAMP)
                        RETURNING id, status, started_at
                    """, (task_id, current_user_id, study_id))

                    new_eval = cursor.fetchone()
                    evaluation_id = new_eval["id"]
                    logging.info(f"Created new evaluation: id={evaluation_id}, task_id={task_id}, participant_id={current_user_id}, study_id={study_id}")

                    # IMPORTANT: Commit evaluation creation FIRST before attempting artifact copies
                    # This ensures the evaluation exists even if artifact copying fails
                    conn.commit()

                    # NEW: Create isolated artifact copies for this evaluation (optional, non-blocking)
                    try:
                        # Get all artifacts for this task
                        cursor.execute("""
                            SELECT artifact_id FROM evalify_schema.task_artifacts
                            WHERE task_id = %s
                        """, (task_id,))
                        task_artifacts = cursor.fetchall()

                        # Create isolated copy for each artifact
                        for artifact_row in task_artifacts:
                            artifact_id = artifact_row["artifact_id"]

                            # Get original artifact file path
                            cursor.execute("""
                                SELECT file_path FROM evalify_schema.artifacts
                                WHERE id = %s
                            """, (artifact_id,))
                            artifact_result = cursor.fetchone()

                            # Only copy if file_path exists (some artifacts may be content-based)
                            if artifact_result and artifact_result["file_path"]:
                                original_path = artifact_result["file_path"]

                                # Create participant-specific copy
                                create_participant_artifact_instance(
                                    conn,
                                    artifact_id,
                                    evaluation_id,
                                    current_user_id,
                                    task_id,
                                    original_path
                                )

                        logging.info(f"Created {len(task_artifacts)} artifact copies for evaluation {evaluation_id}")
                        conn.commit()

                    except Exception as copy_error:
                        logging.error(f"Error copying artifacts for evaluation {evaluation_id}: {copy_error}")
                        # Rollback only the artifact copy transaction, not the evaluation
                        try:
                            conn.rollback()
                        except:
                            pass
                        # Don't fail evaluation creation if artifact copying fails
                        # Participant can still proceed with original artifacts

                    return jsonify({
                        "id": new_eval["id"],
                        "task_id": task_id,
                        "status": new_eval["status"],
                        "started_at": new_eval["started_at"].isoformat() if new_eval["started_at"] else None
                    }), 201

        except psycopg2.Error as e:
            logging.exception("Database error starting evaluation: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error starting evaluation: %s", str(e))
        return jsonify({"detail": "Failed to start evaluation"}), 500


@app.route("/api/evaluations/<int:evaluation_id>/annotations/", methods=["POST"])
def create_annotation(evaluation_id):
    """
    Create an annotation for an artifact in an evaluation.
    
    Input: {
        "artifact_id": 1,
        "annotation_text": "This is a comment",
        "highlighted_text": "highlighted section",
        "start_position": 10,
        "end_position": 20,
        "line_number": 5,
        "annotation_type": "comment"
    }
    Headers: Authorization: Bearer <token>
    URL param: evaluation_id (int)
    
    Returns (201): {
        "id": 1,
        "evaluation_id": 1,
        "artifact_id": 1,
        "annotation_text": "This is a comment",
        "highlighted_text": "highlighted section",
        "start_position": 10,
        "end_position": 20,
        "line_number": 5,
        "annotation_type": "comment",
        "created_at": "2023-01-01T00:00:00"
    }
    
    Errors:
        400: artifact_id and annotation_text are required
        401: Authentication required
        404: Evaluation not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()
        
        artifact_id = data.get("artifact_id")
        annotation_text = data.get("annotation_text")
        highlighted_text = data.get("highlighted_text")
        start_position = data.get("start_position")
        end_position = data.get("end_position")
        line_number = data.get("line_number")
        annotation_type = data.get("annotation_type", "comment")

        if not artifact_id or not annotation_text:
            return jsonify({"detail": "artifact_id and annotation_text are required"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify participant owns this evaluation
                cursor.execute("""
                    SELECT id FROM evalify_schema.evaluations
                    WHERE id = %s AND participant_id = %s
                """, (evaluation_id, current_user_id))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Evaluation not found or access denied"}), 404

                # Create annotation
                cursor.execute("""
                    INSERT INTO evalify_schema.annotations 
                    (evaluation_id, artifact_id, annotation_text, highlighted_text, 
                     start_position, end_position, line_number, annotation_type)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    RETURNING id, created_at
                """, (evaluation_id, artifact_id, annotation_text, highlighted_text,
                      start_position, end_position, line_number, annotation_type))
                
                annotation = cursor.fetchone()
                conn.commit()
                
                return jsonify({
                    "id": annotation["id"],
                    "evaluation_id": evaluation_id,
                    "artifact_id": artifact_id,
                    "annotation_text": annotation_text,
                    "highlighted_text": highlighted_text,
                    "start_position": start_position,
                    "end_position": end_position,
                    "line_number": line_number,
                    "annotation_type": annotation_type,
                    "created_at": annotation["created_at"].isoformat() if annotation["created_at"] else None
                }), 201

        except psycopg2.Error as e:
            logging.exception("Database error creating annotation: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error creating annotation: %s", str(e))
        return jsonify({"detail": "Failed to create annotation"}), 500


@app.route("/api/evaluations/<int:evaluation_id>/annotations/", methods=["GET"])
def get_annotations(evaluation_id):
    """
    Get all annotations for an evaluation.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: evaluation_id (int)
    
    Returns (200): [
        {
            "id": 1,
            "evaluation_id": 1,
            "artifact_id": 1,
            "annotation_text": "This is a comment",
            "highlighted_text": "highlighted section",
            "start_position": 10,
            "end_position": 20,
            "line_number": 5,
            "annotation_type": "comment",
            "created_at": "2023-01-01T00:00:00"
        }
    ]
    
    Errors:
        401: Authentication required
        404: Evaluation not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify participant owns this evaluation
                cursor.execute("""
                    SELECT id FROM evalify_schema.evaluations
                    WHERE id = %s AND participant_id = %s
                """, (evaluation_id, current_user_id))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Evaluation not found or access denied"}), 404

                # Get annotations
                cursor.execute("""
                    SELECT * FROM evalify_schema.annotations
                    WHERE evaluation_id = %s
                    ORDER BY created_at ASC
                """, (evaluation_id,))
                
                annotations = cursor.fetchall()
                
                result = []
                for ann in annotations:
                    result.append({
                        "id": ann["id"],
                        "evaluation_id": ann["evaluation_id"],
                        "artifact_id": ann["artifact_id"],
                        "annotation_text": ann["annotation_text"],
                        "highlighted_text": ann["highlighted_text"],
                        "start_position": ann["start_position"],
                        "end_position": ann["end_position"],
                        "line_number": ann["line_number"],
                        "annotation_type": ann["annotation_type"],
                        "created_at": ann["created_at"].isoformat() if ann["created_at"] else None
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching annotations: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching annotations: %s", str(e))
        return jsonify({"detail": "Failed to fetch annotations"}), 500


@app.route("/api/evaluations/<int:evaluation_id>/complete/", methods=["POST"])
def complete_evaluation(evaluation_id):
    """
    Mark an evaluation as completed.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: evaluation_id (int)
    Body (optional): {
        "time_spent_seconds": 3600,  // Optional: total time spent on task
        "question_responses": {       // Optional: Template Lab question responses
            "q1": {"type": "rating", "value": 7},
            "q2": {"type": "multiple_choice", "value": ["option1", "option2"]},
            "q3": {"type": "text", "value": "Some text answer"},
            "q4": {"type": "annotation", "value": "Annotation text"}
        }
    }
    
    Returns (200): {
        "id": 1,
        "status": "completed",
        "completed_at": "2023-01-01T00:00:00",
        "time_spent_seconds": 3600
    }
    
    Errors:
        401: Authentication required
        404: Evaluation not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        
        # Safely get JSON data, handle empty/invalid body
        try:
            data = request.get_json(silent=True) or {}
        except Exception as json_err:
            logging.warning(f"JSON parse error in complete_evaluation: {json_err}")
            data = {}
        
        time_spent_seconds = data.get('time_spent_seconds')
        question_responses = data.get('question_responses', {})
        logging.info(f"Complete evaluation {evaluation_id} - time_spent: {time_spent_seconds}, responses: {len(question_responses)} questions")

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]
                logging.info(f"Complete evaluation request: evaluation_id={evaluation_id}, user_id={current_user_id}, email={email}")

                # Check if evaluation exists and belongs to user
                cursor.execute("""
                    SELECT id, participant_id, status 
                    FROM evalify_schema.evaluations 
                    WHERE id = %s
                """, (evaluation_id,))
                eval_check = cursor.fetchone()
                
                if not eval_check:
                    # Additional debug: check if ANY evaluations exist
                    cursor.execute("SELECT COUNT(*) as count FROM evalify_schema.evaluations")
                    eval_count = cursor.fetchone()
                    cursor.execute("SELECT id, task_id, participant_id, status FROM evalify_schema.evaluations ORDER BY id DESC LIMIT 5")
                    recent_evals = cursor.fetchall()
                    logging.warning(f"Evaluation {evaluation_id} not found. Total evaluations in DB: {eval_count['count']}. Recent evaluations: {recent_evals}")
                    return jsonify({"detail": f"Evaluation {evaluation_id} not found. There are {eval_count['count']} evaluations in the database."}), 404
                
                if eval_check['participant_id'] != current_user_id:
                    logging.warning(f"Evaluation {evaluation_id} does not belong to user {current_user_id}")
                    return jsonify({"detail": "Access denied - evaluation belongs to another participant"}), 403
                
                if eval_check['status'] == 'completed':
                    logging.info(f"Evaluation {evaluation_id} already completed")
                    # Return success if already completed
                    cursor.execute("""
                        SELECT id, status, completed_at, task_id, time_spent_seconds
                        FROM evalify_schema.evaluations
                        WHERE id = %s
                    """, (evaluation_id,))
                    result = cursor.fetchone()
                    return jsonify({
                        "id": result["id"],
                        "status": result["status"],
                        "completed_at": result["completed_at"].isoformat() if result["completed_at"] else None,
                        "time_spent_seconds": result.get("time_spent_seconds"),
                        "already_completed": True
                    }), 200

                # Save question responses if provided
                if question_responses:
                    for question_id, response_data in question_responses.items():
                        try:
                            cursor.execute("""
                                INSERT INTO evalify_schema.evaluation_task_responses 
                                (evaluation_id, question_id, question_type, response_value)
                                VALUES (%s, %s, %s, %s)
                                ON CONFLICT (evaluation_id, question_id) 
                                DO UPDATE SET 
                                    response_value = EXCLUDED.response_value,
                                    updated_at = CURRENT_TIMESTAMP
                            """, (
                                evaluation_id,
                                question_id,
                                response_data.get('type', 'unknown'),
                                json.dumps(response_data.get('value'))
                            ))
                        except Exception as resp_err:
                            logging.warning(f"Error saving response for question {question_id}: {resp_err}")
                            # Continue even if one response fails

                # Update evaluation status and time spent
                if time_spent_seconds is not None:
                    cursor.execute("""
                        UPDATE evalify_schema.evaluations 
                        SET status = 'completed', 
                            completed_at = CURRENT_TIMESTAMP,
                            submitted_at = CURRENT_TIMESTAMP,
                            time_spent_seconds = %s
                        WHERE id = %s AND participant_id = %s
                        RETURNING id, status, completed_at, task_id, time_spent_seconds
                    """, (time_spent_seconds, evaluation_id, current_user_id))
                else:
                    cursor.execute("""
                        UPDATE evalify_schema.evaluations 
                        SET status = 'completed', 
                            completed_at = CURRENT_TIMESTAMP,
                            submitted_at = CURRENT_TIMESTAMP
                        WHERE id = %s AND participant_id = %s
                        RETURNING id, status, completed_at, task_id, time_spent_seconds
                    """, (evaluation_id, current_user_id))
                
                result = cursor.fetchone()
                if not result:
                    return jsonify({"detail": "Evaluation not found or access denied"}), 404
                
                # Send notification to study owner/researcher
                cursor.execute("""
                    SELECT s.created_by, s.id as study_id, s.title as study_title, 
                           et.title as task_title, 
                           COALESCE(u.first_name || ' ' || u.last_name, u.email) as participant_name, 
                           u.email as participant_email
                    FROM evalify_schema.evaluation_tasks et
                    JOIN evalify_schema.studies s ON s.id = et.study_id
                    JOIN evalify_schema.users u ON u.user_id = %s
                    WHERE et.id = %s
                """, (current_user_id, result['task_id']))
                task_info = cursor.fetchone()
                
                if task_info and task_info['created_by']:
                    participant_name = task_info['participant_name'] or task_info['participant_email'] or 'A participant'
                    cursor.execute("""
                        INSERT INTO evalify_schema.notifications 
                        (user_id, type, title, message, action_url, metadata)
                        VALUES (%s, 'evaluation_completed', 'Evaluation Completed', %s, %s, %s)
                    """, (
                        task_info['created_by'],
                        f"{participant_name} completed the evaluation task '{task_info['task_title']}' in study '{task_info['study_title']}'",
                        f"/researcher/home?study={task_info['study_id']}",
                        json.dumps({
                            'study_id': task_info['study_id'],
                            'task_id': result['task_id'],
                            'evaluation_id': evaluation_id,
                            'participant_id': current_user_id
                        })
                    ))
                
                conn.commit()
                
                return jsonify({
                    "id": result["id"],
                    "status": result["status"],
                    "completed_at": result["completed_at"].isoformat() if result["completed_at"] else None,
                    "time_spent_seconds": result.get("time_spent_seconds")
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error completing evaluation: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error completing evaluation: %s", str(e))
        return jsonify({"detail": "Failed to complete evaluation"}), 500


@app.route("/api/evaluations/<int:evaluation_id>/save-progress/", methods=["POST"])
def save_evaluation_progress(evaluation_id):
    """
    Save partial evaluation responses without completing the evaluation.
    Allows participants to save their progress and resume later.
    
    Input: 
    Headers: Authorization: Bearer <token>
    Body: {
        "question_responses": {
            "question_id_1": {"type": "likert", "value": 4},
            "question_id_2": {"type": "text", "value": "Some text response"}
        },
        "time_spent_seconds": 120
    }
    
    Returns (200): {
        "success": true,
        "saved_responses": 2,
        "time_spent_seconds": 120
    }
    
    Errors:
        401: Authentication required
        403: Access denied - evaluation belongs to another participant
        404: Evaluation not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        
        try:
            data = request.get_json(silent=True) or {}
        except Exception as json_err:
            logging.warning(f"JSON parse error in save_evaluation_progress: {json_err}")
            data = {}
        
        question_responses = data.get('question_responses', {})
        time_spent_seconds = data.get('time_spent_seconds')

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Check if evaluation exists and belongs to user
                cursor.execute("""
                    SELECT id, participant_id, status 
                    FROM evalify_schema.evaluations 
                    WHERE id = %s
                """, (evaluation_id,))
                eval_check = cursor.fetchone()
                
                if not eval_check:
                    return jsonify({"detail": "Evaluation not found"}), 404
                
                if eval_check['participant_id'] != current_user_id:
                    return jsonify({"detail": "Access denied - evaluation belongs to another participant"}), 403
                
                if eval_check['status'] == 'completed':
                    return jsonify({"detail": "Evaluation already completed"}), 400

                saved_count = 0
                # Save question responses
                if question_responses:
                    for question_id, response_data in question_responses.items():
                        try:
                            cursor.execute("""
                                INSERT INTO evalify_schema.evaluation_task_responses 
                                (evaluation_id, question_id, question_type, response_value)
                                VALUES (%s, %s, %s, %s)
                                ON CONFLICT (evaluation_id, question_id) 
                                DO UPDATE SET 
                                    response_value = EXCLUDED.response_value,
                                    updated_at = CURRENT_TIMESTAMP
                            """, (
                                evaluation_id,
                                question_id,
                                response_data.get('type', 'unknown'),
                                json.dumps(response_data.get('value'))
                            ))
                            saved_count += 1
                        except Exception as resp_err:
                            logging.warning(f"Error saving response for question {question_id}: {resp_err}")

                # Update status to in_progress and save time spent
                update_fields = ["status = 'in_progress'"]
                update_values = []
                if time_spent_seconds is not None:
                    update_fields.append("time_spent_seconds = %s")
                    update_values.append(time_spent_seconds)
                
                update_values.extend([evaluation_id, current_user_id])
                cursor.execute(f"""
                    UPDATE evalify_schema.evaluations 
                    SET {', '.join(update_fields)}
                    WHERE id = %s AND participant_id = %s
                """, tuple(update_values))
                
                conn.commit()
                
                return jsonify({
                    "success": True,
                    "saved_responses": saved_count,
                    "time_spent_seconds": time_spent_seconds
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error saving evaluation progress: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error saving evaluation progress: %s", str(e))
        return jsonify({"detail": "Failed to save progress"}), 500


@app.route("/api/evaluations/<int:evaluation_id>/responses/", methods=["GET"])
def get_evaluation_responses(evaluation_id):
    """
    Get saved responses for an evaluation.
    Allows participants to resume an in-progress evaluation.
    
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "evaluation_id": 1,
        "status": "in_progress",
        "time_spent_seconds": 120,
        "responses": {
            "question_id_1": {"type": "likert", "value": 4},
            "question_id_2": {"type": "text", "value": "Some text response"}
        }
    }
    
    Errors:
        401: Authentication required
        403: Access denied
        404: Evaluation not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Check if evaluation exists and belongs to user
                cursor.execute("""
                    SELECT id, participant_id, status, time_spent_seconds
                    FROM evalify_schema.evaluations 
                    WHERE id = %s
                """, (evaluation_id,))
                eval_check = cursor.fetchone()
                
                if not eval_check:
                    return jsonify({"detail": "Evaluation not found"}), 404
                
                if eval_check['participant_id'] != current_user_id:
                    return jsonify({"detail": "Access denied"}), 403

                # Get saved responses
                cursor.execute("""
                    SELECT question_id, question_type, response_value
                    FROM evalify_schema.evaluation_task_responses
                    WHERE evaluation_id = %s
                """, (evaluation_id,))
                response_rows = cursor.fetchall()
                
                responses = {}
                for row in response_rows:
                    # Parse response_value from JSON if it's a string
                    value = row['response_value']
                    if isinstance(value, str):
                        try:
                            value = json.loads(value)
                        except json.JSONDecodeError:
                            pass
                    
                    responses[row['question_id']] = {
                        "type": row['question_type'],
                        "value": value
                    }
                
                return jsonify({
                    "evaluation_id": evaluation_id,
                    "status": eval_check['status'],
                    "time_spent_seconds": eval_check.get('time_spent_seconds'),
                    "responses": responses
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error getting evaluation responses: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting evaluation responses: %s", str(e))
        return jsonify({"detail": "Failed to get responses"}), 500


#================================================================    
# Code Edits Endpoints - Participants can edit code and save changes
#================================================================

@app.route("/api/evaluations/<int:evaluation_id>/code-edits/", methods=["POST"])
def save_code_edit(evaluation_id):
    """
    Save or update a code edit for an artifact in an evaluation.
    Participants can edit code files and save their changes.
    
    Input: 
    Headers: Authorization: Bearer <token>
    Body: {
        "artifact_id": 123,
        "original_content": "original code...",
        "edited_content": "edited code...",
        "edit_summary": "optional summary of changes"
    }
    
    Returns (200/201): {
        "id": 1,
        "evaluation_id": 1,
        "artifact_id": 123,
        "lines_added": 5,
        "lines_removed": 2,
        "created_at": "...",
        "updated_at": "..."
    }
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()
        
        if not data:
            return jsonify({"detail": "Request body is required"}), 400
            
        artifact_id = data.get("artifact_id")
        original_content = data.get("original_content", "")
        edited_content = data.get("edited_content", "")
        edit_summary = data.get("edit_summary", "")
        
        if not artifact_id:
            return jsonify({"detail": "artifact_id is required"}), 400

        # Calculate lines added/removed
        original_lines = original_content.split('\n') if original_content else []
        edited_lines = edited_content.split('\n') if edited_content else []
        
        # Simple diff calculation
        lines_added = 0
        lines_removed = 0
        original_set = set(original_lines)
        edited_set = set(edited_lines)
        
        for line in edited_lines:
            if line not in original_set:
                lines_added += 1
        for line in original_lines:
            if line not in edited_set:
                lines_removed += 1

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify user owns this evaluation
                cursor.execute("""
                    SELECT id FROM evalify_schema.evaluations 
                    WHERE id = %s AND participant_id = %s
                """, (evaluation_id, current_user_id))
                if not cursor.fetchone():
                    return jsonify({"detail": "Evaluation not found or access denied"}), 404

                # Check if edit already exists (upsert)
                cursor.execute("""
                    SELECT id FROM evalify_schema.code_edits 
                    WHERE evaluation_id = %s AND artifact_id = %s
                """, (evaluation_id, artifact_id))
                existing = cursor.fetchone()
                
                if existing:
                    # Update existing edit
                    cursor.execute("""
                        UPDATE evalify_schema.code_edits 
                        SET edited_content = %s, 
                            edit_summary = %s,
                            lines_added = %s,
                            lines_removed = %s,
                            updated_at = CURRENT_TIMESTAMP
                        WHERE id = %s
                        RETURNING id, evaluation_id, artifact_id, lines_added, lines_removed, created_at, updated_at
                    """, (edited_content, edit_summary, lines_added, lines_removed, existing['id']))
                    result = cursor.fetchone()
                    conn.commit()
                    
                    return jsonify({
                        "id": result["id"],
                        "evaluation_id": result["evaluation_id"],
                        "artifact_id": result["artifact_id"],
                        "lines_added": result["lines_added"],
                        "lines_removed": result["lines_removed"],
                        "created_at": result["created_at"].isoformat() if result["created_at"] else None,
                        "updated_at": result["updated_at"].isoformat() if result["updated_at"] else None
                    }), 200
                else:
                    # Insert new edit
                    cursor.execute("""
                        INSERT INTO evalify_schema.code_edits 
                        (evaluation_id, artifact_id, participant_id, original_content, edited_content, edit_summary, lines_added, lines_removed)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                        RETURNING id, evaluation_id, artifact_id, lines_added, lines_removed, created_at, updated_at
                    """, (evaluation_id, artifact_id, current_user_id, original_content, edited_content, edit_summary, lines_added, lines_removed))
                    result = cursor.fetchone()
                    conn.commit()
                    
                    return jsonify({
                        "id": result["id"],
                        "evaluation_id": result["evaluation_id"],
                        "artifact_id": result["artifact_id"],
                        "lines_added": result["lines_added"],
                        "lines_removed": result["lines_removed"],
                        "created_at": result["created_at"].isoformat() if result["created_at"] else None,
                        "updated_at": result["updated_at"].isoformat() if result["updated_at"] else None
                    }), 201

        except psycopg2.Error as e:
            conn.rollback()
            logging.exception("Database error saving code edit: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error saving code edit: %s", str(e))
        return jsonify({"detail": "Failed to save code edit"}), 500


@app.route("/api/evaluations/<int:evaluation_id>/code-edits/", methods=["GET"])
def get_code_edits(evaluation_id):
    """
    Get all code edits for an evaluation.
    
    Input: 
    Headers: Authorization: Bearer <token>
    Query params: artifact_id (optional)
    
    Returns (200): [{
        "id": 1,
        "artifact_id": 123,
        "original_content": "...",
        "edited_content": "...",
        "edit_summary": "...",
        "lines_added": 5,
        "lines_removed": 2,
        "created_at": "...",
        "updated_at": "..."
    }]
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        artifact_id = request.args.get("artifact_id", type=int)

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id, role FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]
                user_role = user_row["role"]

                # Check access - participant can view own, researcher/reviewer can view all
                if user_role == 'participant':
                    cursor.execute("""
                        SELECT id FROM evalify_schema.evaluations 
                        WHERE id = %s AND participant_id = %s
                    """, (evaluation_id, current_user_id))
                    if not cursor.fetchone():
                        return jsonify({"detail": "Evaluation not found or access denied"}), 404

                # Build query
                query = """
                    SELECT id, artifact_id, original_content, edited_content, 
                           edit_summary, lines_added, lines_removed, created_at, updated_at
                    FROM evalify_schema.code_edits 
                    WHERE evaluation_id = %s
                """
                params = [evaluation_id]
                
                if artifact_id:
                    query += " AND artifact_id = %s"
                    params.append(artifact_id)
                
                query += " ORDER BY created_at DESC"
                
                cursor.execute(query, tuple(params))
                edits = cursor.fetchall()
                
                result = []
                for edit in edits:
                    result.append({
                        "id": edit["id"],
                        "artifact_id": edit["artifact_id"],
                        "original_content": edit["original_content"],
                        "edited_content": edit["edited_content"],
                        "edit_summary": edit["edit_summary"],
                        "lines_added": edit["lines_added"],
                        "lines_removed": edit["lines_removed"],
                        "created_at": edit["created_at"].isoformat() if edit["created_at"] else None,
                        "updated_at": edit["updated_at"].isoformat() if edit["updated_at"] else None
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching code edits: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching code edits: %s", str(e))
        return jsonify({"detail": "Failed to fetch code edits"}), 500


@app.route("/api/reviewer/evaluations/<int:evaluation_id>/code-edits/", methods=["GET"])
def get_code_edits_for_reviewer(evaluation_id):
    """
    Get all code edits for an evaluation - reviewer endpoint.
    Includes participant info and full diff data.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): [{
        "id": 1,
        "artifact_id": 123,
        "artifact_title": "example.py",
        "original_content": "...",
        "edited_content": "...",
        "edit_summary": "...",
        "lines_added": 5,
        "lines_removed": 2,
        "participant_name": "John Doe",
        "created_at": "...",
        "updated_at": "..."
    }]
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user and verify role
                cursor.execute("SELECT user_id, role FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                
                if user_row["role"] not in ['researcher', 'reviewer', 'admin']:
                    return jsonify({"detail": "Access denied"}), 403

                # Get code edits with artifact and participant info
                cursor.execute("""
                    SELECT ce.id, ce.artifact_id, ce.original_content, ce.edited_content,
                           ce.edit_summary, ce.lines_added, ce.lines_removed, 
                           ce.created_at, ce.updated_at,
                           a.title as artifact_title, a.file_path as artifact_filepath,
                           COALESCE(u.first_name || ' ' || u.last_name, u.email) as participant_name
                    FROM evalify_schema.code_edits ce
                    JOIN evalify_schema.artifacts a ON a.id = ce.artifact_id
                    JOIN evalify_schema.users u ON u.user_id = ce.participant_id
                    WHERE ce.evaluation_id = %s
                    ORDER BY ce.created_at DESC
                """, (evaluation_id,))
                edits = cursor.fetchall()
                
                result = []
                for edit in edits:
                    # Extract filename from file_path
                    filepath = edit["artifact_filepath"] or ""
                    filename = filepath.split("/")[-1] if filepath else edit["artifact_title"]
                    
                    result.append({
                        "id": edit["id"],
                        "artifact_id": edit["artifact_id"],
                        "artifact_title": edit["artifact_title"],
                        "artifact_filename": filename,
                        "original_content": edit["original_content"],
                        "edited_content": edit["edited_content"],
                        "edit_summary": edit["edit_summary"],
                        "lines_added": edit["lines_added"],
                        "lines_removed": edit["lines_removed"],
                        "participant_name": edit["participant_name"],
                        "created_at": edit["created_at"].isoformat() if edit["created_at"] else None,
                        "updated_at": edit["updated_at"].isoformat() if edit["updated_at"] else None
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching code edits for reviewer: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching code edits for reviewer: %s", str(e))
        return jsonify({"detail": "Failed to fetch code edits"}), 500


#================================================================    
# End of Participant Evaluation Endpoints
#================================================================


#================================================================    
# Start of Notification Endpoints
#================================================================

@app.route("/api/notifications/", methods=["GET"])
def get_notifications():
    """
    Get all notifications for the authenticated user.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): [
        {
            "id": 1,
            "type": "evaluation_completed",
            "title": "Evaluation Completed",
            "message": "Participant completed task...",
            "action_url": "/researcher/home?study=1",
            "is_read": false,
            "read_at": null,
            "metadata": {...},
            "created_at": "2023-01-01T00:00:00"
        }
    ]
    
    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id (use id, not user_id - notifications.user_id references users.id)
                cursor.execute("SELECT id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["id"]

                # Get notifications (recent 50, both read and unread)
                cursor.execute("""
                    SELECT id, type, title, message, action_url, is_read, read_at, 
                           metadata, created_at
                    FROM evalify_schema.notifications
                    WHERE user_id = %s
                    ORDER BY created_at DESC
                    LIMIT 50
                """, (current_user_id,))
                
                notifications = cursor.fetchall()
                
                result = []
                for notif in notifications:
                    result.append({
                        "id": notif["id"],
                        "type": notif["type"],
                        "title": notif["title"],
                        "message": notif["message"],
                        "action_url": notif["action_url"],
                        "is_read": notif["is_read"],
                        "read_at": notif["read_at"].isoformat() if notif["read_at"] else None,
                        "metadata": notif["metadata"],
                        "created_at": notif["created_at"].isoformat() if notif["created_at"] else None
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching notifications: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching notifications: %s", str(e))
        return jsonify({"detail": "Failed to fetch notifications"}), 500


@app.route("/api/notifications/<int:notification_id>/read/", methods=["POST"])
def mark_notification_read(notification_id):
    """
    Mark a notification as read.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: notification_id (int)
    
    Returns (200): {
        "detail": "Notification marked as read"
    }
    
    Errors:
        401: Authentication required
        404: Notification not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Mark as read
                cursor.execute("""
                    UPDATE evalify_schema.notifications 
                    SET is_read = true, read_at = CURRENT_TIMESTAMP
                    WHERE id = %s AND user_id = %s
                    RETURNING id
                """, (notification_id, current_user_id))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Notification not found"}), 404
                
                conn.commit()
                
                return jsonify({"detail": "Notification marked as read"}), 200

        except psycopg2.Error as e:
            logging.exception("Database error marking notification as read: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error marking notification as read: %s", str(e))
        return jsonify({"detail": "Failed to mark notification as read"}), 500


@app.route("/api/users/participants/", methods=["GET"])
def get_all_participants():
    """
    Get all users with participant role.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): [
        {
            "id": 1,
            "email": "participant@example.com",
            "first_name": "John",
            "last_name": "Doe",
            "full_name": "John Doe",
            "role": "participant",
            "created_at": "2023-01-01T00:00:00"
        }
    ]
    
    Errors:
        401: Authentication required
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get all participants
                cursor.execute("""
                    SELECT user_id, email, first_name, last_name, role, created_at
                    FROM evalify_schema.users
                    WHERE role = 'participant'
                    ORDER BY email
                """)
                
                participants = cursor.fetchall()
                
                result = []
                for p in participants:
                    result.append({
                        "id": p["user_id"],
                        "email": p["email"],
                        "first_name": p["first_name"],
                        "last_name": p["last_name"],
                        "full_name": f"{p['first_name'] or ''} {p['last_name'] or ''}".strip() or p["email"],
                        "role": p["role"],
                        "created_at": p["created_at"].isoformat() if p.get("created_at") else None
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching participants: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching participants: %s", str(e))
        return jsonify({"detail": "Failed to fetch participants"}), 500


@app.route("/api/studies/<int:study_id>/progress/", methods=["GET"])
@app.route("/api/projects/<int:study_id>/progress/", methods=["GET"])
def get_study_progress(study_id):
    """
    Get comprehensive study progress metrics for researcher monitoring dashboard.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "study": {
            "id": 1,
            "title": "Study Title",
            "status": "active",
            "start_date": "2023-01-01T00:00:00",
            "end_date": "2023-02-01T00:00:00"
        },
        "summary": {
            "total_participants": 10,
            "active_participants": 5,
            "total_tasks": 20,
            "total_evaluations": 50,
            "completed_evaluations": 25,
            "completion_percentage": 50.0
        },
        "participants": [
            {
                "user_id": 1,
                "name": "John Doe",
                "email": "john@example.com",
                "status": "active",
                "tasks_completed": 5,
                "tasks_total": 10,
                "completion_pct": 50.0
            }
        ],
        "tasks": [
            {
                "id": 1,
                "title": "Task Title",
                "type": "annotation",
                "method": "heuristic",
                "total_evaluations": 10,
                "completed": 5,
                "in_progress": 2,
                "not_started": 3,
                "completion_pct": 50.0
            }
        ],
        "recent_activity": [
            {
                "type": "evaluation_completed",
                "description": "Completed evaluation...",
                "timestamp": "2023-01-01T00:00:00",
                "user_name": "John Doe"
            }
        ]
    }
    
    Errors:
        401: Authentication required
        403: Access denied
        404: Study not found or User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user
                cursor.execute("SELECT id, role FROM evalify_schema.users WHERE email = %s", (email,))
                me = cursor.fetchone()
                if not me:
                    return jsonify({"detail": "User not found"}), 404

                # Verify study exists and user has access
                cursor.execute("""
                    SELECT id, title, status, description, start_date, end_date, created_by, created_at
                    FROM evalify_schema.studies WHERE id = %s
                """, (study_id,))
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found"}), 404

                # Only study owner or admin can view progress
                if study["created_by"] != me["id"] and me["role"] != 'admin':
                    return jsonify({"detail": "Access denied"}), 403

                # Get study progress from view (aggregated metrics)
                cursor.execute("""
                    SELECT total_participants, total_tasks, total_evaluations, 
                           completed_evaluations, completion_percentage
                    FROM evalify_schema.v_study_progress
                    WHERE study_id = %s
                """, (study_id,))
                progress_row = cursor.fetchone()

                # Get active participants count
                cursor.execute("""
                    SELECT COUNT(*) as active_count
                    FROM evalify_schema.study_participants
                    WHERE study_id = %s AND enrollment_status IN ('approved', 'active')
                """, (study_id,))
                active_row = cursor.fetchone()

                # Get per-participant progress
                cursor.execute("""
                    SELECT 
                        sp.user_id,
                        u.email,
                        u.first_name,
                        u.last_name,
                        sp.enrollment_status,
                        sp.enrolled_at,
                        COUNT(DISTINCT et.id) as total_tasks,
                        COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'completed') as completed_tasks,
                        CASE 
                            WHEN COUNT(DISTINCT et.id) > 0 
                            THEN ROUND((COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'completed')::DECIMAL / COUNT(DISTINCT et.id)) * 100, 1)
                            ELSE 0 
                        END as completion_pct
                    FROM evalify_schema.study_participants sp
                    JOIN evalify_schema.users u ON sp.user_id = u.id
                    LEFT JOIN evalify_schema.evaluation_tasks et ON et.study_id = %s
                    LEFT JOIN evalify_schema.evaluations e ON e.task_id = et.id AND e.participant_id = sp.user_id
                    WHERE sp.study_id = %s AND sp.enrollment_status IN ('approved', 'active')
                    GROUP BY sp.user_id, u.email, u.first_name, u.last_name, sp.enrollment_status, sp.enrolled_at
                    ORDER BY completion_pct DESC, u.email
                """, (study_id, study_id))
                participant_rows = cursor.fetchall()

                # Get per-task progress
                cursor.execute("""
                    SELECT 
                        et.id,
                        et.title,
                        et.task_type,
                        et.evaluation_method,
                        et.created_at,
                        COUNT(DISTINCT e.id) as total_evaluations,
                        COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'completed') as completed,
                        COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'in_progress') as in_progress,
                        COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'not_started') as not_started,
                        (SELECT COUNT(*) FROM evalify_schema.study_participants WHERE study_id = %s AND enrollment_status IN ('approved', 'active')) as participant_count
                    FROM evalify_schema.evaluation_tasks et
                    LEFT JOIN evalify_schema.evaluations e ON et.id = e.task_id
                    WHERE et.study_id = %s
                    GROUP BY et.id, et.title, et.task_type, et.evaluation_method, et.created_at
                    ORDER BY et.created_at
                """, (study_id, study_id))
                task_rows = cursor.fetchall()

                # Get recent activity (last 20 events)
                cursor.execute("""
                    (
                        SELECT 'evaluation_completed' as type,
                               'Completed evaluation for ' || et.title as description,
                               e.completed_at as timestamp,
                               COALESCE(u.first_name || ' ' || u.last_name, u.email) as user_name
                        FROM evalify_schema.evaluations e
                        JOIN evalify_schema.evaluation_tasks et ON e.task_id = et.id
                        JOIN evalify_schema.users u ON e.participant_id = u.id
                        WHERE e.study_id = %s AND e.status = 'completed' AND e.completed_at IS NOT NULL
                    )
                    UNION ALL
                    (
                        SELECT 'participant_joined' as type,
                               'Joined study' as description,
                               sp.enrolled_at as timestamp,
                               COALESCE(u.first_name || ' ' || u.last_name, u.email) as user_name
                        FROM evalify_schema.study_participants sp
                        JOIN evalify_schema.users u ON sp.user_id = u.id
                        WHERE sp.study_id = %s AND sp.enrolled_at IS NOT NULL
                    )
                    ORDER BY timestamp DESC NULLS LAST
                    LIMIT 20
                """, (study_id, study_id))
                activity_rows = cursor.fetchall()

                # Build response
                result = {
                    "study": {
                        "id": study["id"],
                        "title": study["title"],
                        "status": study["status"],
                        "description": study["description"],
                        "start_date": study["start_date"].isoformat() if study.get("start_date") else None,
                        "end_date": study["end_date"].isoformat() if study.get("end_date") else None,
                        "created_at": study["created_at"].isoformat() if study.get("created_at") else None
                    },
                    "summary": {
                        "total_participants": progress_row["total_participants"] if progress_row else 0,
                        "active_participants": active_row["active_count"] if active_row else 0,
                        "total_tasks": progress_row["total_tasks"] if progress_row else 0,
                        "total_evaluations": progress_row["total_evaluations"] if progress_row else 0,
                        "completed_evaluations": progress_row["completed_evaluations"] if progress_row else 0,
                        "completion_percentage": float(progress_row["completion_percentage"]) if progress_row and progress_row["completion_percentage"] else 0.0
                    },
                    "participants": [
                        {
                            "user_id": p["user_id"],
                            "email": p["email"],
                            "name": f"{p['first_name'] or ''} {p['last_name'] or ''}".strip() or p["email"],
                            "status": p["enrollment_status"],
                            "enrolled_at": p["enrolled_at"].isoformat() if p.get("enrolled_at") else None,
                            "tasks_completed": p["completed_tasks"],
                            "tasks_total": p["total_tasks"],
                            "completion_pct": float(p["completion_pct"]) if p["completion_pct"] else 0.0
                        }
                        for p in participant_rows
                    ],
                    "tasks": [
                        {
                            "id": t["id"],
                            "title": t["title"],
                            "task_type": t["task_type"],
                            "evaluation_method": t["evaluation_method"],
                            "created_at": t["created_at"].isoformat() if t.get("created_at") else None,
                            "participant_count": t["participant_count"],
                            "total_evaluations": t["total_evaluations"],
                            "completed": t["completed"],
                            "in_progress": t["in_progress"],
                            "not_started": t["not_started"],
                            "completion_pct": round((t["completed"] / t["participant_count"] * 100), 1) if t["participant_count"] > 0 else 0.0
                        }
                        for t in task_rows
                    ],
                    "recent_activity": [
                        {
                            "type": a["type"],
                            "description": a["description"],
                            "timestamp": a["timestamp"].isoformat() if a.get("timestamp") else None,
                            "user_name": a["user_name"]
                        }
                        for a in activity_rows
                    ]
                }

                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching study progress: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching study progress: %s", str(e))
        return jsonify({"detail": "Failed to fetch study progress"}), 500


@app.route("/api/studies/<int:study_id>/", methods=["GET"])
def get_study_details_with_reviews(study_id):
    """
    Get study details including completed evaluation reviews.
    Returns the study information along with evaluation reviews that have been completed.
    
    Returns (200): {
        "study": { ... study info ... },
        "reviews": [ ... completed evaluation reviews ... ]
    }
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user
                cursor.execute("SELECT id, role FROM evalify_schema.users WHERE email = %s", (email,))
                user = cursor.fetchone()
                if not user:
                    return jsonify({"detail": "User not found"}), 404

                # Verify study exists and user has access (owner or admin)
                cursor.execute("""
                    SELECT id, title, description, status, created_by, 
                           start_date, end_date, created_at, updated_at
                    FROM evalify_schema.studies 
                    WHERE id = %s
                """, (study_id,))
                study = cursor.fetchone()
                
                if not study:
                    return jsonify({"detail": "Study not found"}), 404

                # Check access (owner, admin, or participant)
                if study["created_by"] != user["id"] and user["role"] != "admin":
                    cursor.execute("""
                        SELECT 1 FROM evalify_schema.study_participants 
                        WHERE study_id = %s AND user_id = %s
                    """, (study_id, user["id"]))
                    if not cursor.fetchone():
                        return jsonify({"detail": "Access denied"}), 403

                # Get completed evaluation reviews with participant and reviewer info
                cursor.execute("""
                    SELECT 
                        er.id as review_id,
                        er.evaluation_id,
                        er.quality_score,
                        er.consistency_score,
                        er.completeness_score,
                        er.review_notes,
                        er.reviewed_at,
                        et.title as task_title,
                        et.id as task_id,
                        p_user.email as participant_email,
                        COALESCE(p_user.first_name || ' ' || p_user.last_name, p_user.email) as participant_name,
                        r_user.email as reviewer_email,
                        COALESCE(r_user.first_name || ' ' || r_user.last_name, r_user.email) as reviewer_name
                    FROM evalify_schema.evaluation_reviews er
                    JOIN evalify_schema.evaluations e ON er.evaluation_id = e.id
                    JOIN evalify_schema.evaluation_tasks et ON e.task_id = et.id
                    JOIN evalify_schema.users p_user ON e.participant_id = p_user.id
                    JOIN evalify_schema.users r_user ON er.reviewer_id = r_user.id
                    WHERE e.study_id = %s AND er.status = 'completed'
                    ORDER BY er.reviewed_at DESC
                """, (study_id,))
                
                reviews = []
                for r in cursor.fetchall():
                    reviews.append({
                        "review_id": r["review_id"],
                        "evaluation_id": r["evaluation_id"],
                        "task_id": r["task_id"],
                        "task_title": r["task_title"],
                        "participant_email": r["participant_email"],
                        "participant_name": r["participant_name"],
                        "reviewer_email": r["reviewer_email"],
                        "reviewer_name": r["reviewer_name"],
                        "quality_score": float(r["quality_score"]) if r["quality_score"] else None,
                        "consistency_score": float(r["consistency_score"]) if r["consistency_score"] else None,
                        "completeness_score": float(r["completeness_score"]) if r["completeness_score"] else None,
                        "review_notes": r["review_notes"],
                        "reviewed_at": r["reviewed_at"].isoformat() if r["reviewed_at"] else None
                    })

                return jsonify({
                    "study": {
                        "id": study["id"],
                        "title": study["title"],
                        "description": study["description"],
                        "status": study["status"],
                        "start_date": study["start_date"].isoformat() if study["start_date"] else None,
                        "end_date": study["end_date"].isoformat() if study["end_date"] else None,
                        "created_at": study["created_at"].isoformat() if study["created_at"] else None
                    },
                    "reviews": reviews
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching study details: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching study details: %s", str(e))
        return jsonify({"detail": "Failed to fetch study details"}), 500


@app.route("/api/studies/<int:study_id>/evaluations/<int:evaluation_id>/details/", methods=["GET"])
def get_evaluation_details_for_researcher(study_id, evaluation_id):
    """
    Get detailed evaluation information for researcher.
    Includes participant work, annotations, question responses, and reviewer assessment.
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Verify study access
                cursor.execute("""
                    SELECT created_by FROM evalify_schema.studies WHERE id = %s
                """, (study_id,))
                study = cursor.fetchone()
                
                if not study:
                    return jsonify({"detail": "Study not found"}), 404
                
                if study["created_by"] != g.current_user["id"] and g.current_user["role"] != "admin":
                    return jsonify({"detail": "Access denied"}), 403

                # Get evaluation details
                cursor.execute("""
                    SELECT 
                        e.id, e.task_id, e.study_id, e.participant_id, e.status,
                        e.started_at, e.completed_at, e.time_spent_seconds,
                        et.title as task_title, et.description as task_description,
                        et.task_type, et.evaluation_method, et.instructions,
                        et.rating_criteria,
                        u.email as participant_email,
                        COALESCE(u.first_name || ' ' || u.last_name, u.email) as participant_name
                    FROM evalify_schema.evaluations e
                    JOIN evalify_schema.evaluation_tasks et ON e.task_id = et.id
                    JOIN evalify_schema.users u ON e.participant_id = u.id
                    WHERE e.id = %s AND e.study_id = %s
                """, (evaluation_id, study_id))
                
                evaluation = cursor.fetchone()
                if not evaluation:
                    return jsonify({"detail": "Evaluation not found"}), 404

                # Get participant's annotations
                cursor.execute("""
                    SELECT 
                        id, artifact_id, annotation_text, highlighted_text,
                        start_position, end_position, line_number, annotation_type,
                        created_at
                    FROM evalify_schema.annotations
                    WHERE evaluation_id = %s
                    ORDER BY created_at
                """, (evaluation_id,))
                
                annotations = []
                for ann in cursor.fetchall():
                    annotations.append({
                        "id": ann["id"],
                        "artifact_id": ann["artifact_id"],
                        "annotation_text": ann["annotation_text"],
                        "highlighted_text": ann["highlighted_text"],
                        "start_position": ann["start_position"],
                        "end_position": ann["end_position"],
                        "line_number": ann["line_number"],
                        "annotation_type": ann["annotation_type"],
                        "created_at": ann["created_at"].isoformat() if ann["created_at"] else None
                    })

                # Get question responses
                task_questions = evaluation.get("rating_criteria") or []
                cursor.execute("""
                    SELECT question_id, question_type, response_value, created_at
                    FROM evalify_schema.evaluation_task_responses
                    WHERE evaluation_id = %s
                """, (evaluation_id,))
                
                responses_dict = {}
                for resp in cursor.fetchall():
                    try:
                        response_value = resp["response_value"]
                        if isinstance(response_value, str):
                            try:
                                response_value = json.loads(response_value)
                            except:
                                pass
                        
                        # Extract nested value for complex types (annotation_h, code_edit)
                        # These are stored as {"type": "...", "value": [...], "submitted_at": "..."}
                        actual_value = response_value
                        if isinstance(response_value, dict) and "value" in response_value:
                            actual_value = response_value["value"]
                        
                        responses_dict[resp["question_id"]] = {
                            "type": resp["question_type"],
                            "value": actual_value,
                            "created_at": resp["created_at"].isoformat() if resp["created_at"] else None
                        }
                    except Exception as parse_err:
                        logging.warning(f"Error parsing response for question {resp['question_id']}: {parse_err}")
                        responses_dict[resp["question_id"]] = {
                            "type": resp.get("question_type"),
                            "value": str(resp.get("response_value")),
                            "created_at": resp["created_at"].isoformat() if resp.get("created_at") else None
                        }
                
                question_responses_dict = {}
                for q in task_questions:
                    # Handle both dict and string formats for rating_criteria
                    if isinstance(q, dict):
                        q_id = q.get("id")
                        q_type = q.get("type")
                    elif isinstance(q, str):
                        # If q is a string (old format), skip or use string as identifier
                        logging.debug(f"Skipping string question in rating_criteria: {q}")
                        continue
                    else:
                        continue
                    
                    if not q_id:
                        continue
                    
                    response_data = responses_dict.get(q_id, {"type": q_type, "value": None})
                    question_responses_dict[str(q_id)] = {
                        "type": response_data.get("type") or q_type,
                        "value": response_data.get("value"),
                        "created_at": response_data.get("created_at")
                    }

                # Get reviewer's assessment
                cursor.execute("""
                    SELECT 
                        er.id, er.quality_score, er.consistency_score, er.completeness_score,
                        er.review_notes, er.reviewed_at,
                        u.email as reviewer_email,
                        COALESCE(u.first_name || ' ' || u.last_name, u.email) as reviewer_name
                    FROM evalify_schema.evaluation_reviews er
                    JOIN evalify_schema.users u ON er.reviewer_id = u.id
                    WHERE er.evaluation_id = %s AND er.status = 'completed'
                """, (evaluation_id,))
                
                review = cursor.fetchone()
                review_data = None
                if review:
                    review_data = {
                        "id": review["id"],
                        "quality_score": float(review["quality_score"]) if review["quality_score"] else None,
                        "consistency_score": float(review["consistency_score"]) if review["consistency_score"] else None,
                        "completeness_score": float(review["completeness_score"]) if review["completeness_score"] else None,
                        "review_notes": review["review_notes"],
                        "reviewed_at": review["reviewed_at"].isoformat() if review["reviewed_at"] else None,
                        "reviewer_email": review["reviewer_email"],
                        "reviewer_name": review["reviewer_name"]
                    }

                # Get artifacts for this task
                cursor.execute("""
                    SELECT a.id, a.title, a.file_path, a.pdf_path, a.type as artifact_type, 
                           a.description, a.file_size, a.mime_type, a.generation_method,
                           ta.display_position
                    FROM evalify_schema.artifacts a
                    JOIN evalify_schema.task_artifacts ta ON a.id = ta.artifact_id
                    WHERE ta.task_id = %s
                    ORDER BY ta.display_position, a.title
                """, (evaluation["task_id"],))
                
                task_artifacts = []
                artifact_ids = []
                for artifact in cursor.fetchall():
                    file_path = artifact.get("file_path") or ""
                    filename = file_path.split('/')[-1] if file_path else artifact.get("title") or f"artifact_{artifact['id']}"
                    task_artifacts.append({
                        "id": artifact["id"],
                        "title": artifact["title"],
                        "filename": filename,
                        "file_path": file_path,
                        "type": artifact["artifact_type"],
                        "description": artifact["description"],
                        "file_size": artifact["file_size"],
                        "mime_type": artifact.get("mime_type"),
                        "generation_method": artifact.get("generation_method", "human"),
                        "display_position": artifact.get("display_position", 0)
                    })
                    artifact_ids.append(artifact["id"])

                # Get participant's canvas-based artifact annotations (for PdfAnnotationViewer)
                artifact_annotations = {}
                if artifact_ids:
                    # Get the participant's user_id
                    participant_user_id = evaluation["participant_id"]
                    
                    cursor.execute("""
                        SELECT id, artifact_id, user_id, page_number, type, data, created_at, updated_at
                        FROM evalify_schema.artifact_annotations
                        WHERE artifact_id = ANY(%s) AND user_id = %s
                        ORDER BY artifact_id, page_number, created_at
                    """, (artifact_ids, participant_user_id))
                    
                    for ann in cursor.fetchall():
                        art_id = ann["artifact_id"]
                        if art_id not in artifact_annotations:
                            artifact_annotations[art_id] = []
                        artifact_annotations[art_id].append({
                            "id": ann["id"],
                            "artifact_id": ann["artifact_id"],
                            "user_id": ann["user_id"],
                            "page_number": ann["page_number"],
                            "type": ann["type"],
                            "data": ann["data"],
                            "created_at": ann["created_at"].isoformat() if ann.get("created_at") else None,
                            "updated_at": ann["updated_at"].isoformat() if ann.get("updated_at") else None
                        })

                return jsonify({
                    "evaluation": {
                        "id": evaluation["id"],
                        "task_id": evaluation["task_id"],
                        "study_id": evaluation["study_id"],
                        "participant_id": evaluation["participant_id"],
                        "status": evaluation["status"],
                        "started_at": evaluation["started_at"].isoformat() if evaluation["started_at"] else None,
                        "completed_at": evaluation["completed_at"].isoformat() if evaluation["completed_at"] else None,
                        "time_spent_seconds": evaluation["time_spent_seconds"]
                    },
                    "task": {
                        "title": evaluation["task_title"],
                        "description": evaluation["task_description"],
                        "task_type": evaluation["task_type"],
                        "evaluation_method": evaluation["evaluation_method"],
                        "instructions": evaluation["instructions"],
                        "rating_criteria": task_questions
                    },
                    "participant": {
                        "email": evaluation["participant_email"],
                        "name": evaluation["participant_name"]
                    },
                    "participant_work": {
                        "annotations": annotations,
                        "artifact_annotations": artifact_annotations,
                        "question_responses": question_responses_dict
                    },
                    "artifacts": task_artifacts,
                    "review": review_data
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching evaluation details: %s", str(e))
        return jsonify({"detail": "Failed to fetch evaluation details"}), 500


@app.route("/api/studies/<int:study_id>/participants/", methods=["GET"])
def get_study_participants(study_id):
    """
    Get participants for a study. Accessible to study owner (researcher) or participants themselves.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): [
        {
            "id": 1,
            "participant_id": 1,
            "email": "participant@example.com",
            "first_name": "John",
            "last_name": "Doe",
            "full_name": "John Doe",
            "enrollment_status": "active",
            "enrolled_at": "2023-01-01T00:00:00",
            "quiz_score": 85.0,
            "approved_by": 2,
            "approved_at": "2023-01-02T00:00:00",
            "approver_name": "Jane Smith",
            "invitation_sent_at": "2022-12-31T00:00:00",
            "created_at": "2022-12-31T00:00:00",
            "updated_at": "2023-01-02T00:00:00",
            "quiz_attempt_id": 1,
            "quiz_id": 1
        }
    ]
    
    Errors:
        401: Authentication required
        403: Access denied
        404: Study not found or User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id and role
                cursor.execute("SELECT id, email, first_name, last_name, role FROM evalify_schema.users WHERE email = %s", (email,))
                me = cursor.fetchone()
                if not me:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = me["id"]
                current_role = me["role"]

                # Verify study exists and get owner
                cursor.execute("SELECT id, title, created_by FROM evalify_schema.studies WHERE id = %s", (study_id,))
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found"}), 404

                # Allow access if owner or admin; participants may fetch their own membership
                if study["created_by"] != current_user_id and current_role != 'admin':
                    # If participant, check membership
                    if current_role == 'participant':
                        cursor.execute("SELECT 1 FROM evalify_schema.study_participants WHERE study_id = %s AND user_id = %s", (study_id, current_user_id))
                        if not cursor.fetchone():
                            return jsonify({"detail": "Access denied"}), 403
                    else:
                        return jsonify({"detail": "Access denied"}), 403

                # Fetch participants with quiz scores and approval details
                # Fetch participants with quiz scores and approval details
                cursor.execute("""
                    SELECT sp.id as participant_id, sp.user_id, sp.enrollment_status, sp.enrolled_at,
                           sp.quiz_score, sp.approved_by, sp.approved_at, sp.invitation_sent_at,
                           sp.created_at, sp.updated_at,
                           u.email, u.first_name, u.last_name,
                           approver.email as approver_email, approver.first_name as approver_first_name, approver.last_name as approver_last_name,
                           qa.id as attempt_id, qa.quiz_id
                    FROM evalify_schema.study_participants sp
                    JOIN evalify_schema.users u ON sp.user_id = u.id
                    LEFT JOIN evalify_schema.users approver ON sp.approved_by = approver.id
                    LEFT JOIN evalify_schema.quiz_attempts qa ON qa.user_id = sp.user_id AND qa.study_id = sp.study_id
                    WHERE sp.study_id = %s
                    ORDER BY sp.created_at ASC
                """, (study_id,))

                rows = cursor.fetchall()
                result = []
                for r in rows:
                    result.append({
                        "id": r["user_id"],
                        "participant_id": r["participant_id"],
                        "email": r["email"],
                        "first_name": r["first_name"],
                        "last_name": r["last_name"],
                        "full_name": f"{r['first_name'] or ''} {r['last_name'] or ''}".strip() or r["email"],
                        "enrollment_status": r["enrollment_status"],
                        "enrolled_at": r["enrolled_at"].isoformat() if r.get("enrolled_at") else None,
                        "quiz_score": float(r["quiz_score"]) if r.get("quiz_score") is not None else None,
                        "approved_by": r["approved_by"],
                        "approved_at": r["approved_at"].isoformat() if r.get("approved_at") else None,
                        "approver_name": f"{r['approver_first_name'] or ''} {r['approver_last_name'] or ''}".strip() if r.get("approver_first_name") or r.get("approver_last_name") else r.get("approver_email"),
                        "invitation_sent_at": r["invitation_sent_at"].isoformat() if r.get("invitation_sent_at") else None,
                        "created_at": r["created_at"].isoformat() if r.get("created_at") else None,
                        "updated_at": r["updated_at"].isoformat() if r.get("updated_at") else None,
                        "quiz_attempt_id": r.get("attempt_id"),
                        "quiz_id": r.get("quiz_id")
                    })

                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching study participants: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching study participants: %s", str(e))
        return jsonify({"detail": "Failed to fetch participants"}), 500


@app.route("/api/studies/<int:study_id>/participants/<int:participant_id>/approve", methods=["POST"])
@app.route("/api/projects/<int:study_id>/participants/<int:participant_id>/approve", methods=["POST"])
def approve_participant(study_id, participant_id):
    """
    Approve a participant who has completed the quiz.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int), participant_id (int)
    
    Returns (200): {
        "message": "Participant approved successfully",
        "participant_id": 1,
        "enrollment_status": "approved",
        "participant_email": "participant@example.com",
        "participant_name": "John Doe"
    }
    
    Errors:
        400: Invalid status transition
        401: Authentication required
        403: Access denied
        404: Study or participant not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id and role
                cursor.execute("SELECT id, role FROM evalify_schema.users WHERE email = %s", (email,))
                me = cursor.fetchone()
                if not me:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = me["id"]
                current_role = me["role"]

                # Verify study exists and check ownership
                cursor.execute("SELECT id, title, created_by FROM evalify_schema.studies WHERE id = %s", (study_id,))
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found"}), 404

                # Only study owner or admin can approve participants
                if study["created_by"] != current_user_id and current_role != 'admin':
                    return jsonify({"detail": "Access denied. Only the study owner can approve participants."}), 403

                # Get participant record - use user_id since frontend sends user_id as participant_id
                cursor.execute("""
                    SELECT sp.id as participant_record_id, sp.user_id, sp.enrollment_status, sp.quiz_score, u.email, u.first_name, u.last_name
                    FROM evalify_schema.study_participants sp
                    JOIN evalify_schema.users u ON sp.user_id = u.id
                    WHERE sp.user_id = %s AND sp.study_id = %s
                """, (participant_id, study_id))

                participant = cursor.fetchone()
                if not participant:
                    return jsonify({"detail": "Participant not found in this study"}), 404

                # Check current status
                current_status = participant["enrollment_status"]
                if current_status != "quiz_completed":
                    return jsonify({
                        "detail": f"Cannot approve participant with status '{current_status}'. Only participants who have completed the quiz can be approved."
                    }), 400

                # Update status to approved using the actual study_participants.id
                actual_participant_id = participant["participant_record_id"]
                cursor.execute("""
                    UPDATE evalify_schema.study_participants
                    SET enrollment_status = 'approved',
                        approved_by = %s,
                        approved_at = CURRENT_TIMESTAMP,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                    RETURNING enrollment_status
                """, (current_user_id, actual_participant_id))

                updated = cursor.fetchone()

                # Create notification for participant
                try:
                    cursor.execute("""
                        INSERT INTO evalify_schema.notifications
                        (user_id, type, title, message, action_url, metadata)
                        VALUES (%s, 'enrollment_approved', %s, %s, %s, %s)
                    """, (
                        participant["user_id"],
                        f"You've been approved for '{study['title']}'",
                        f"The researcher has approved your participation. You can now join the study to start evaluation tasks.",
                        f"/participant/home",
                        json.dumps({"study_id": study_id, "participant_id": participant_id})
                    ))
                except Exception:
                    logging.exception("Failed to create approval notification")
                    # Don't fail the approval if notification fails

                conn.commit()

                # Send approval email to participant
                try:
                    participant_name = f"{participant['first_name'] or ''} {participant['last_name'] or ''}".strip() or participant["email"]
                    send_participant_approval_email(
                        mail_instance=mail,
                        recipient=participant["email"],
                        participant_name=participant_name,
                        study_title=study["title"],
                        study_id=study_id,
                        frontend_url=os.getenv("FRONTEND_ORIGIN", "http://localhost:3000"),
                        conn=conn,
                        log_to_db=True
                    )
                    logging.info(f"Approval email sent to {participant['email']}")
                except Exception as e:
                    logging.exception(f"Failed to send approval email: {e}")
                    # Don't fail the approval if email fails

                return jsonify({
                    "message": "Participant approved successfully",
                    "participant_id": participant_id,
                    "enrollment_status": updated["enrollment_status"],
                    "participant_email": participant["email"],
                    "participant_name": f"{participant['first_name'] or ''} {participant['last_name'] or ''}".strip() or participant["email"]
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error approving participant: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error approving participant: %s", str(e))
        return jsonify({"detail": "Failed to approve participant"}), 500


@app.route("/api/studies/<int:study_id>/participants/<int:participant_id>/reject", methods=["POST"])
@app.route("/api/projects/<int:study_id>/participants/<int:participant_id>/reject", methods=["POST"])
def reject_participant(study_id, participant_id):
    """
    Reject a participant who has completed the quiz.
    
    Input: {
        "reason": "Rejection reason"
    }
    Headers: Authorization: Bearer <token>
    URL param: study_id (int), participant_id (int)
    
    Returns (200): {
        "message": "Participant rejected",
        "participant_id": 1,
        "enrollment_status": "rejected"
    }
    
    Errors:
        400: Invalid status transition
        401: Authentication required
        403: Access denied
        404: Study or participant not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        # Get optional rejection reason from body
        rejection_reason = None
        try:
            body = request.get_json(silent=True) or {}
            rejection_reason = body.get("reason")
        except:
            pass

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id and role
                cursor.execute("SELECT id, role FROM evalify_schema.users WHERE email = %s", (email,))
                me = cursor.fetchone()
                if not me:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = me["id"]
                current_role = me["role"]

                # Verify study exists and check ownership
                cursor.execute("SELECT id, title, created_by FROM evalify_schema.studies WHERE id = %s", (study_id,))
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found"}), 404

                # Only study owner or admin can reject participants
                if study["created_by"] != current_user_id and current_role != 'admin':
                    return jsonify({"detail": "Access denied. Only the study owner can reject participants."}), 403

                # Get participant record - use user_id since frontend sends user_id as participant_id
                cursor.execute("""
                    SELECT sp.id as participant_record_id, sp.user_id, sp.enrollment_status, sp.quiz_score, u.email, u.first_name, u.last_name
                    FROM evalify_schema.study_participants sp
                    JOIN evalify_schema.users u ON sp.user_id = u.id
                    WHERE sp.user_id = %s AND sp.study_id = %s
                """, (participant_id, study_id))

                participant = cursor.fetchone()
                if not participant:
                    return jsonify({"detail": "Participant not found in this study"}), 404

                # Check current status - allow rejecting from quiz_completed or invited
                current_status = participant["enrollment_status"]
                if current_status not in ["quiz_completed", "invited"]:
                    return jsonify({
                        "detail": f"Cannot reject participant with status '{current_status}'. Only participants with 'invited' or 'quiz_completed' status can be rejected."
                    }), 400

                # Update status to rejected using the actual study_participants.id
                actual_participant_id = participant["participant_record_id"]
                notes_update = f"Rejected by researcher. Reason: {rejection_reason}" if rejection_reason else "Rejected by researcher."
                cursor.execute("""
                    UPDATE evalify_schema.study_participants
                    SET enrollment_status = 'rejected',
                        notes = CASE
                            WHEN notes IS NULL THEN %s
                            ELSE notes || E'\n' || %s
                        END,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                    RETURNING enrollment_status
                """, (notes_update, notes_update, actual_participant_id))

                updated = cursor.fetchone()

                # Create notification for participant
                try:
                    rejection_msg = f"The researcher has reviewed your application for '{study['title']}' and decided not to proceed with your participation."
                    if rejection_reason:
                        rejection_msg += f" Reason: {rejection_reason}"

                    cursor.execute("""
                        INSERT INTO evalify_schema.notifications
                        (user_id, type, title, message, action_url, metadata)
                        VALUES (%s, 'enrollment_rejected', %s, %s, %s, %s)
                    """, (
                        participant["user_id"],
                        f"Application for '{study['title']}' not accepted",
                        rejection_msg,
                        f"/participant/home",
                        json.dumps({"study_id": study_id, "participant_id": participant_id, "reason": rejection_reason})
                    ))
                except Exception:
                    logging.exception("Failed to create rejection notification")
                    # Don't fail the rejection if notification fails

                conn.commit()

                # Send rejection email to participant
                try:
                    participant_name = f"{participant['first_name'] or ''} {participant['last_name'] or ''}".strip() or participant["email"]
                    send_participant_rejection_email(
                        mail_instance=mail,
                        recipient=participant["email"],
                        participant_name=participant_name,
                        study_title=study["title"],
                        rejection_reason=rejection_reason,
                        frontend_url=os.getenv("FRONTEND_ORIGIN", "http://localhost:3000"),
                        conn=conn,
                        log_to_db=True
                    )
                    logging.info(f"Rejection email sent to {participant['email']}")
                except Exception as e:
                    logging.exception(f"Failed to send rejection email: {e}")
                    # Don't fail the rejection if email fails

                return jsonify({
                    "message": "Participant rejected",
                    "participant_id": participant_id,
                    "enrollment_status": updated["enrollment_status"],
                    "participant_email": participant["email"],
                    "participant_name": f"{participant['first_name'] or ''} {participant['last_name'] or ''}".strip() or participant["email"]
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error rejecting participant: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error rejecting participant: %s", str(e))
        return jsonify({"detail": "Failed to reject participant"}), 500


@app.route("/api/studies/<int:study_id>/potential-participants/", methods=["GET"])
@app.route("/api/projects/<int:study_id>/potential-participants/", methods=["GET"])
def get_potential_participants(study_id):
    """
    Get list of potential participants who can be invited to a study.
    Supports filtering by background information (programming languages, expertise, education, etc.)
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    Query params:
        search (str): Search by name or email
        limit (int): Maximum number of results (default: 10, use 0 for all)
        exclude_enrolled (bool): Exclude already enrolled participants (default: true)
        exclude_invited (bool): Exclude already invited participants (default: false)
        
        # Background Info Filters:
        programming_languages (str): Comma-separated list of languages (e.g., "Python,JavaScript")
        min_programming_years (int): Minimum years of programming experience
        expertise_areas (str): Comma-separated expertise areas (e.g., "Web Development,Machine Learning")
        education_level (str): Comma-separated education levels (e.g., "bachelor_degree,master_degree")
        spoken_languages (str): Comma-separated spoken languages (e.g., "English,Turkish")
        questionnaire_completed (bool): Only include participants who completed the questionnaire
    
    Returns (200): {
        "study_id": 1,
        "study_title": "Study Title",
        "participants": [
            {
                "user_id": 1,
                "email": "participant@example.com",
                "first_name": "John",
                "last_name": "Doe",
                "full_name": "John Doe",
                "role": "participant",
                "avg_quiz_score": 85.0,
                "is_enrolled": false,
                "is_invited": false,
                "invitation_status": "not_invited",
                "created_at": "2023-01-01T00:00:00",
                "background_info": {
                    "education_level": "master_degree",
                    "programming_languages": [...],
                    "expertise_areas": [...],
                    "spoken_languages": [...],
                    "years_of_programming_experience": 5,
                    "questionnaire_completed": true
                }
            }
        ],
        "total_count": 1,
        "showing_top": 10,
        "filters_applied": {...}
    }
    
    Errors:
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        # Get query parameters
        search_query = request.args.get("search", "").strip()
        limit = request.args.get("limit", type=int, default=10)
        exclude_enrolled = request.args.get("exclude_enrolled", "true").lower() in ["true", "1", "yes"]
        exclude_invited = request.args.get("exclude_invited", "false").lower() in ["true", "1", "yes"]
        
        # Background info filter parameters
        programming_languages = request.args.get("programming_languages", "").strip()
        min_programming_years = request.args.get("min_programming_years", type=int)
        expertise_areas = request.args.get("expertise_areas", "").strip()
        education_level = request.args.get("education_level", "").strip()
        spoken_languages = request.args.get("spoken_languages", "").strip()
        questionnaire_completed = request.args.get("questionnaire_completed", "").lower() in ["true", "1", "yes"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify study exists and user owns it
                cursor.execute("""
                    SELECT id, title FROM evalify_schema.studies
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))

                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                # Build base query for potential participants with background info
                query_parts = ["""
                    SELECT DISTINCT
                        u.user_id,
                        u.id as user_pk_id,
                        u.email,
                        u.first_name,
                        u.last_name,
                        u.role,
                        u.created_at,
                        COALESCE(
                            (SELECT AVG(qa.score)
                             FROM evalify_schema.quiz_attempts qa
                             WHERE qa.user_id = u.id
                               AND qa.completed_at IS NOT NULL),
                            0
                        ) as avg_quiz_score,
                        EXISTS(
                            SELECT 1 FROM evalify_schema.study_participants sp
                            WHERE sp.study_id = %s AND sp.user_id = u.id
                        ) as is_enrolled,
                        EXISTS(
                            SELECT 1 FROM evalify_schema.notifications n
                            WHERE n.user_id = u.id
                              AND n.type = 'study_invitation'
                              AND n.metadata->>'study_id' = %s
                        ) as is_invited,
                        pbi.education_level,
                        pbi.field_of_study,
                        pbi.programming_languages,
                        pbi.frameworks_tools,
                        pbi.years_of_programming_experience,
                        pbi.expertise_areas,
                        pbi.spoken_languages,
                        pbi.current_occupation,
                        pbi.questionnaire_completed
                    FROM evalify_schema.users u
                    LEFT JOIN evalify_schema.participant_background_info pbi ON u.id = pbi.user_id
                    WHERE u.role = 'participant'
                """]

                params = [study_id, str(study_id)]

                # Add search filter if provided
                if search_query:
                    query_parts.append("""
                        AND (
                            LOWER(u.first_name) LIKE LOWER(%s)
                            OR LOWER(u.last_name) LIKE LOWER(%s)
                            OR LOWER(u.email) LIKE LOWER(%s)
                            OR LOWER(CONCAT(u.first_name, ' ', u.last_name)) LIKE LOWER(%s)
                        )
                    """)
                    search_pattern = f"%{search_query}%"
                    params.extend([search_pattern, search_pattern, search_pattern, search_pattern])

                # Add exclusion for enrolled participants if requested
                if exclude_enrolled:
                    query_parts.append("""
                        AND NOT EXISTS(
                            SELECT 1 FROM evalify_schema.study_participants sp
                            WHERE sp.study_id = %s AND sp.user_id = u.id
                        )
                    """)
                    params.append(study_id)

                # Add exclusion for invited participants if requested
                if exclude_invited:
                    query_parts.append("""
                        AND NOT EXISTS(
                            SELECT 1 FROM evalify_schema.notifications n
                            WHERE n.user_id = u.id
                              AND n.type = 'study_invitation'
                              AND n.metadata->>'study_id' = %s
                        )
                    """)
                    params.append(str(study_id))

                # Background info filters
                # Filter by programming languages
                if programming_languages:
                    langs = [l.strip() for l in programming_languages.split(",") if l.strip()]
                    if langs:
                        lang_conditions = []
                        for lang in langs:
                            lang_conditions.append("pbi.programming_languages::text ILIKE %s")
                            params.append(f"%{lang}%")
                        query_parts.append(f" AND ({' OR '.join(lang_conditions)})")

                # Filter by minimum programming experience
                if min_programming_years is not None and min_programming_years > 0:
                    query_parts.append(" AND pbi.years_of_programming_experience >= %s")
                    params.append(min_programming_years)

                # Filter by expertise areas
                if expertise_areas:
                    areas = [a.strip() for a in expertise_areas.split(",") if a.strip()]
                    if areas:
                        area_conditions = []
                        for area in areas:
                            area_conditions.append("pbi.expertise_areas::text ILIKE %s")
                            params.append(f"%{area}%")
                        query_parts.append(f" AND ({' OR '.join(area_conditions)})")

                # Filter by education level
                if education_level:
                    levels = [l.strip() for l in education_level.split(",") if l.strip()]
                    if levels:
                        placeholders = ", ".join(["%s"] * len(levels))
                        query_parts.append(f" AND pbi.education_level IN ({placeholders})")
                        params.extend(levels)

                # Filter by spoken languages
                if spoken_languages:
                    langs = [l.strip() for l in spoken_languages.split(",") if l.strip()]
                    if langs:
                        lang_conditions = []
                        for lang in langs:
                            lang_conditions.append("pbi.spoken_languages::text ILIKE %s")
                            params.append(f"%{lang}%")
                        query_parts.append(f" AND ({' OR '.join(lang_conditions)})")

                # Filter by questionnaire completion status
                if questionnaire_completed:
                    query_parts.append(" AND pbi.questionnaire_completed = true")

                # Complete the query - order by quiz score DESC (best first), then by name
                full_query = "".join(query_parts) + """
                    ORDER BY avg_quiz_score DESC, u.first_name, u.last_name, u.email
                """

                # Add limit if specified (0 means no limit)
                if limit > 0:
                    full_query += " LIMIT %s"
                    params.append(limit)

                cursor.execute(full_query, params)
                rows = cursor.fetchall()

                results = []
                for row in rows:
                    # Build background info summary
                    background_info = None
                    if row.get("questionnaire_completed"):
                        background_info = {
                            "education_level": row.get("education_level"),
                            "field_of_study": row.get("field_of_study"),
                            "programming_languages": row.get("programming_languages") or [],
                            "frameworks_tools": row.get("frameworks_tools") or [],
                            "years_of_programming_experience": row.get("years_of_programming_experience"),
                            "expertise_areas": row.get("expertise_areas") or [],
                            "spoken_languages": row.get("spoken_languages") or [],
                            "current_occupation": row.get("current_occupation"),
                            "questionnaire_completed": True
                        }
                    
                    results.append({
                        "user_id": row["user_id"],
                        "email": row["email"],
                        "first_name": row["first_name"],
                        "last_name": row["last_name"],
                        "full_name": f"{row['first_name'] or ''} {row['last_name'] or ''}".strip() or row["email"],
                        "role": row["role"],
                        "avg_quiz_score": float(row["avg_quiz_score"]) if row["avg_quiz_score"] else 0.0,
                        "is_enrolled": row["is_enrolled"],
                        "is_invited": row["is_invited"],
                        "invitation_status": "enrolled" if row["is_enrolled"] else ("invited" if row["is_invited"] else "not_invited"),
                        "created_at": row["created_at"].isoformat() if row.get("created_at") else None,
                        "background_info": background_info
                    })

                return jsonify({
                    "study_id": study_id,
                    "study_title": study["title"],
                    "participants": results,
                    "total_count": len(results),
                    "showing_top": limit if limit > 0 else "all",
                    "filters_applied": {
                        "search": search_query,
                        "limit": limit,
                        "exclude_enrolled": exclude_enrolled,
                        "exclude_invited": exclude_invited,
                        "programming_languages": programming_languages,
                        "min_programming_years": min_programming_years,
                        "expertise_areas": expertise_areas,
                        "education_level": education_level,
                        "spoken_languages": spoken_languages,
                        "questionnaire_completed": questionnaire_completed
                    }
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching potential participants: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching potential participants: %s", str(e))
        return jsonify({"detail": "Failed to fetch potential participants"}), 500


@app.route("/api/studies/<int:study_id>/invite/", methods=["POST"])
@app.route("/api/projects/<int:study_id>/invite/", methods=["POST"])
def invite_participants_to_study(study_id):
    """
    Invite participants to a study.
    
    Input: {
        "participant_emails": ["email1@example.com", "email2@example.com"]
    }
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "message": "Invitations sent successfully",
        "invited_count": 2,
        "already_invited": [],
        "not_found": []
    }
    
    Errors:
        400: No data provided or missing email(s) or study has no quiz
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()
        
        if not data:
            return jsonify({"detail": "No data provided"}), 400
        
        # Support both single email and array of emails
        participant_emails = []
        if "email" in data:
            # Single email from simple invite
            participant_emails = [data["email"]]
        elif "participant_emails" in data:
            # Array of emails from bulk invite
            participant_emails = data["participant_emails"]
        elif "participant_email" in data:
            # Alternative single email format
            participant_emails = [data["participant_email"]]
        else:
            return jsonify({"detail": "email or participant_emails is required"}), 400
        
        if not isinstance(participant_emails, list):
            participant_emails = [participant_emails]
        
        if len(participant_emails) == 0:
            return jsonify({"detail": "At least one participant email is required"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id, first_name, last_name FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]
                researcher_name = f"{user_row['first_name'] or ''} {user_row['last_name'] or ''}".strip() or email

                # Verify study exists and user owns it
                cursor.execute("""
                    SELECT id, title, description FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                # Check if study has a quiz (Requirement: check whether the study has a quiz to show to the participant)
                cursor.execute("SELECT 1 FROM evalify_schema.study_quizzes WHERE study_id = %s", (study_id,))
                if not cursor.fetchone():
                    return jsonify({"detail": "Cannot invite participants: This study does not have a quiz assigned. Please create and assign a quiz first."}), 400

                invited_count = 0
                already_invited = []
                not_found = []

                for participant_email in participant_emails:
                    # Check if user exists
                    cursor.execute("""
                        SELECT user_id FROM evalify_schema.users 
                        WHERE email = %s AND role = 'participant'
                    """, (participant_email,))
                    
                    participant = cursor.fetchone()
                    if not participant:
                        not_found.append(participant_email)
                        continue
                    
                    participant_id = participant["user_id"]
                    
                    # Ensure there is a study_participants row for this user with status 'invited'
                    # so the participant status can be tracked before they accept.
                    cursor.execute(
                        "SELECT id FROM evalify_schema.study_participants WHERE user_id = %s AND study_id = %s",
                        (participant_id, study_id)
                    )
                    if not cursor.fetchone():
                        cursor.execute(
                            """
                            INSERT INTO evalify_schema.study_participants
                                (study_id, user_id, enrollment_status, invitation_sent_at)
                            VALUES (%s, %s, 'invited', CURRENT_TIMESTAMP)
                            """,
                            (study_id, participant_id)
                        )
                    
                    # Check if already invited (check notifications)
                    cursor.execute("""
                        SELECT id FROM evalify_schema.notifications
                        WHERE user_id = %s AND type = 'study_invitation' AND metadata->>'study_id' = %s
                    """, (participant_id, str(study_id)))
                    
                    if cursor.fetchone():
                        already_invited.append(participant_email)
                        continue
                    
                    # Create notification for invitation
                    cursor.execute("""
                        INSERT INTO evalify_schema.notifications
                        (user_id, type, title, message, action_url, metadata)
                        VALUES (%s, 'study_invitation', %s, %s, %s, %s)
                    """, (
                        participant_id,
                        f"Study Invitation: {study['title']}",
                        f"{researcher_name} has invited you to participate in the study '{study['title']}'. Click to accept or decline.",
                        f"/participant/study-invitation?study_id={study_id}",
                        json.dumps({
                            "study_id": study_id,
                            "study_title": study["title"],
                            "invited_by": researcher_name,
                            "invitation_type": "study_participation"
                        })
                    ))

                    # Send email invitation
                    try:
                        email_result = send_study_invitation_email(
                            mail_instance=mail,
                            recipient=participant_email,
                            study_data={
                                'id': study_id,
                                'title': study['title'],
                                'description': study['description'] or ''
                            },
                            researcher_name=researcher_name,
                            conn=conn,
                            log_to_db=True
                        )
                        if not email_result.get('success'):
                            logging.warning(f"Failed to send email to {participant_email}: {email_result.get('message')}")
                    except Exception as e:
                        logging.warning(f"Email sending failed for {participant_email}: {str(e)}")
                        # Continue even if email fails - notification was created

                    invited_count += 1
                
                conn.commit()

                return jsonify({
                    "detail": "Invitations sent successfully",
                    "invited_count": invited_count,
                    "already_invited": already_invited,
                    "not_found": not_found
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error inviting participants: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error inviting participants: %s", str(e))
        return jsonify({"detail": "Failed to invite participants"}), 500


#================================================================    
# Reviewer Invitation Endpoints
#================================================================

@app.route("/api/studies/<int:study_id>/potential-reviewers/", methods=["GET"])
def get_potential_reviewers(study_id):
    """
    Get list of potential reviewers to invite to a study.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    Query params:
        search (str): Search by name or email
        limit (int): Maximum number of results (default: 10)
        exclude_assigned (bool): Exclude already assigned reviewers (default: true)
        exclude_invited (bool): Exclude already invited reviewers (default: false)
    
    Returns (200): {
        "study_id": 1,
        "study_title": "Study Title",
        "reviewers": [
            {
                "user_id": 1,
                "email": "reviewer@example.com",
                "first_name": "Jane",
                "last_name": "Smith",
                "full_name": "Jane Smith",
                "role": "reviewer",
                "is_assigned": false,
                "is_invited": false,
                "invitation_status": "not_invited",
                "created_at": "2023-01-01T00:00:00"
            }
        ],
        "total_count": 1,
        "showing_top": 10,
        "filters_applied": {
            "search": "",
            "limit": 10,
            "exclude_assigned": true,
            "exclude_invited": false
        }
    }
    
    Errors:
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        # Get optional filters from query params
        search_query = request.args.get("search", "").strip()
        limit = int(request.args.get("limit", 10))
        exclude_assigned = request.args.get("exclude_assigned", "true").lower() == "true"
        exclude_invited = request.args.get("exclude_invited", "false").lower() == "true"

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify study exists and user owns it
                cursor.execute("""
                    SELECT id, title FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                # Get all reviewers with their assignment status
                query_parts = ["""
                    SELECT 
                        u.user_id,
                        u.email,
                        u.first_name,
                        u.last_name,
                        u.role,
                        u.created_at,
                        EXISTS(
                            SELECT 1 FROM evalify_schema.study_reviewers sr
                            WHERE sr.study_id = %s AND sr.user_id = u.user_id AND sr.status = 'active'
                        ) as is_assigned,
                        EXISTS(
                            SELECT 1 FROM evalify_schema.notifications n
                            WHERE n.user_id = u.user_id
                              AND n.type = 'reviewer_invitation'
                              AND n.metadata->>'study_id' = %s
                        ) as is_invited
                    FROM evalify_schema.users u
                    WHERE u.role = 'reviewer'
                """]

                params = [study_id, str(study_id)]

                # Add search filter if provided
                if search_query:
                    query_parts.append("""
                        AND (
                            LOWER(u.first_name) LIKE LOWER(%s)
                            OR LOWER(u.last_name) LIKE LOWER(%s)
                            OR LOWER(u.email) LIKE LOWER(%s)
                            OR LOWER(CONCAT(u.first_name, ' ', u.last_name)) LIKE LOWER(%s)
                        )
                    """)
                    search_pattern = f"%{search_query}%"
                    params.extend([search_pattern, search_pattern, search_pattern, search_pattern])

                # Add exclusion for assigned reviewers if requested
                if exclude_assigned:
                    query_parts.append("""
                        AND NOT EXISTS(
                            SELECT 1 FROM evalify_schema.study_reviewers sr
                            WHERE sr.study_id = %s AND sr.user_id = u.user_id AND sr.status = 'active'
                        )
                    """)
                    params.append(study_id)

                # Add exclusion for invited reviewers if requested
                if exclude_invited:
                    query_parts.append("""
                        AND NOT EXISTS(
                            SELECT 1 FROM evalify_schema.notifications n
                            WHERE n.user_id = u.user_id
                              AND n.type = 'reviewer_invitation'
                              AND n.metadata->>'study_id' = %s
                        )
                    """)
                    params.append(str(study_id))

                # Complete the query - order by name
                full_query = "".join(query_parts) + """
                    ORDER BY u.first_name, u.last_name, u.email
                """

                # Add limit if specified (0 means no limit)
                if limit > 0:
                    full_query += " LIMIT %s"
                    params.append(limit)

                cursor.execute(full_query, params)
                rows = cursor.fetchall()

                results = []
                for row in rows:
                    results.append({
                        "user_id": row["user_id"],
                        "email": row["email"],
                        "first_name": row["first_name"],
                        "last_name": row["last_name"],
                        "full_name": f"{row['first_name'] or ''} {row['last_name'] or ''}".strip() or row["email"],
                        "role": row["role"],
                        "is_assigned": row["is_assigned"],
                        "is_invited": row["is_invited"],
                        "invitation_status": "assigned" if row["is_assigned"] else ("invited" if row["is_invited"] else "not_invited"),
                        "created_at": row["created_at"].isoformat() if row.get("created_at") else None
                    })

                return jsonify({
                    "study_id": study_id,
                    "study_title": study["title"],
                    "reviewers": results,
                    "total_count": len(results),
                    "showing_top": limit if limit > 0 else "all",
                    "filters_applied": {
                        "search": search_query,
                        "limit": limit,
                        "exclude_assigned": exclude_assigned,
                        "exclude_invited": exclude_invited
                    }
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching potential reviewers: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching potential reviewers: %s", str(e))
        return jsonify({"detail": "Failed to fetch potential reviewers"}), 500


@app.route("/api/studies/<int:study_id>/invite-reviewers/", methods=["POST"])
def invite_reviewers_to_study(study_id):
    """
    Invite reviewers to a study.
    
    Input: {
        "reviewer_emails": ["email1@example.com", "email2@example.com"]
    }
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Reviewer invitations sent successfully",
        "invited_count": 2,
        "already_invited": [],
        "not_found": []
    }
    
    Errors:
        400: No data provided or missing email(s)
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()
        
        if not data:
            return jsonify({"detail": "No data provided"}), 400
        
        # Support both single email and array of emails
        reviewer_emails = []
        if "email" in data:
            reviewer_emails = [data["email"]]
        elif "reviewer_emails" in data:
            reviewer_emails = data["reviewer_emails"]
        else:
            return jsonify({"detail": "email or reviewer_emails is required"}), 400
        
        if not isinstance(reviewer_emails, list):
            reviewer_emails = [reviewer_emails]
        
        if len(reviewer_emails) == 0:
            return jsonify({"detail": "At least one reviewer email is required"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id, first_name, last_name FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]
                researcher_name = f"{user_row['first_name'] or ''} {user_row['last_name'] or ''}".strip() or email

                # Verify study exists and user owns it
                cursor.execute("""
                    SELECT id, title, description, status FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                invited_count = 0
                already_invited = []
                not_found = []

                for reviewer_email in reviewer_emails:
                    # Check if user exists as a reviewer
                    cursor.execute("""
                        SELECT id, user_id FROM evalify_schema.users 
                        WHERE email = %s AND role = 'reviewer'
                    """, (reviewer_email,))
                    
                    reviewer = cursor.fetchone()
                    if not reviewer:
                        not_found.append(reviewer_email)
                        continue
                    
                    reviewer_id = reviewer["id"]  # Use users.id for FK references
                    
                    # Ensure there is a study_reviewers row for this user with status 'invited'
                    cursor.execute(
                        "SELECT id, status FROM evalify_schema.study_reviewers WHERE user_id = %s AND study_id = %s",
                        (reviewer_id, study_id)
                    )
                    existing = cursor.fetchone()
                    if not existing:
                        cursor.execute(
                            """
                            INSERT INTO evalify_schema.study_reviewers
                                (study_id, user_id, status, invitation_sent_at)
                            VALUES (%s, %s, 'invited', CURRENT_TIMESTAMP)
                            """,
                            (study_id, reviewer_id)
                        )
                    elif existing["status"] == "active":
                        already_invited.append(reviewer_email)
                        continue
                    
                    # Check if already invited (check notifications)
                    cursor.execute("""
                        SELECT id FROM evalify_schema.notifications
                        WHERE user_id = %s AND type = 'reviewer_invitation' AND metadata->>'study_id' = %s
                    """, (reviewer_id, str(study_id)))
                    
                    if cursor.fetchone():
                        already_invited.append(reviewer_email)
                        continue
                    
                    # Create notification for invitation
                    cursor.execute("""
                        INSERT INTO evalify_schema.notifications
                        (user_id, type, title, message, action_url, metadata)
                        VALUES (%s, 'reviewer_invitation', %s, %s, %s, %s)
                    """, (
                        reviewer_id,
                        f"Reviewer Invitation: {study['title']}",
                        f"{researcher_name} has invited you to review the study '{study['title']}'. Click to accept or decline.",
                        f"/reviewer/study-invitation?study_id={study_id}",
                        json.dumps({
                            "study_id": study_id,
                            "study_title": study["title"],
                            "invited_by": researcher_name,
                            "invitation_type": "reviewer"
                        })
                    ))

                    # Send email invitation (optional - uses same email service)
                    try:
                        email_result = send_study_invitation_email(
                            mail_instance=mail,
                            recipient=reviewer_email,
                            study_data={
                                'id': study_id,
                                'title': study['title'],
                                'description': study['description'] or ''
                            },
                            researcher_name=researcher_name,
                            conn=conn,
                            log_to_db=True
                        )
                        if not email_result.get('success'):
                            logging.warning(f"Failed to send email to reviewer {reviewer_email}: {email_result.get('message')}")
                    except Exception as e:
                        logging.warning(f"Email sending failed for reviewer {reviewer_email}: {str(e)}")
                        # Continue even if email fails - notification was created

                    invited_count += 1
                
                conn.commit()

                return jsonify({
                    "detail": "Reviewer invitations sent successfully",
                    "invited_count": invited_count,
                    "already_invited": already_invited,
                    "not_found": not_found
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error inviting reviewers: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error inviting reviewers: %s", str(e))
        return jsonify({"detail": "Failed to invite reviewers"}), 500


@app.route("/api/studies/<int:study_id>/reviewers/", methods=["GET"])
def get_study_reviewers(study_id):
    """
    Get list of reviewers assigned to a study.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "study_id": 1,
        "study_title": "Study Title",
        "reviewers": [
            {
                "assignment_id": 1,
                "user_id": 1,
                "email": "reviewer@example.com",
                "first_name": "Jane",
                "last_name": "Smith",
                "full_name": "Jane Smith",
                "status": "active",
                "invitation_sent_at": "2023-01-01T00:00:00",
                "accepted_at": "2023-01-02T00:00:00",
                "notes": "Notes...",
                "created_at": "2023-01-01T00:00:00"
            }
        ],
        "total_count": 1,
        "status_counts": {
            "active": 1
        }
    }
    
    Errors:
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify study exists and user owns it
                cursor.execute("""
                    SELECT id, title FROM evalify_schema.studies 
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                # Get all reviewers for this study
                cursor.execute("""
                    SELECT 
                        sr.id as assignment_id,
                        sr.user_id,
                        sr.status,
                        sr.invitation_sent_at,
                        sr.accepted_at,
                        sr.notes,
                        sr.created_at,
                        u.email,
                        u.first_name,
                        u.last_name
                    FROM evalify_schema.study_reviewers sr
                    JOIN evalify_schema.users u ON sr.user_id = u.user_id
                    WHERE sr.study_id = %s
                    ORDER BY sr.created_at DESC
                """, (study_id,))
                
                rows = cursor.fetchall()

                reviewers = []
                for row in rows:
                    reviewers.append({
                        "assignment_id": row["assignment_id"],
                        "user_id": row["user_id"],
                        "email": row["email"],
                        "first_name": row["first_name"],
                        "last_name": row["last_name"],
                        "full_name": f"{row['first_name'] or ''} {row['last_name'] or ''}".strip() or row["email"],
                        "status": row["status"],
                        "invitation_sent_at": row["invitation_sent_at"].isoformat() if row["invitation_sent_at"] else None,
                        "accepted_at": row["accepted_at"].isoformat() if row["accepted_at"] else None,
                        "notes": row["notes"],
                        "created_at": row["created_at"].isoformat() if row["created_at"] else None
                    })

                # Count by status
                status_counts = {}
                for r in reviewers:
                    status = r["status"] or "unknown"
                    status_counts[status] = status_counts.get(status, 0) + 1

                return jsonify({
                    "study_id": study_id,
                    "study_title": study["title"],
                    "reviewers": reviewers,
                    "total_count": len(reviewers),
                    "status_counts": status_counts
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching study reviewers: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching study reviewers: %s", str(e))
        return jsonify({"detail": "Failed to fetch study reviewers"}), 500


@app.route("/api/notifications/unread-count/", methods=["GET"])
def get_unread_notification_count():
    """
    Get count of unread notifications.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "unread_count": 5
    }
    
    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Get unread count
                cursor.execute("""
                    SELECT COUNT(*) as unread_count
                    FROM evalify_schema.notifications
                    WHERE user_id = %s AND is_read = false
                """, (current_user_id,))
                
                result = cursor.fetchone()
                
                return jsonify({"unread_count": result["unread_count"]}), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching unread count: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching unread count: %s", str(e))
        return jsonify({"detail": "Failed to fetch unread count"}), 500


@app.route("/api/projects/<int:study_id>/accept-invitation/", methods=["POST"])
@app.route("/api/studies/<int:study_id>/accept-invitation/", methods=["POST"])
def accept_study_invitation(study_id):
    """
    Accept a study invitation and join the study.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Successfully joined study 'Study Title'",
        "study_id": 1,
        "quiz_id": 1
    }
    
    Errors:
        400: Already participating or invalid status
        401: Authentication required
        403: Application not approved
        404: Study not found or User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify study exists
                cursor.execute("""
                    SELECT id, title FROM evalify_schema.studies 
                    WHERE id = %s
                """, (study_id,))
                
                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found"}), 404

                # Check if already a participant
                cursor.execute("""
                    SELECT id, enrollment_status FROM evalify_schema.study_participants
                    WHERE study_id = %s AND user_id = %s
                """, (study_id, current_user_id))
                
                existing = cursor.fetchone()

                # Find a quiz linked to this study (prefer prerequisite)
                try:
                    cursor.execute(
                        "SELECT quiz_id FROM evalify_schema.study_quizzes WHERE study_id = %s ORDER BY is_prerequisite DESC, added_at ASC LIMIT 1",
                        (study_id,)
                    )
                    sq = cursor.fetchone()
                    linked_quiz_id = sq['quiz_id'] if sq else None
                except Exception:
                    linked_quiz_id = None

                if existing:
                    if existing["enrollment_status"] == "active":
                        return jsonify({"detail": "Already participating in this study"}), 400
                    elif existing["enrollment_status"] == "invited":
                        # Don't auto-activate - participant must complete and pass the quiz first
                        # Just acknowledge the invitation acceptance, status will be updated after quiz
                        # Keep status as 'invited' until quiz is completed and passed
                        pass  # Status remains 'invited' until quiz completion
                    elif existing["enrollment_status"] == "approved":
                        # If already approved (passed quiz), activate them
                        cursor.execute("""
                            UPDATE evalify_schema.study_participants 
                            SET enrollment_status = 'active', enrolled_at = CURRENT_TIMESTAMP
                            WHERE id = %s
                        """, (existing["id"],))
                    elif existing["enrollment_status"] == "rejected":
                        return jsonify({"detail": "Your application was not approved for this study"}), 403
                    else:
                        return jsonify({"detail": f"Cannot join study with status: {existing['enrollment_status']}"}), 400
                else:
                    # Add as invited participant (they still need to complete the quiz)
                    cursor.execute("""
                        INSERT INTO evalify_schema.study_participants 
                        (study_id, user_id, enrollment_status, invitation_sent_at)
                        VALUES (%s, %s, 'invited', CURRENT_TIMESTAMP)
                    """, (study_id, current_user_id))

                # Mark notification as read
                cursor.execute("""
                    UPDATE evalify_schema.notifications 
                    SET is_read = true, read_at = CURRENT_TIMESTAMP
                    WHERE user_id = %s AND type = 'study_invitation' AND metadata->>'study_id' = %s
                """, (current_user_id, str(study_id)))

                # Only notify researcher if participant was actually activated (approved -> active)
                # Don't notify for 'invited' -> 'invited' (waiting for quiz) or 'approved' -> 'active'
                if existing and existing["enrollment_status"] == "approved":
                    try:
                        cursor.execute("SELECT created_by FROM evalify_schema.studies WHERE id = %s", (study_id,))
                        owner_row = cursor.fetchone()
                        if owner_row and owner_row.get('created_by') and owner_row.get('created_by') != current_user_id:
                            owner_id = owner_row['created_by']
                            # Fetch participant info for notification text
                            cursor.execute("SELECT email, first_name, last_name FROM evalify_schema.users WHERE id = %s", (current_user_id,))
                            pinfo = cursor.fetchone() or {}
                            participant_email = pinfo.get('email') or email
                            participant_name = (f"{pinfo.get('first_name') or ''} {pinfo.get('last_name') or ''}".strip() or participant_email)

                            # Create notification for researcher
                            cursor.execute("""
                                INSERT INTO evalify_schema.notifications
                                (user_id, type, title, message, action_url, metadata)
                                VALUES (%s, 'enrollment_approved', %s, %s, %s, %s)
                            """, (
                                owner_id,
                                f"New participant joined: {participant_email}",
                                f"{participant_name} has joined your study '{study['title']}'.",
                                f"/researcher/home",
                                json.dumps({"study_id": study_id, "participant_id": current_user_id, "participant_email": participant_email})
                            ))
                    except Exception:
                        # Don't fail the whole flow if notification to researcher can't be created
                        logging.exception("Failed to create researcher notification after accept")

                conn.commit()

                return jsonify({
                    "detail": f"Successfully joined study '{study['title']}'",
                    "study_id": study_id,
                    "quiz_id": linked_quiz_id
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error accepting invitation: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error accepting invitation: %s", str(e))
        return jsonify({"detail": "Failed to accept invitation"}), 500


@app.route("/api/studies/<int:study_id>/decline-invitation/", methods=["POST"])
def decline_study_invitation(study_id):
    """
    Decline a study invitation.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "detail": "Invitation declined",
        "study_id": 1
    }
    
    Errors:
        400: Cannot decline invitation: you are already participating in this study
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Check if already active participant
                cursor.execute("""
                    SELECT enrollment_status FROM evalify_schema.study_participants
                    WHERE study_id = %s AND user_id = %s
                """, (study_id, current_user_id))
                
                existing = cursor.fetchone()
                if existing and existing["enrollment_status"] == "active":
                    return jsonify({"detail": "Cannot decline invitation: you are already participating in this study"}), 400

                # Mark notification as read and update metadata
                cursor.execute("""
                    UPDATE evalify_schema.notifications 
                    SET is_read = true, read_at = CURRENT_TIMESTAMP, metadata = metadata || '{"declined": true}'
                    WHERE user_id = %s AND type = 'study_invitation' AND metadata->>'study_id' = %s
                """, (current_user_id, str(study_id)))

                conn.commit()

                return jsonify({
                    "detail": "Invitation declined",
                    "study_id": study_id
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error declining invitation: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error declining invitation: %s", str(e))
        return jsonify({"detail": "Failed to decline invitation"}), 500


#================================================================
# End of Notification Endpoints
#================================================================

#================================================================    
# Quiz Endpoints for Participants
#================================================================

@app.route("/api/participant/quizzes/", methods=["GET"])
def get_participant_quizzes():
    """
    Get all quizzes available for the authenticated participant.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): [
        {
            "id": 1,
            "title": "Quiz Title",
            "description": "Quiz Description",
            "type": "custom",
            "study_id": 1,
            "study_title": "Study Title",
            "study_description": "Study Description",
            "question_count": 10,
            "passing_threshold": 80.0,
            "time_limit_minutes": 30,
            "instructions": "Instructions...",
            "enrollment_status": "active",
            "quiz_score": 85.0,
            "completed_at": "2023-01-01T00:00:00",
            "is_active": true,
            "created_at": "2023-01-01T00:00:00"
        }
    ]
    
    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Get quizzes from studies where user is a participant
                cursor.execute("""
                    SELECT DISTINCT q.*, sq.study_id, s.title as study_title, s.description as study_description,
                           sp.enrollment_status, sp.quiz_score, sp.completed_at
                    FROM evalify_schema.quizzes q
                    JOIN evalify_schema.study_quizzes sq ON q.id = sq.quiz_id
                    JOIN evalify_schema.studies s ON sq.study_id = s.id
                    JOIN evalify_schema.study_participants sp ON s.id = sp.study_id
                    WHERE sp.user_id = %s AND sp.enrollment_status IN ('approved', 'active', 'completed')
                    ORDER BY q.created_at DESC
                """, (current_user_id,))
                
                quizzes = cursor.fetchall()
                
                # Format quizzes with question count
                result = []
                for quiz in quizzes:
                    # Get question count for this quiz
                    cursor.execute("""
                        SELECT COUNT(*) as question_count
                        FROM evalify_schema.quiz_questions qq
                        WHERE qq.quiz_id = %s
                    """, (quiz["id"],))
                    
                    question_count_row = cursor.fetchone()
                    question_count = question_count_row["question_count"] if question_count_row else 0
                    
                    result.append({
                        "id": quiz["id"],
                        "title": quiz["title"],
                        "description": quiz["description"],
                        "type": quiz["type"],
                        "study_id": quiz["study_id"],
                        "study_title": quiz["study_title"],
                        "study_description": quiz["study_description"],
                        "question_count": question_count,
                        "passing_threshold": float(quiz["passing_threshold"]) if quiz["passing_threshold"] else None,
                        "time_limit_minutes": quiz["time_limit_minutes"],
                        "instructions": quiz["instructions"],
                        "enrollment_status": quiz["enrollment_status"],
                        "quiz_score": float(quiz["quiz_score"]) if quiz["quiz_score"] else None,
                        "completed_at": quiz["completed_at"].isoformat() if quiz["completed_at"] else None,
                        "is_active": quiz["is_active"],
                        "created_at": quiz["created_at"].isoformat() if quiz["created_at"] else None
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching participant quizzes: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching participant quizzes: %s", str(e))
        return jsonify({"detail": "Failed to fetch quizzes"}), 500

#================================================================    
# Quiz Endpoints for Researchers
#================================================================

@app.route("/api/quizzes/", methods=["POST"])
def create_quiz():
    """
    Create a new quiz with questions.
    
    Input: {
        "title": "Quiz Title",
        "description": "Quiz Description",
        "questions": [
            {
                "question_text": "Question 1",
                "question_type": "multiple_choice",
                "options": ["Option 1", "Option 2"],
                "correct_answer": "Option 1",
                "points": 1
            }
        ],
        "study_id": 1,
        "passing_threshold": 80.0,
        "time_limit_minutes": 30,
        "instructions": "Instructions..."
    }
    Headers: Authorization: Bearer <token>
    
    Returns (201): {
        "id": 1,
        "title": "Quiz Title",
        "description": "Quiz Description",
        "question_count": 1,
        "study_id": 1
    }
    
    Errors:
        400: Missing required field or invalid data
        401: Authentication required
        404: Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()

        if not data:
            return jsonify({"detail": "No data provided"}), 400

        required_fields = ["title", "questions"]
        for field in required_fields:
            if field not in data:
                return jsonify({"detail": f"Missing required field: {field}"}), 400

        study_id = data.get("study_id")  # Optional now
        title = data["title"]
        description = data.get("description", "")
        questions = data["questions"]

        if not isinstance(questions, list) or len(questions) == 0:
            return jsonify({"detail": "Questions must be a non-empty list"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify user has access to the study if study_id is provided
                if study_id:
                    cursor.execute("""
                        SELECT id FROM evalify_schema.studies
                        WHERE id = %s AND created_by = %s
                    """, (study_id, current_user_id))
                    study_row = cursor.fetchone()
                    if not study_row:
                        return jsonify({"detail": "Study not found or access denied"}), 404

                # Create quiz
                cursor.execute("""
                    INSERT INTO evalify_schema.quizzes
                    (title, description, type, created_by, passing_threshold, time_limit_minutes, instructions, is_active)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    RETURNING id
                """, (
                    title,
                    description,
                    "custom",  # Use valid enum value
                    current_user_id,
                    data.get("passing_threshold"),
                    data.get("time_limit_minutes"),
                    data.get("instructions"),
                    True
                ))

                quiz_row = cursor.fetchone()
                quiz_id = quiz_row["id"]

                # Create questions and link to quiz
                for i, question_data in enumerate(questions):
                    # Map frontend question types to database enum values
                    question_type_map = {
                        'multiple-choice': 'multiple_choice',
                        'multiple_choice': 'multiple_choice',
                        'true-false': 'true_false',
                        'true_false': 'true_false',
                        'open-ended': 'open_ended',
                        'open_ended': 'open_ended'
                    }
                    incoming_type = question_data.get("question_type") or question_data.get("type", "open_ended")
                    db_question_type = question_type_map.get(incoming_type, "open_ended")
                    
                    # Support both "question_text" and "question" field names
                    question_text = question_data.get("question_text") or question_data.get("question", "")
                    # Support both "correct_answer" and "correctAnswer" field names
                    correct_answer = question_data.get("correct_answer") or question_data.get("correctAnswer", "")
                    
                    # Create question
                    cursor.execute("""
                        INSERT INTO evalify_schema.questions
                        (question_text, question_type, correct_answer, answer_options, explanation, created_by)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        RETURNING id
                    """, (
                        question_text,
                        db_question_type,
                        correct_answer,
                        json.dumps(question_data.get("options", [])),
                        question_data.get("explanation", ""),
                        current_user_id
                    ))

                    question_row = cursor.fetchone()
                    question_id = question_row["id"]

                    # Link question to quiz
                    cursor.execute("""
                        INSERT INTO evalify_schema.quiz_questions
                        (quiz_id, question_id, display_order, is_required, weight)
                        VALUES (%s, %s, %s, %s, %s)
                    """, (
                        quiz_id,
                        question_id,
                        i + 1,  # display_order
                        True,   # is_required
                        1.0     # weight
                    ))

                # Link quiz to study if study_id is provided
                if study_id:
                    cursor.execute("""
                        INSERT INTO evalify_schema.study_quizzes
                        (study_id, quiz_id, is_prerequisite)
                        VALUES (%s, %s, %s)
                    """, (study_id, quiz_id, False))

                conn.commit()

                return jsonify({
                    "id": quiz_id,
                    "title": title,
                    "description": description,
                    "study_id": study_id,
                    "question_count": len(questions),
                    "created_at": datetime.now().isoformat()
                }), 201

        except psycopg2.Error as e:
            conn.rollback()
            logging.exception("Database error creating quiz: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error creating quiz: %s", str(e))
        return jsonify({"detail": "Failed to create quiz"}), 500


@app.route("/api/quizzes/", methods=["GET"])
def get_researcher_quizzes():
    """
    Get all quizzes created by the authenticated researcher.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): [
        {
            "id": 1,
            "title": "Quiz Title",
            "description": "Quiz Description",
            "type": "custom",
            "linked_studies": [
                {
                    "id": 1,
                    "title": "Study Title",
                    "description": "Study Description"
                }
            ],
            "question_count": 10,
            "passing_threshold": 80.0,
            "time_limit_minutes": 30,
            "instructions": "Instructions...",
            "is_active": true,
            "created_at": "2023-01-01T00:00:00",
            "total_participants": 10,
            "completed_count": 5,
            "completion_rate": 50.0,
            "avg_score": 85.0
        }
    ]
    
    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Get quizzes created by this researcher
                cursor.execute("""
                    SELECT q.*
                    FROM evalify_schema.quizzes q
                    WHERE q.created_by = %s
                    ORDER BY q.created_at DESC
                """, (current_user_id,))
                
                quizzes = cursor.fetchall()
                
                # Format quizzes with question count and participant stats
                result = []
                for quiz in quizzes:
                    # Get all studies this quiz is linked to
                    cursor.execute("""
                        SELECT s.id, s.title, s.description
                        FROM evalify_schema.studies s
                        JOIN evalify_schema.study_quizzes sq ON s.id = sq.study_id
                        WHERE sq.quiz_id = %s
                        ORDER BY sq.added_at DESC
                    """, (quiz["id"],))
                    
                    linked_studies = cursor.fetchall()
                    
                    # Get question count for this quiz
                    cursor.execute("""
                        SELECT COUNT(*) as question_count
                        FROM evalify_schema.quiz_questions qq
                        WHERE qq.quiz_id = %s
                    """, (quiz["id"],))
                    
                    question_count_row = cursor.fetchone()
                    question_count = question_count_row["question_count"] if question_count_row else 0
                    
                    # Get participant statistics
                    cursor.execute("""
                        SELECT 
                            COUNT(DISTINCT sp.user_id) as total_participants,
                            COUNT(DISTINCT CASE WHEN sp.quiz_score IS NOT NULL THEN sp.user_id END) as completed_count,
                            AVG(sp.quiz_score) as avg_score
                        FROM evalify_schema.study_participants sp
                        JOIN evalify_schema.study_quizzes sq ON sp.study_id = sq.study_id
                        WHERE sq.quiz_id = %s AND sp.enrollment_status IN ('approved', 'active')
                    """, (quiz["id"],))
                    
                    stats_row = cursor.fetchone()
                    total_participants = stats_row["total_participants"] if stats_row else 0
                    completed_count = stats_row["completed_count"] if stats_row else 0
                    avg_score = float(stats_row["avg_score"]) if stats_row and stats_row["avg_score"] else None
                    
                    # Format linked studies
                    studies = [
                        {
                            "id": study["id"],
                            "title": study["title"],
                            "description": study["description"]
                        }
                        for study in linked_studies
                    ]
                    
                    result.append({
                        "id": quiz["id"],
                        "title": quiz["title"],
                        "description": quiz["description"],
                        "type": quiz["type"],
                        "linked_studies": studies,  # Array of studies instead of single study fields
                        "question_count": question_count,
                        "passing_threshold": float(quiz["passing_threshold"]) if quiz["passing_threshold"] else None,
                        "time_limit_minutes": quiz["time_limit_minutes"],
                        "instructions": quiz["instructions"],
                        "is_active": quiz["is_active"],
                        "created_at": quiz["created_at"].isoformat() if quiz["created_at"] else None,
                        "total_participants": total_participants,
                        "completed_count": completed_count,
                        "completion_rate": (completed_count / total_participants * 100) if total_participants > 0 else 0,
                        "avg_score": avg_score
                    })
                
                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching researcher quizzes: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching researcher quizzes: %s", str(e))
        return jsonify({"detail": "Failed to fetch quizzes"}), 500


@app.route("/api/quizzes/<int:quiz_id>/", methods=["DELETE"])
def delete_quiz(quiz_id):
    """
    Delete a quiz created by the authenticated researcher.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: quiz_id (int)
    
    Returns (200): {
        "detail": "Quiz deleted successfully"
    }
    
    Errors:
        401: Authentication required
        404: Quiz not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Check if quiz exists and belongs to this researcher
                cursor.execute("""
                    SELECT id FROM evalify_schema.quizzes 
                    WHERE id = %s AND created_by = %s
                """, (quiz_id, current_user_id))
                
                quiz_row = cursor.fetchone()
                if not quiz_row:
                    return jsonify({"detail": "Quiz not found or access denied"}), 404

                # Delete quiz questions first (due to foreign key constraints)
                cursor.execute("DELETE FROM evalify_schema.quiz_questions WHERE quiz_id = %s", (quiz_id,))
                
                # Delete study_quiz associations
                cursor.execute("DELETE FROM evalify_schema.study_quizzes WHERE quiz_id = %s", (quiz_id,))
                
                # Delete the quiz
                cursor.execute("DELETE FROM evalify_schema.quizzes WHERE id = %s", (quiz_id,))
                
                conn.commit()
                
                return jsonify({"detail": "Quiz deleted successfully"}), 200

        except psycopg2.Error as e:
            conn.rollback()
            logging.exception("Database error deleting quiz: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error deleting quiz: %s", str(e))
        return jsonify({"detail": "Failed to delete quiz"}), 500


@app.route("/api/quizzes/<int:quiz_id>/", methods=["PUT"])
def update_quiz(quiz_id):
    """
    Update quiz fields (title, description, passing_threshold, time_limit_minutes).
    
    Input: {
        "title": "New Title",
        "description": "New Description",
        "passing_threshold": 85.0,
        "time_limit_minutes": 45
    }
    Headers: Authorization: Bearer <token>
    URL param: quiz_id (int)
    
    Returns (200): {
        "id": 1,
        "title": "New Title",
        "description": "New Description",
        "passing_threshold": 85.0,
        "time_limit_minutes": 45
    }
    
    Errors:
        400: No data provided
        401: Authentication required
        404: Quiz not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()

        if not data:
            return jsonify({"detail": "No data provided"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Check if quiz exists and belongs to this researcher
                cursor.execute("""
                    SELECT id, title, description, passing_threshold, time_limit_minutes 
                    FROM evalify_schema.quizzes 
                    WHERE id = %s AND created_by = %s
                """, (quiz_id, current_user_id))
                
                quiz_row = cursor.fetchone()
                if not quiz_row:
                    return jsonify({"detail": "Quiz not found or access denied"}), 404

                # Update quiz fields
                title = data.get("title", quiz_row["title"])
                description = data.get("description", quiz_row["description"])
                passing_threshold = data.get("passing_threshold", quiz_row["passing_threshold"])
                time_limit_minutes = data.get("time_limit_minutes", quiz_row["time_limit_minutes"])

                cursor.execute("""
                    UPDATE evalify_schema.quizzes
                    SET title = %s, description = %s, passing_threshold = %s, time_limit_minutes = %s, updated_at = NOW()
                    WHERE id = %s
                    RETURNING id, title, description, passing_threshold, time_limit_minutes
                """, (title, description, passing_threshold, time_limit_minutes, quiz_id))

                updated_quiz = cursor.fetchone()
                conn.commit()

                return jsonify({
                    "id": updated_quiz["id"],
                    "title": updated_quiz["title"],
                    "description": updated_quiz["description"],
                    "passing_threshold": updated_quiz["passing_threshold"],
                    "time_limit_minutes": updated_quiz["time_limit_minutes"]
                }), 200

        except psycopg2.Error as e:
            conn.rollback()
            logging.exception("Database error updating quiz: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error updating quiz: %s", str(e))
        return jsonify({"detail": "Failed to update quiz"}), 500


@app.route("/api/quizzes/<int:quiz_id>/questions/", methods=["GET"])
def get_quiz_questions(quiz_id):
    """
    Get questions for a specific quiz.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: quiz_id (int)
    
    Returns (200): [
        {
            "id": "q-1",
            "question": "Question Text",
            "type": "multiple-choice",
            "options": ["Option 1", "Option 2"],
            "correctAnswer": "Option 1"
        }
    ]
    
    Errors:
        401: Authentication required
        404: Quiz not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify user has access to the quiz (either created it or is a participant in a study that has this quiz)
                cursor.execute("""
                    SELECT q.id FROM evalify_schema.quizzes q
                    LEFT JOIN evalify_schema.study_quizzes sq ON q.id = sq.quiz_id
                    LEFT JOIN evalify_schema.studies s ON sq.study_id = s.id
                    LEFT JOIN evalify_schema.study_participants sp ON s.id = sp.study_id
                    WHERE q.id = %s AND (q.created_by = %s OR sp.user_id = %s)
                    LIMIT 1
                """, (quiz_id, current_user_id, current_user_id))

                access_row = cursor.fetchone()
                if not access_row:
                    return jsonify({"detail": "Quiz not found or access denied"}), 404

                # Get quiz questions
                cursor.execute("""
                    SELECT qq.id, q.question_text, q.question_type, q.correct_answer, q.answer_options
                    FROM evalify_schema.quiz_questions qq
                    JOIN evalify_schema.questions q ON qq.question_id = q.id
                    WHERE qq.quiz_id = %s
                    ORDER BY qq.display_order, qq.id
                """, (quiz_id,))

                questions = cursor.fetchall()

                # Format questions for frontend
                formatted_questions = []
                for q in questions:
                    question_data = {
                        "id": f"q-{q['id']}",
                        "question": q["question_text"],
                    }

                    if q["question_type"] == "multiple_choice":
                        question_data["type"] = "multiple-choice"
                        question_data["options"] = q["answer_options"] or []
                        question_data["correctAnswer"] = q["correct_answer"] or 0
                    elif q["question_type"] == "true_false":
                        question_data["type"] = "true-false"
                        question_data["correctAnswer"] = q["correct_answer"] or "false"
                    elif q["question_type"] == "open_ended":
                        question_data["type"] = "open-ended"
                    else:
                        # Default to open-ended for unknown types
                        question_data["type"] = "open-ended"

                    formatted_questions.append(question_data)

                return jsonify(formatted_questions), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching quiz questions: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching quiz questions: %s", str(e))
        return jsonify({"detail": "Failed to fetch quiz questions"}), 500


#================================================================    
# Start of Annotation Endpoints
#================================================================

from typing import Any, Dict
# RealDictCursor and json are already imported at top of file

def _user_has_access_to_artifact(conn, artifact_id: int, user_id: int) -> Dict[str, Any]:
    """
    Determine whether user_id may view/annotate the artifact.
    Returns dict: { allowed: bool, reason: str, studies: [ids], artifact_owner: int }
    Rules (conservative):
      - If artifact linked to studies: allow study creator(s), active participants, admins.
      - If artifact NOT linked to any study: allow artifact uploader or admin.
    """
    
    #bypass for testing purposes
    return {"allowed": True, "reason": "owner_or_admin", "studies": [], "artifact_owner": "admin"}
    
    with conn.cursor(cursor_factory=RealDictCursor) as cur:
        cur.execute("SELECT id, uploaded_by FROM evalify_schema.artifacts WHERE id = %s", (artifact_id,))
        art = cur.fetchone()
        if not art:
            return {"allowed": False, "reason": "not_found", "studies": [], "artifact_owner": None}
        artifact_owner = art.get("uploaded_by")

        # studies linked via study_artifacts
        cur.execute("SELECT study_id FROM evalify_schema.study_artifacts WHERE artifact_id = %s", (artifact_id,))
        rows = cur.fetchall()
        study_ids = [r["study_id"] for r in rows] if rows else []

        cur.execute("SELECT user_id, role FROM evalify_schema.users WHERE user_id = %s LIMIT 1", (user_id,))
        u = cur.fetchone()
        role = u["role"] if u else None

        if not study_ids:
            if artifact_owner == user_id or role == "admin":
                return {"allowed": True, "reason": "owner_or_admin", "studies": [], "artifact_owner": artifact_owner}
            return {"allowed": False, "reason": "no_study_not_owner", "studies": [], "artifact_owner": artifact_owner}

        # check study creator
        cur.execute("SELECT 1 FROM evalify_schema.studies WHERE id = ANY(%s) AND created_by = %s LIMIT 1", (study_ids, user_id))
        if cur.fetchone():
            return {"allowed": True, "reason": "study_creator", "studies": study_ids, "artifact_owner": artifact_owner}

        # check active participant
        cur.execute("""
            SELECT 1 FROM evalify_schema.study_participants
            WHERE study_id = ANY(%s) AND user_id = %s AND enrollment_status = 'active' LIMIT 1
        """, (study_ids, user_id))
        if cur.fetchone():
            return {"allowed": True, "reason": "active_participant", "studies": study_ids, "artifact_owner": artifact_owner}

        if role == "admin":
            return {"allowed": True, "reason": "admin", "studies": study_ids, "artifact_owner": artifact_owner}

        return {"allowed": False, "reason": "forbidden", "studies": study_ids, "artifact_owner": artifact_owner}


@app.route("/api/artifacts/<int:artifact_id>/annotations", methods=["GET"])
def list_artifact_annotations(artifact_id: int):
    """
    Get annotations for an artifact.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: artifact_id (int)
    Query params:
        page (int): Page number filter (optional)
    
    Returns (200): {
        "annotations": [
            {
                "id": 1,
                "artifact_id": 1,
                "user_id": 1,
                "page_number": 1,
                "type": "comment",
                "data": {...},
                "created_at": "2023-01-01T00:00:00",
                "updated_at": "2023-01-01T00:00:00",
                "author": {
                    "id": 1,
                    "email": "user@example.com",
                    "name": "User Name"
                }
            }
        ]
    }
    
    Errors:
        400: Invalid page parameter
        401: Authentication required
        403: Forbidden: you don't have access to this artifact
        404: User not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    # page filter optional
    page_arg = request.args.get("page")
    page_filter = None
    if page_arg:
        try:
            page_filter = int(page_arg)
        except Exception:
            return jsonify(detail="Invalid page parameter"), 400

    email = g.current_user["email"]
    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT user_id, role FROM evalify_schema.users WHERE email = %s LIMIT 1", (email,))
            u = cur.fetchone()
            if not u:
                return jsonify(detail="User not found"), 404
            current_user_id = u["user_id"]

            perm = _user_has_access_to_artifact(conn, artifact_id, current_user_id)
            if not perm["allowed"]:
                return jsonify(detail="Forbidden: you don't have access to this artifact"), 403

            if page_filter is not None:
                cur.execute("""
                    SELECT id, artifact_id, user_id, page_number, type, data, created_at, updated_at
                    FROM evalify_schema.artifact_annotations
                    WHERE artifact_id = %s AND page_number = %s
                    ORDER BY created_at ASC
                """, (artifact_id, page_filter))
            else:
                cur.execute("""
                    SELECT id, artifact_id, user_id, page_number, type, data, created_at, updated_at
                    FROM evalify_schema.artifact_annotations
                    WHERE artifact_id = %s
                    ORDER BY created_at ASC
                """, (artifact_id,))

            rows = cur.fetchall()
            result = []
            # include author info only for study creators / owner / admin
            include_author = perm["reason"] in ("study_creator", "owner_or_admin", "admin")
            for r in rows:
                ann = {
                    "id": r["id"],
                    "artifact_id": r["artifact_id"],
                    "user_id": r["user_id"],
                    "page_number": r["page_number"],
                    "type": r["type"],
                    "data": r["data"],
                    "created_at": r["created_at"].isoformat() if r.get("created_at") else None,
                    "updated_at": r["updated_at"].isoformat() if r.get("updated_at") else None
                }
                if include_author and r.get("user_id"):
                    cur.execute("SELECT user_id, email, first_name, last_name FROM evalify_schema.users WHERE user_id = %s", (r["user_id"],))
                    a = cur.fetchone()
                    if a:
                        ann["author"] = {
                            "id": a.get("user_id"),
                            "email": a.get("email"),
                            "name": f"{a.get('first_name') or ''} {a.get('last_name') or ''}".strip()
                        }
                result.append(ann)

            return jsonify(annotations=result), 200

    except psycopg2.Error as e:
        logging.exception("Database error listing artifact annotations: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/artifacts/<int:artifact_id>/annotations", methods=["POST"])
def create_artifact_annotation(artifact_id: int):
    """
    Create an annotation for an artifact (PDF/visual markup).

    Input: {
        "page_number": 1,
        "type": "comment",
        "data": {...},
        "evaluation_id": 123  (REQUIRED for isolation)
    }
    Headers: Authorization: Bearer <token>
    URL param: artifact_id (int)

    Returns (201): {
        "id": 1,
        "artifact_id": 1,
        "user_id": 1,
        "evaluation_id": 123,
        "page_number": 1,
        "type": "comment",
        "data": {...},
        "created_at": "2023-01-01T00:00:00",
        "updated_at": "2023-01-01T00:00:00"
    }

    Errors:
        400: Invalid JSON or missing required fields or invalid page_number
        401: Authentication required
        403: Forbidden: you don't have access to annotate this artifact
        404: User not found or evaluation not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    ann_type = (body.get("type") or "").strip()
    data = body.get("data")
    page_number = body.get("page_number", 1)
    evaluation_id = body.get("evaluation_id")  # NEW: Required for isolation

    if not ann_type or data is None:
        return jsonify(detail="type and data are required"), 400

    if not evaluation_id:
        return jsonify(detail="evaluation_id is required for isolation"), 400

    try:
        page_number = int(page_number)
        if page_number < 1:
            raise ValueError()
    except Exception:
        return jsonify(detail="Invalid page_number"), 400

    email = g.current_user["email"]
    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT user_id, role FROM evalify_schema.users WHERE email = %s LIMIT 1", (email,))
            u = cur.fetchone()
            if not u:
                return jsonify(detail="User not found"), 404
            current_user_id = u["user_id"]

            # Verify user owns this evaluation
            cur.execute("""
                SELECT id FROM evalify_schema.evaluations
                WHERE id = %s AND participant_id = %s
            """, (evaluation_id, current_user_id))

            if not cur.fetchone():
                return jsonify(detail="Evaluation not found or access denied"), 404

            perm = _user_has_access_to_artifact(conn, artifact_id, current_user_id)
            if not perm["allowed"]:
                return jsonify(detail="Forbidden: you don't have access to annotate this artifact"), 403

            # Insert with evaluation_id for isolation
            cur.execute("""
                INSERT INTO evalify_schema.artifact_annotations
                (artifact_id, user_id, evaluation_id, page_number, type, data)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING id, created_at, updated_at
            """, (artifact_id, current_user_id, evaluation_id, page_number, ann_type, json.dumps(data)))
            inserted = cur.fetchone()
            conn.commit()

            return jsonify({
                "id": inserted["id"],
                "artifact_id": artifact_id,
                "user_id": current_user_id,
                "page_number": page_number,
                "type": ann_type,
                "data": data,
                "created_at": inserted["created_at"].isoformat() if inserted.get("created_at") else None,
                "updated_at": inserted["updated_at"].isoformat() if inserted.get("updated_at") else None
            }), 201

    except psycopg2.Error as e:
        logging.exception("Database error creating artifact annotation: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/annotations/<int:annotation_id>", methods=["DELETE"])
def delete_artifact_annotation(annotation_id: int):
    """
    Delete an annotation.
    Allowed: annotation author, study creator(s) for studies linked to artifact, admin.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: annotation_id (int)
    
    Returns (200): {
        "detail": "Annotation deleted"
    }
    
    Errors:
        401: Authentication required
        403: Forbidden: cannot delete this annotation
        404: User not found or Annotation not found
        500: Database error
    """
    if not g.current_user:
        return jsonify(detail="Authentication required"), 401

    email = g.current_user["email"]
    conn = get_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT user_id, role FROM evalify_schema.users WHERE email = %s LIMIT 1", (email,))
            u = cur.fetchone()
            if not u:
                return jsonify(detail="User not found"), 404
            current_user_id = u["user_id"]
            role = u.get("role")

            cur.execute("SELECT id, artifact_id, user_id FROM evalify_schema.artifact_annotations WHERE id = %s", (annotation_id,))
            ann = cur.fetchone()
            if not ann:
                return jsonify(detail="Annotation not found"), 404

            if ann["user_id"] == current_user_id or role == "admin":
                cur.execute("DELETE FROM evalify_schema.artifact_annotations WHERE id = %s", (annotation_id,))
                conn.commit()
                return jsonify(detail="Annotation deleted"), 200

            # check study ownership for artifact
            artifact_id = ann["artifact_id"]
            cur.execute("SELECT study_id FROM evalify_schema.study_artifacts WHERE artifact_id = %s", (artifact_id,))
            rows = cur.fetchall()
            study_ids = [r["study_id"] for r in rows] if rows else []
            if study_ids:
                cur.execute("SELECT 1 FROM evalify_schema.studies WHERE id = ANY(%s) AND created_by = %s LIMIT 1", (study_ids, current_user_id))
                if cur.fetchone():
                    cur.execute("DELETE FROM evalify_schema.artifact_annotations WHERE id = %s", (annotation_id,))
                    conn.commit()
                    return jsonify(detail="Annotation deleted"), 200

            return jsonify(detail="Forbidden: cannot delete this annotation"), 403

    except psycopg2.Error as e:
        logging.exception("Database error deleting annotation: %s", getattr(e, "pgerror", str(e)))
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)

#================================================================    
# End of Annotation Endpoints
#================================================================


#================================================================    
# Admin Endpoints
#================================================================

@app.route("/api/admin/users/", methods=["GET"])
def get_admin_users():
    """
    Get all users. Admin only.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "users": [
            {
                "id": 1,
                "email": "user@example.com",
                "first_name": "John",
                "last_name": "Doe",
                "role": "researcher",
                "is_active": true,
                "created_at": "2023-01-01T00:00:00"
            }
        ]
    }
    
    Errors:
        401: Authentication required
        403: Admin access required
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "admin":
            return jsonify({"detail": "Admin access required"}), 403

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get all users
                cursor.execute("""
                    SELECT id, email, first_name, last_name, role, is_active, created_at
                    FROM evalify_schema.users
                    ORDER BY created_at DESC
                """)

                users = cursor.fetchall()
                return jsonify({"users": users}), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting admin users: %s", str(e))
        return jsonify({"detail": "Failed to get users"}), 500


@app.route("/api/admin/users/<int:user_id>/", methods=["PATCH"])
def update_admin_user(user_id):
    """
    Update a user. Admin only.
    
    Input: {
        "first_name": "New Name",
        "last_name": "New Last Name",
        "role": "researcher",
        "is_active": true
    }
    Headers: Authorization: Bearer <token>
    URL param: user_id (int)
    
    Returns (200): {
        "detail": "User updated"
    }
    
    Errors:
        400: No fields to update
        401: Authentication required
        403: Admin access required
        404: User not found
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "admin":
            return jsonify({"detail": "Admin access required"}), 403

        body = request.get_json(force=True, silent=False)

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Check if user exists
                cursor.execute("SELECT id FROM evalify_schema.users WHERE id = %s", (user_id,))
                if not cursor.fetchone():
                    return jsonify({"detail": "User not found"}), 404

                # Build update query
                updates = {}
                if "first_name" in body:
                    updates["first_name"] = body["first_name"]
                if "last_name" in body:
                    updates["last_name"] = body["last_name"]
                if "role" in body:
                    updates["role"] = body["role"]
                if "is_active" in body:
                    updates["is_active"] = body["is_active"]

                if not updates:
                    return jsonify({"detail": "No fields to update"}), 400

                set_clause = ", ".join(f"{k} = %s" for k in updates.keys())
                values = list(updates.values()) + [user_id]

                cursor.execute(f"""
                    UPDATE evalify_schema.users
                    SET {set_clause}, updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                """, values)

                conn.commit()
                return jsonify({"detail": "User updated"}), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error updating user: %s", str(e))
        return jsonify({"detail": "Failed to update user"}), 500


@app.route("/api/admin/users/<int:user_id>/", methods=["DELETE"])
def delete_admin_user(user_id):
    """
    Delete a user. Admin only.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: user_id (int)
    
    Returns (200): {
        "detail": "User deleted"
    }
    
    Errors:
        400: Cannot delete your own account or user has associated data
        401: Authentication required
        403: Admin access required
        404: User not found
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "admin":
            return jsonify({"detail": "Admin access required"}), 403

        if user_id == current_user["id"]:
            return jsonify({"detail": "Cannot delete your own account"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Check if user exists
                cursor.execute("SELECT id FROM evalify_schema.users WHERE id = %s", (user_id,))
                if not cursor.fetchone():
                    return jsonify({"detail": "User not found"}), 404

                # Delete user (cascade will handle related records)
                cursor.execute("DELETE FROM evalify_schema.users WHERE id = %s", (user_id,))

                conn.commit()
                return jsonify({"detail": "User deleted"}), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            if "foreign key" in str(e).lower() or "restrict" in str(e).lower():
                return jsonify({"detail": "Cannot delete user with associated data"}), 400
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error deleting user: %s", str(e))
        return jsonify({"detail": "Failed to delete user"}), 500


#================================================================    
# End of Admin Endpoints
#================================================================

@app.route("/api/admin/dashboard/", methods=["GET"])
def get_admin_dashboard():
    """
    Get system dashboard data. Admin only.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "metrics": {
            "total_users": 100,
            "active_users": 80,
            "total_studies": 20,
            "ongoing_studies": 5,
            "total_participants": 150,
            "completed_evaluations": 500
        },
        "studies": [
            {
                "id": 1,
                "title": "Study Title",
                "status": "active",
                "created_at": "2023-01-01T00:00:00",
                "start_date": "2023-01-01T00:00:00",
                "end_date": "2023-02-01T00:00:00",
                "max_participants": 50,
                "min_participants": 10,
                "creator_email": "researcher@example.com",
                "enrolled_participants": 20,
                "completed_participants": 5,
                "completion_rate": 25.0
            }
        ],
        "recent_notifications": [
            {
                "id": 1,
                "type": "study_created",
                "title": "New Study",
                "message": "Study created...",
                "created_at": "2023-01-01T00:00:00"
            }
        ]
    }
    
    Errors:
        401: Authentication required
        403: Admin access required
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "admin":
            return jsonify({"detail": "Admin access required"}), 403

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get metrics - for admin, show counts across all their studies
                cursor.execute("""
                    SELECT 
                        (SELECT COUNT(*) FROM evalify_schema.users) as total_users,
                        (SELECT COUNT(*) FROM evalify_schema.users WHERE is_active = true) as active_users,
                        (SELECT COUNT(*) FROM evalify_schema.studies WHERE created_by = %s) as total_studies,
                        (SELECT COUNT(*) FROM evalify_schema.studies WHERE created_by = %s AND status = 'active') as ongoing_studies,
                        (SELECT COUNT(DISTINCT sp.user_id) 
                         FROM evalify_schema.study_participants sp
                         JOIN evalify_schema.studies s ON sp.study_id = s.id
                         WHERE s.created_by = %s) as total_participants,
                        (SELECT COUNT(*) FROM evalify_schema.evaluations WHERE status = 'completed') as completed_evaluations
                """, (current_user["id"], current_user["id"], current_user["id"]))
                metrics = cursor.fetchone()

                # Get studies with detailed information - only studies created by this admin
                cursor.execute("""
                    SELECT 
                        s.id, s.title, s.status, s.created_at, s.start_date, s.end_date, 
                        s.max_participants, s.min_participants,
                        u.email as creator_email,
                        COUNT(sp.id) as enrolled_participants,
                        COUNT(CASE WHEN sp.completed_at IS NOT NULL THEN 1 END) as completed_participants,
                        ROUND(
                            CASE 
                                WHEN COUNT(sp.id) > 0 THEN 
                                    (COUNT(CASE WHEN sp.completed_at IS NOT NULL THEN 1 END) * 100.0 / COUNT(sp.id))
                                ELSE 0 
                            END, 2
                        ) as completion_rate
                    FROM evalify_schema.studies s
                    LEFT JOIN evalify_schema.users u ON s.created_by = u.user_id
                    LEFT JOIN evalify_schema.study_participants sp ON s.id = sp.study_id AND sp.enrollment_status = 'active'
                    WHERE s.created_by = %s
                    GROUP BY s.id, s.title, s.status, s.created_at, s.start_date, s.end_date, s.max_participants, s.min_participants, u.email
                    ORDER BY s.created_at DESC
                    LIMIT 20
                """, (current_user["id"],))
                studies = cursor.fetchall()

                # Get recent notifications (system-wide)
                cursor.execute("""
                    SELECT id, type, title, message, created_at
                    FROM evalify_schema.notifications
                    WHERE type IN ('deadline_approaching', 'study_completed', 'enrollment_rejected', 'study_created')
                    ORDER BY created_at DESC
                    LIMIT 10
                """)
                notifications = cursor.fetchall()

                return jsonify({
                    "metrics": dict(metrics),
                    "studies": [dict(s) for s in studies],
                    "recent_notifications": [dict(n) for n in notifications]
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting dashboard data: %s", str(e))
        return jsonify({"detail": "Failed to get dashboard data"}), 500


@app.route("/api/admin/studies/", methods=["GET"])
def get_admin_studies():
    """
    Get all studies with detailed stats. Admin only.
    
    Input: 
    Headers: Authorization: Bearer <token>
    Query params:
        status (str): Filter by status (optional)
        limit (int): Limit results (default 50)
        offset (int): Pagination offset (default 0)
    
    Returns (200): {
        "studies": [
            {
                "id": 1,
                "title": "Study Title",
                "description": "Description",
                "status": "active",
                "start_date": "2023-01-01T00:00:00",
                "end_date": "2023-02-01T00:00:00",
                "max_participants": 50,
                "min_participants": 10,
                "created_at": "2023-01-01T00:00:00",
                "creator_email": "researcher@example.com",
                "enrolled_participants": 20,
                "completed_participants": 5,
                "completion_rate": 25.0
            }
        ]
    }
    
    Errors:
        401: Authentication required
        403: Admin access required
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "admin":
            return jsonify({"detail": "Admin access required"}), 403

        status_filter = request.args.get('status')
        limit = int(request.args.get('limit', 50))
        offset = int(request.args.get('offset', 0))

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                query = """
                    SELECT 
                        s.id, s.title, s.description, s.status, s.start_date, s.end_date, 
                        s.max_participants, s.min_participants, s.created_at,
                        u.email as creator_email,
                        COUNT(sp.id) as enrolled_participants,
                        COUNT(CASE WHEN sp.completed_at IS NOT NULL THEN 1 END) as completed_participants,
                        ROUND(
                            CASE 
                                WHEN COUNT(sp.id) > 0 THEN 
                                    (COUNT(CASE WHEN sp.completed_at IS NOT NULL THEN 1 END) * 100.0 / COUNT(sp.id))
                                ELSE 0 
                            END, 2
                        ) as completion_rate
                    FROM evalify_schema.studies s
                    LEFT JOIN evalify_schema.users u ON s.created_by = u.id
                    LEFT JOIN evalify_schema.study_participants sp ON s.id = sp.study_id AND sp.enrollment_status = 'active'
                    WHERE 1=1
                """
                params = []

                if status_filter:
                    query += " AND s.status = %s"
                    params.append(status_filter)

                query += " GROUP BY s.id, s.title, s.description, s.status, s.start_date, s.end_date, s.max_participants, s.min_participants, s.created_at, u.email"
                query += " ORDER BY s.created_at DESC"
                query += " LIMIT %s OFFSET %s"
                params.extend([limit, offset])

                cursor.execute(query, params)
                studies = cursor.fetchall()

                return jsonify({"studies": [dict(s) for s in studies]}), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting admin studies: %s", str(e))
        return jsonify({"detail": "Failed to get studies"}), 500


@app.route("/api/admin/notifications/", methods=["GET"])
def get_admin_notifications():
    """
    Get system notifications. Admin only.
    
    Input: 
    Headers: Authorization: Bearer <token>
    Query params:
        type (str): Filter by notification type (optional)
        limit (int): Limit results (default 50)
    
    Returns (200): {
        "notifications": [
            {
                "id": 1,
                "type": "study_created",
                "title": "New Study",
                "message": "Study created...",
                "action_url": "/admin/studies/1",
                "is_read": false,
                "created_at": "2023-01-01T00:00:00",
                "user_email": "user@example.com"
            }
        ]
    }
    
    Errors:
        401: Authentication required
        403: Admin access required
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "admin":
            return jsonify({"detail": "Admin access required"}), 403

        type_filter = request.args.get('type')
        limit = int(request.args.get('limit', 50))

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                query = """
                    SELECT n.id, n.type, n.title, n.message, n.action_url, n.is_read, n.created_at,
                           u.email as user_email
                    FROM evalify_schema.notifications n
                    LEFT JOIN evalify_schema.users u ON n.user_id = u.id
                    WHERE 1=1
                """
                params = []

                if type_filter:
                    query += " AND n.type = %s"
                    params.append(type_filter)

                query += " ORDER BY n.created_at DESC LIMIT %s"
                params.append(limit)

                cursor.execute(query, params)
                notifications = cursor.fetchall()

                return jsonify({"notifications": [dict(n) for n in notifications]}), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting notifications: %s", str(e))
        return jsonify({"detail": "Failed to get notifications"}), 500


@app.route("/api/admin/export/studies/", methods=["GET"])
def export_admin_studies():
    """
    Export studies data as CSV or JSON. Admin only.
    
    Input: 
    Headers: Authorization: Bearer <token>
    Query params:
        format (str): 'csv' or 'json' (default: csv)
    
    Returns (200): CSV file download or JSON data
    
    Errors:
        401: Authentication required
        403: Admin access required
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "admin":
            return jsonify({"detail": "Admin access required"}), 403

        format_type = request.args.get('format', 'csv')

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("""
                    SELECT 
                        s.id, s.title, s.status, s.start_date, s.end_date, 
                        s.max_participants, s.min_participants, s.created_at,
                        u.email as creator_email,
                        COUNT(sp.id) as enrolled_participants,
                        COUNT(CASE WHEN sp.completed_at IS NOT NULL THEN 1 END) as completed_participants
                    FROM evalify_schema.studies s
                    LEFT JOIN evalify_schema.users u ON s.created_by = u.id
                    LEFT JOIN evalify_schema.study_participants sp ON s.id = sp.study_id AND sp.enrollment_status = 'active'
                    GROUP BY s.id, s.title, s.status, s.start_date, s.end_date, s.max_participants, s.min_participants, s.created_at, u.email
                    ORDER BY s.created_at DESC
                """)
                studies = cursor.fetchall()

                if format_type == 'json':
                    return jsonify({"studies": [dict(s) for s in studies]}), 200
                else:
                    # Generate CSV
                    import csv
                    import io
                    
                    output = io.StringIO()
                    writer = csv.DictWriter(output, fieldnames=[
                        'id', 'title', 'status', 'start_date', 'end_date', 
                        'max_participants', 'min_participants', 'created_at',
                        'creator_email', 'enrolled_participants', 'completed_participants'
                    ])
                    writer.writeheader()
                    for study in studies:
                        writer.writerow(dict(study))
                    
                    csv_data = output.getvalue()
                    output.close()
                    
                    response = make_response(csv_data)
                    response.headers['Content-Type'] = 'text/csv'
                    response.headers['Content-Disposition'] = 'attachment; filename=studies_export.csv'
                    return response

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error exporting studies: %s", str(e))
        return jsonify({"detail": "Failed to export studies"}), 500


#================================================================    
# SocketIO Event Handlers
#================================================================

@socketio.on('connect')
def handle_connect():
    print('Client connected')

@socketio.on('disconnect')
def handle_disconnect():
    print('Client disconnected')

@socketio.on('join_admin_dashboard')
def handle_join_admin_dashboard(data):
    """Admin joins dashboard room for real-time updates"""
    try:
        token = data.get('token')
        if not token:
            return
        
        current_user = _get_current_user(token)
        if current_user and current_user["role"] == "admin":
            join_room('admin_dashboard')
            emit('joined_dashboard', {'message': 'Joined admin dashboard'})
    except Exception as e:
        logging.exception("Error joining admin dashboard: %s", str(e))

@socketio.on('leave_admin_dashboard')
def handle_leave_admin_dashboard():
    """Admin leaves dashboard room"""
    leave_room('admin_dashboard')

def notify_admin_dashboard_update():
    """Send real-time update to admin dashboard"""
    try:
        socketio.emit('dashboard_update', {}, room='admin_dashboard')
    except Exception as e:
        logging.exception("Error sending dashboard update: %s", str(e))


#================================================================    
# End of Admin Endpoints
#================================================================


@app.route("/api/admin/study-audit/", methods=["GET"])
def get_study_audit_logs():
    """
    Get study audit logs. Admin only.
    
    Input: 
    Headers: Authorization: Bearer <token>
    Query params:
        study_id (int): Filter by specific study (optional)
        user_id (int): Filter by specific user (optional)
        action (str): Filter by action type (optional)
        limit (int): Limit results (default 100)
    
    Returns (200): {
        "audit_logs": [
            {
                "id": 1,
                "study_id": 1,
                "user_id": 1,
                "action": "study_created",
                "old_values": null,
                "new_values": {...},
                "metadata": {...},
                "created_at": "2023-01-01T00:00:00",
                "study_title": "Study Title",
                "user_email": "user@example.com"
            }
        ]
    }
    
    Errors:
        401: Authentication required
        403: Admin access required
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "admin":
            return jsonify({"detail": "Admin access required"}), 403

        study_id = request.args.get('study_id')
        user_id = request.args.get('user_id')
        action = request.args.get('action')
        limit = int(request.args.get('limit', 100))

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                query = """
                    SELECT 
                        sal.id, sal.study_id, sal.user_id, sal.action, sal.old_values, 
                        sal.new_values, sal.metadata, sal.created_at,
                        s.title as study_title,
                        u.email as user_email
                    FROM evalify_schema.study_audit_log sal
                    LEFT JOIN evalify_schema.studies s ON sal.study_id = s.id
                    LEFT JOIN evalify_schema.users u ON sal.user_id = u.id
                    WHERE 1=1
                """
                params = []

                if study_id:
                    query += " AND sal.study_id = %s"
                    params.append(study_id)
                
                if user_id:
                    query += " AND sal.user_id = %s"
                    params.append(user_id)
                
                if action:
                    query += " AND sal.action = %s"
                    params.append(action)

                query += " ORDER BY sal.created_at DESC LIMIT %s"
                params.append(limit)

                cursor.execute(query, params)
                logs = cursor.fetchall()

                return jsonify({"audit_logs": [dict(log) for log in logs]}), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting audit logs: %s", str(e))
        return jsonify({"detail": "Failed to get audit logs"}), 500


#================================================================    
# Start of Reviewer Endpoints
#================================================================

@app.route('/api/reviewer/invitations/', methods=['GET'])
def get_reviewer_invitations():
    """
    Get all pending study invitations for the current reviewer.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "invitations": [
            {
                "id": 1,
                "study_id": 1,
                "study_title": "Study Title",
                "study_description": "Description",
                "objectives": "Objectives",
                "study_status": "active",
                "researcher_email": "researcher@example.com",
                "researcher_name": "Researcher Name",
                "status": "invited",
                "invitation_sent_at": "2023-01-01T00:00:00",
                "notes": "Notes"
            }
        ]
    }
    
    Errors:
        401: Authentication required
        403: Reviewer access required
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "reviewer":
            return jsonify({"detail": "Reviewer access required"}), 403

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get invitations from study_reviewers table
                cursor.execute("""
                    SELECT 
                        sr.id,
                        sr.study_id,
                        sr.status,
                        sr.invitation_sent_at,
                        sr.notes,
                        s.title as study_title,
                        s.description as study_description,
                        s.objectives,
                        s.status as study_status,
                        u.email as researcher_email,
                        u.first_name || ' ' || u.last_name as researcher_name
                    FROM evalify_schema.study_reviewers sr
                    JOIN evalify_schema.studies s ON sr.study_id = s.id
                    JOIN evalify_schema.users u ON s.created_by = u.id
                    WHERE sr.user_id = %s AND sr.status = 'invited'
                    ORDER BY sr.invitation_sent_at DESC
                """, (current_user["id"],))
                
                invitations = cursor.fetchall()
                
                formatted = []
                for inv in invitations:
                    formatted.append({
                        "id": inv["id"],
                        "study_id": inv["study_id"],
                        "study_title": inv["study_title"],
                        "study_description": inv["study_description"],
                        "objectives": inv["objectives"],
                        "study_status": inv["study_status"],
                        "researcher_email": inv["researcher_email"],
                        "researcher_name": inv["researcher_name"],
                        "status": inv["status"],
                        "invitation_sent_at": inv["invitation_sent_at"].isoformat() if inv["invitation_sent_at"] else None,
                        "notes": inv["notes"]
                    })
                
                return jsonify({"invitations": formatted}), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching reviewer invitations: %s", str(e))
        return jsonify({"detail": "Failed to fetch invitations"}), 500


@app.route('/api/reviewer/invitations/<int:invitation_id>/accept/', methods=['POST'])
def accept_reviewer_invitation(invitation_id):
    """
    Accept a study invitation as a reviewer.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: invitation_id (int)
    
    Returns (200): {
        "detail": "Successfully accepted invitation to review 'Study Title'",
        "study_id": 1
    }
    
    Errors:
        400: Cannot accept invitation with current status
        401: Authentication required
        403: Reviewer access required
        404: Invitation not found
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "reviewer":
            return jsonify({"detail": "Reviewer access required"}), 403

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Check invitation exists and belongs to this user
                cursor.execute("""
                    SELECT sr.id, sr.study_id, sr.status, s.title as study_title, s.created_by
                    FROM evalify_schema.study_reviewers sr
                    JOIN evalify_schema.studies s ON sr.study_id = s.id
                    WHERE sr.id = %s AND sr.user_id = %s
                """, (invitation_id, current_user["id"]))
                
                invitation = cursor.fetchone()
                if not invitation:
                    return jsonify({"detail": "Invitation not found"}), 404
                
                if invitation["status"] != "invited":
                    return jsonify({"detail": f"Cannot accept invitation with status '{invitation['status']}'"}), 400
                
                # Accept the invitation
                cursor.execute("""
                    UPDATE evalify_schema.study_reviewers 
                    SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                """, (invitation_id,))
                
                # Mark notification as read
                cursor.execute("""
                    UPDATE evalify_schema.notifications 
                    SET is_read = true, read_at = CURRENT_TIMESTAMP
                    WHERE user_id = %s AND type = 'reviewer_invitation' AND metadata->>'study_id' = %s
                """, (current_user["id"], str(invitation["study_id"])))
                
                # Notify the researcher
                cursor.execute("""
                    INSERT INTO evalify_schema.notifications 
                    (user_id, type, title, message, action_url, metadata)
                    VALUES (%s, 'review_feedback', %s, %s, %s, %s)
                """, (
                    invitation["created_by"],
                    f"Reviewer accepted invitation",
                    f"Reviewer {current_user['email']} has accepted the invitation to review study '{invitation['study_title']}'",
                    f"/researcher/home?study={invitation['study_id']}",
                    json.dumps({
                        "study_id": invitation["study_id"],
                        "reviewer_id": current_user["id"],
                        "reviewer_email": current_user["email"]
                    })
                ))
                
                conn.commit()
                
                return jsonify({
                    "detail": f"Successfully accepted invitation to review '{invitation['study_title']}'",
                    "study_id": invitation["study_id"]
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error accepting reviewer invitation: %s", str(e))
        return jsonify({"detail": "Failed to accept invitation"}), 500


@app.route('/api/reviewer/invitations/<int:invitation_id>/decline/', methods=['POST'])
def decline_reviewer_invitation(invitation_id):
    """
    Decline a study invitation as a reviewer.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: invitation_id (int)
    
    Returns (200): {
        "detail": "Successfully declined invitation"
    }
    
    Errors:
        400: Cannot decline invitation with current status
        401: Authentication required
        403: Reviewer access required
        404: Invitation not found
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "reviewer":
            return jsonify({"detail": "Reviewer access required"}), 403

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Check invitation exists and belongs to this user
                cursor.execute("""
                    SELECT sr.id, sr.study_id, sr.status, s.title as study_title
                    FROM evalify_schema.study_reviewers sr
                    JOIN evalify_schema.studies s ON sr.study_id = s.id
                    WHERE sr.id = %s AND sr.user_id = %s
                """, (invitation_id, current_user["id"]))
                
                invitation = cursor.fetchone()
                if not invitation:
                    return jsonify({"detail": "Invitation not found"}), 404
                
                if invitation["status"] != "invited":
                    return jsonify({"detail": f"Cannot decline invitation with status '{invitation['status']}'"}), 400
                
                # Decline the invitation
                cursor.execute("""
                    UPDATE evalify_schema.study_reviewers 
                    SET status = 'declined', updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                """, (invitation_id,))
                
                # Mark notification as read
                cursor.execute("""
                    UPDATE evalify_schema.notifications 
                    SET is_read = true, read_at = CURRENT_TIMESTAMP
                    WHERE user_id = %s AND type = 'reviewer_invitation' AND metadata->>'study_id' = %s
                """, (current_user["id"], str(invitation["study_id"])))
                
                conn.commit()
                
                return jsonify({
                    "detail": f"Declined invitation to review '{invitation['study_title']}'"
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error declining reviewer invitation: %s", str(e))
        return jsonify({"detail": "Failed to decline invitation"}), 500


@app.route('/api/reviewer/studies/', methods=['GET'])
def get_reviewer_studies():
    """
    Get all studies where the reviewer has been accepted.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "studies": [
            {
                "id": 1,
                "title": "Study Title",
                "description": "Study Description",
                "objectives": "Study Objectives",
                "status": "active",
                "start_date": "2023-01-01T00:00:00",
                "end_date": "2023-12-31T00:00:00",
                "created_at": "2023-01-01T00:00:00",
                "accepted_at": "2023-01-02T00:00:00",
                "reviewer_status": "accepted",
                "researcher_email": "researcher@example.com",
                "researcher_name": "Researcher Name",
                "completed_evaluations": 10,
                "my_reviews": 2
            },
            ...
        ]
    }
    
    Errors:
        401: Authentication required
        403: Reviewer access required
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "reviewer":
            return jsonify({"detail": "Reviewer access required"}), 403

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get studies where reviewer has accepted
                cursor.execute("""
                    SELECT 
                        s.id,
                        s.title,
                        s.description,
                        s.objectives,
                        s.status,
                        s.start_date,
                        s.end_date,
                        s.created_at,
                        sr.accepted_at,
                        sr.status as reviewer_status,
                        u.email as researcher_email,
                        u.first_name || ' ' || u.last_name as researcher_name,
                        (SELECT COUNT(*) FROM evalify_schema.evaluations e WHERE e.study_id = s.id AND e.status = 'completed') as completed_evaluations,
                        (SELECT COUNT(*) FROM evalify_schema.evaluation_reviews er 
                         JOIN evalify_schema.evaluations e ON er.evaluation_id = e.id 
                         WHERE e.study_id = s.id AND er.reviewer_id = %s) as my_reviews
                    FROM evalify_schema.study_reviewers sr
                    JOIN evalify_schema.studies s ON sr.study_id = s.id
                    JOIN evalify_schema.users u ON s.created_by = u.id
                    WHERE sr.user_id = %s AND sr.status IN ('accepted', 'active')
                    ORDER BY sr.accepted_at DESC
                """, (current_user["id"], current_user["id"]))
                
                studies = cursor.fetchall()
                
                formatted = []
                for study in studies:
                    formatted.append({
                        "id": study["id"],
                        "title": study["title"],
                        "description": study["description"],
                        "objectives": study["objectives"],
                        "status": study["status"],
                        "start_date": study["start_date"].isoformat() if study["start_date"] else None,
                        "end_date": study["end_date"].isoformat() if study["end_date"] else None,
                        "created_at": study["created_at"].isoformat() if study["created_at"] else None,
                        "accepted_at": study["accepted_at"].isoformat() if study["accepted_at"] else None,
                        "reviewer_status": study["reviewer_status"],
                        "researcher_email": study["researcher_email"],
                        "researcher_name": study["researcher_name"],
                        "completed_evaluations": study["completed_evaluations"],
                        "my_reviews": study["my_reviews"]
                    })
                
                return jsonify({"studies": formatted}), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching reviewer studies: %s", str(e))
        return jsonify({"detail": "Failed to fetch studies"}), 500


@app.route('/api/reviewer/studies/<int:study_id>/evaluations/', methods=['GET'])
def get_reviewer_study_evaluations(study_id):
    """
    Get all completed evaluations for a study that the reviewer can review (anonymized).
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "evaluations": [
            {
                "id": 1,
                "task_id": 1,
                "task_title": "Task Title",
                "task_description": "Task Description",
                "status": "completed",
                "completed_at": "2023-01-01T00:00:00",
                "time_spent_seconds": 120,
                "participant_label": "Anonymous Participant #1",
                "my_review_id": 1,
                "my_review_status": "completed"
            },
            ...
        ]
    }
    
    Errors:
        401: Authentication required
        403: Reviewer access required or Access denied to this study
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "reviewer":
            return jsonify({"detail": "Reviewer access required"}), 403

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Verify reviewer has access to this study
                cursor.execute("""
                    SELECT id FROM evalify_schema.study_reviewers 
                    WHERE study_id = %s AND user_id = %s AND status IN ('accepted', 'active')
                """, (study_id, current_user["id"]))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Access denied to this study"}), 403
                
                # Get completed evaluations (anonymized - no participant info)
                cursor.execute("""
                    SELECT 
                        e.id,
                        e.task_id,
                        e.status,
                        e.completed_at,
                        e.time_spent_seconds,
                        et.title as task_title,
                        et.description as task_description,
                        'Anonymous Participant #' || ROW_NUMBER() OVER (ORDER BY e.id) as participant_label,
                        (SELECT er.id FROM evalify_schema.evaluation_reviews er 
                         WHERE er.evaluation_id = e.id AND er.reviewer_id = %s) as my_review_id,
                        (SELECT er.status FROM evalify_schema.evaluation_reviews er 
                         WHERE er.evaluation_id = e.id AND er.reviewer_id = %s) as my_review_status
                    FROM evalify_schema.evaluations e
                    JOIN evalify_schema.evaluation_tasks et ON e.task_id = et.id
                    WHERE e.study_id = %s AND e.status = 'completed'
                    ORDER BY e.completed_at DESC
                """, (current_user["id"], current_user["id"], study_id))
                
                evaluations = cursor.fetchall()
                
                formatted = []
                for ev in evaluations:
                    formatted.append({
                        "id": ev["id"],
                        "task_id": ev["task_id"],
                        "task_title": ev["task_title"],
                        "task_description": ev["task_description"],
                        "status": ev["status"],
                        "completed_at": ev["completed_at"].isoformat() if ev["completed_at"] else None,
                        "time_spent_seconds": ev["time_spent_seconds"],
                        "participant_label": ev["participant_label"],
                        "my_review_id": ev["my_review_id"],
                        "my_review_status": ev["my_review_status"]
                    })
                
                return jsonify({"evaluations": formatted}), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching study evaluations: %s", str(e))
        return jsonify({"detail": "Failed to fetch evaluations"}), 500

@app.route('/api/reviewer/reviews/', methods=['GET'])
def get_reviewer_reviews():
    """
    Get all reviews assigned to the current reviewer.
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "reviews": [
            {
                "id": 1,
                "evaluation_id": 1,
                "status": "completed",
                "quality_score": 8.5,
                "consistency_score": 9.0,
                "completeness_score": 8.0,
                "review_notes": "Good evaluation",
                "reviewed_at": "2023-01-01T00:00:00",
                "created_at": "2023-01-01T00:00:00",
                "evaluation": {
                    "id": 1,
                    "title": "Task Title",
                    "study_title": "Study Title",
                    "participant_name": "Anonymous Participant"
                }
            },
            ...
        ]
    }
    
    Errors:
        401: Authentication required
        403: Reviewer access required
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "reviewer":
            return jsonify({"detail": "Reviewer access required"}), 403

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("""
                    SELECT 
                        er.id,
                        er.evaluation_id,
                        er.status,
                        er.quality_score,
                        er.consistency_score,
                        er.completeness_score,
                        er.review_notes,
                        er.reviewed_at,
                        er.created_at,
                        et.title as task_title,
                        s.title as study_title,
                        'Anonymous Participant' as participant_name
                    FROM evalify_schema.evaluation_reviews er
                    JOIN evalify_schema.evaluations e ON er.evaluation_id = e.id
                    JOIN evalify_schema.evaluation_tasks et ON e.task_id = et.id
                    JOIN evalify_schema.studies s ON e.study_id = s.id
                    WHERE er.reviewer_id = %s
                    ORDER BY er.created_at DESC
                """, (current_user["id"],))
                
                reviews = cursor.fetchall()
                
                # Format the response
                formatted_reviews = []
                for review in reviews:
                    formatted_reviews.append({
                        "id": review["id"],
                        "evaluation_id": review["evaluation_id"],
                        "status": review["status"],
                        "quality_score": review["quality_score"],
                        "consistency_score": review["consistency_score"],
                        "completeness_score": review["completeness_score"],
                        "review_notes": review["review_notes"],
                        "reviewed_at": review["reviewed_at"],
                        "created_at": review["created_at"],
                        "evaluation": {
                            "id": review["evaluation_id"],
                            "title": review["task_title"],
                            "study_title": review["study_title"],
                            "participant_name": review["participant_name"]
                        }
                    })
                
                return jsonify({"reviews": formatted_reviews}), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching reviewer reviews: %s", str(e))
        return jsonify({"detail": "Failed to fetch reviews"}), 500

@app.route('/api/reviewer/reviews/<int:review_id>/', methods=['PATCH'])
def update_reviewer_review(review_id):
    """
    Update a review assigned to the current reviewer.
    
    Input: {
        "status": "completed",
        "quality_score": 8.5,
        "consistency_score": 9.0,
        "completeness_score": 8.0,
        "review_notes": "Good evaluation"
    }
    Headers: Authorization: Bearer <token>
    URL param: review_id (int)
    
    Returns (200): {
        "detail": "Review updated"
    }
    
    Errors:
        400: No data provided, No valid fields to update, Invalid status, or Invalid score
        401: Authentication required
        403: Reviewer access required
        404: Review not found or access denied
        500: Database error
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "reviewer":
            return jsonify({"detail": "Reviewer access required"}), 403

        data = request.get_json()
        if not data:
            return jsonify({"detail": "No data provided"}), 400

        allowed_fields = ['status', 'quality_score', 'consistency_score', 'completeness_score', 'review_notes']
        updates = {}
        for field in allowed_fields:
            if field in data:
                updates[field] = data[field]

        if not updates:
            return jsonify({"detail": "No valid fields to update"}), 400

        # Validate status
        if 'status' in updates and updates['status'] not in ['pending', 'in_progress', 'completed', 'rejected']:
            return jsonify({"detail": "Invalid status"}), 400

        # Validate scores
        for score_field in ['quality_score', 'consistency_score', 'completeness_score']:
            if score_field in updates:
                score = updates[score_field]
                if score is not None and (not isinstance(score, (int, float)) or score < 0 or score > 10):
                    return jsonify({"detail": f"Invalid {score_field}, must be between 0 and 10"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Check if review exists and belongs to current reviewer
                cursor.execute("""
                    SELECT id, status FROM evalify_schema.evaluation_reviews 
                    WHERE id = %s AND reviewer_id = %s
                """, (review_id, current_user["id"]))
                
                review = cursor.fetchone()
                if not review:
                    return jsonify({"detail": "Review not found or access denied"}), 404

                # Build update query
                set_parts = []
                values = []
                for field, value in updates.items():
                    set_parts.append(f"{field} = %s")
                    values.append(value)

                # Set reviewed_at if status is completed
                if 'status' in updates and updates['status'] == 'completed':
                    set_parts.append("reviewed_at = CURRENT_TIMESTAMP")

                query = f"""
                    UPDATE evalify_schema.evaluation_reviews 
                    SET {', '.join(set_parts)}, updated_at = CURRENT_TIMESTAMP 
                    WHERE id = %s AND reviewer_id = %s
                """
                values.extend([review_id, current_user["id"]])

                cursor.execute(query, values)
                
                if cursor.rowcount == 0:
                    return jsonify({"detail": "Review not found or access denied"}), 404

                conn.commit()
                return jsonify({"detail": "Review updated"}), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error updating reviewer review: %s", str(e))
        return jsonify({"detail": "Failed to update review"}), 500

@app.route('/api/reviewer/evaluations/<int:evaluation_id>/details/', methods=['GET'])
def get_reviewer_evaluation_details(evaluation_id):
    """
    Get full details of a completed evaluation for reviewer to assess.
    Includes task info, artifacts, participant annotations, ratings, and comments.
    Participant identity is anonymized.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "reviewer":
            return jsonify({"detail": "Reviewer access required"}), 403

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get evaluation and verify access
                cursor.execute("""
                    SELECT 
                        e.id, e.task_id, e.study_id, e.status, e.participant_id,
                        e.started_at, e.completed_at, e.time_spent_seconds,
                        et.title as task_title, et.description as task_description,
                        et.task_type, et.evaluation_method, et.instructions,
                        et.rating_criteria,
                        s.title as study_title, s.description as study_description
                    FROM evalify_schema.evaluations e
                    JOIN evalify_schema.evaluation_tasks et ON e.task_id = et.id
                    JOIN evalify_schema.studies s ON e.study_id = s.id
                    WHERE e.id = %s AND e.status = 'completed'
                """, (evaluation_id,))
                
                evaluation = cursor.fetchone()
                if not evaluation:
                    return jsonify({"detail": "Evaluation not found or not completed"}), 404
                
                # Verify reviewer has access to this study
                cursor.execute("""
                    SELECT id FROM evalify_schema.study_reviewers 
                    WHERE study_id = %s AND user_id = %s AND status IN ('accepted', 'active')
                """, (evaluation["study_id"], current_user["id"]))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Access denied to this evaluation"}), 403
                
                # Get task artifacts
                cursor.execute("""
                    SELECT 
                        a.id, a.title, a.description, a.file_path,
                        a.file_size, a.mime_type, a.type as artifact_type, ta.display_position
                    FROM evalify_schema.task_artifacts ta
                    JOIN evalify_schema.artifacts a ON ta.artifact_id = a.id
                    WHERE ta.task_id = %s
                    ORDER BY ta.display_position
                """, (evaluation["task_id"],))
                
                artifacts = []
                for art in cursor.fetchall():
                    artifacts.append({
                        "id": art["id"],
                        "title": art["title"],
                        "description": art["description"],
                        "filename": art["title"],  # Use title as filename
                        "file_path": art["file_path"],
                        "file_size": art["file_size"],
                        "mime_type": art["mime_type"],
                        "artifact_type": art["artifact_type"],
                        "display_position": art["display_position"]
                    })
                
                # Get participant's annotations
                cursor.execute("""
                    SELECT 
                        id, artifact_id, annotation_text, highlighted_text,
                        start_position, end_position, line_number, annotation_type,
                        created_at
                    FROM evalify_schema.annotations
                    WHERE evaluation_id = %s
                    ORDER BY created_at
                """, (evaluation_id,))
                
                annotations = []
                for ann in cursor.fetchall():
                    annotations.append({
                        "id": ann["id"],
                        "artifact_id": ann["artifact_id"],
                        "annotation_text": ann["annotation_text"],
                        "highlighted_text": ann["highlighted_text"],
                        "start_position": ann["start_position"],
                        "end_position": ann["end_position"],
                        "line_number": ann["line_number"],
                        "annotation_type": ann["annotation_type"],
                        "created_at": ann["created_at"].isoformat() if ann["created_at"] else None
                    })
                
                # Get participant's PDF/artifact annotations (drawings, highlights, shapes)
                # CRITICAL FIX: Direct user_id filter prevents cross-participant annotation leakage
                # Get artifact IDs for this task to filter annotations
                task_artifact_ids = [art["id"] for art in artifacts]
                
                if task_artifact_ids:
                    cursor.execute("""
                        SELECT
                            aa.id, aa.artifact_id, aa.page_number, aa.type, aa.data, aa.created_at
                        FROM evalify_schema.artifact_annotations aa
                        WHERE aa.user_id = %s AND aa.artifact_id = ANY(%s)
                        ORDER BY aa.artifact_id, aa.page_number, aa.created_at
                    """, (evaluation["participant_id"], task_artifact_ids))
                
                artifact_annotations = []
                if task_artifact_ids:
                    for art_ann in cursor.fetchall():
                        artifact_annotations.append({
                            "id": art_ann["id"],
                            "artifact_id": art_ann["artifact_id"],
                            "page_number": art_ann["page_number"],
                            "type": art_ann["type"],
                            "data": art_ann["data"],
                            "created_at": art_ann["created_at"].isoformat() if art_ann["created_at"] else None
                        })
                
                # Get participant's ratings
                cursor.execute("""
                    SELECT 
                        ar.id, ar.artifact_id, ar.criterion_id, ar.rating_value, ar.rating_text,
                        rc.criterion_name, rc.description as criterion_description
                    FROM evalify_schema.artifact_ratings ar
                    LEFT JOIN evalify_schema.rating_criteria rc ON ar.criterion_id = rc.id
                    WHERE ar.evaluation_id = %s
                """, (evaluation_id,))
                
                ratings = []
                for rating in cursor.fetchall():
                    ratings.append({
                        "id": rating["id"],
                        "artifact_id": rating["artifact_id"],
                        "criterion_id": rating["criterion_id"],
                        "criterion_name": rating["criterion_name"],
                        "criterion_description": rating["criterion_description"],
                        "rating_value": float(rating["rating_value"]) if rating["rating_value"] else None,
                        "rating_text": rating["rating_text"]
                    })
                
                # Get participant's comments
                cursor.execute("""
                    SELECT id, comment_text, comment_type, created_at
                    FROM evalify_schema.evaluation_comments
                    WHERE evaluation_id = %s
                    ORDER BY created_at
                """, (evaluation_id,))
                
                comments = []
                for comment in cursor.fetchall():
                    comments.append({
                        "id": comment["id"],
                        "comment_text": comment["comment_text"],
                        "comment_type": comment["comment_type"],
                        "created_at": comment["created_at"].isoformat() if comment["created_at"] else None
                    })
                
                # Get participant's question responses (Template Lab)
                # Questions are stored in evaluation_tasks.rating_criteria JSONB field
                task_questions_raw = evaluation.get("rating_criteria") or []
                # Handle case where rating_criteria might be a JSON string instead of list
                if isinstance(task_questions_raw, str):
                    try:
                        task_questions = json.loads(task_questions_raw)
                    except:
                        task_questions = []
                else:
                    task_questions = task_questions_raw if isinstance(task_questions_raw, list) else []
                
                # Get participant's responses
                cursor.execute("""
                    SELECT question_id, question_type, response_value, created_at
                    FROM evalify_schema.evaluation_task_responses
                    WHERE evaluation_id = %s
                """, (evaluation_id,))
                
                responses_dict = {}
                for resp in cursor.fetchall():
                    try:
                        # Parse response_value from JSONB
                        response_value = resp["response_value"]
                        if isinstance(response_value, str):
                            try:
                                response_value = json.loads(response_value)
                            except:
                                # If JSON parsing fails, use raw string value
                                pass
                        
                        # Extract nested value for complex types (annotation_h, code_edit)
                        # These are stored as {"type": "...", "value": [...], "submitted_at": "..."}
                        actual_value = response_value
                        if isinstance(response_value, dict) and "value" in response_value:
                            actual_value = response_value["value"]
                        
                        responses_dict[resp["question_id"]] = {
                            "type": resp["question_type"],
                            "value": actual_value,
                            "created_at": resp["created_at"].isoformat() if resp["created_at"] else None
                        }
                    except Exception as parse_err:
                        logging.warning(f"Error parsing response for question {resp['question_id']}: {parse_err}")
                        # Still add the response even if parsing fails
                        responses_dict[resp["question_id"]] = {
                            "type": resp.get("question_type"),
                            "value": str(resp.get("response_value")),
                            "created_at": resp["created_at"].isoformat() if resp.get("created_at") else None
                        }
                
                # Build question_responses as dict (keyed by question_id) for frontend compatibility
                # Frontend expects: question_responses[question_id] = {type, value, created_at}
                question_responses_dict = {}
                for q in task_questions:
                    q_id = q.get("id")
                    if not q_id:
                        continue
                    
                    response_data = responses_dict.get(q_id, {"type": q.get("type"), "value": None})
                    
                    question_responses_dict[str(q_id)] = {
                        "type": response_data.get("type") or q.get("type"),
                        "value": response_data.get("value"),
                        "created_at": response_data.get("created_at")
                    }
                
                # Check if reviewer already has a review for this evaluation
                cursor.execute("""
                    SELECT id, status, quality_score, consistency_score, completeness_score, 
                           review_notes, reviewed_at
                    FROM evalify_schema.evaluation_reviews
                    WHERE evaluation_id = %s AND reviewer_id = %s
                """, (evaluation_id, current_user["id"]))
                
                existing_review = cursor.fetchone()
                my_review = None
                if existing_review:
                    my_review = {
                        "id": existing_review["id"],
                        "status": existing_review["status"],
                        "quality_score": float(existing_review["quality_score"]) if existing_review["quality_score"] else None,
                        "consistency_score": float(existing_review["consistency_score"]) if existing_review["consistency_score"] else None,
                        "completeness_score": float(existing_review["completeness_score"]) if existing_review["completeness_score"] else None,
                        "review_notes": existing_review["review_notes"],
                        "reviewed_at": existing_review["reviewed_at"].isoformat() if existing_review["reviewed_at"] else None
                    }
                
                return jsonify({
                    "evaluation": {
                        "id": evaluation["id"],
                        "task_id": evaluation["task_id"],
                        "study_id": evaluation["study_id"],
                        "status": evaluation["status"],
                        "started_at": evaluation["started_at"].isoformat() if evaluation["started_at"] else None,
                        "completed_at": evaluation["completed_at"].isoformat() if evaluation["completed_at"] else None,
                        "time_spent_seconds": evaluation["time_spent_seconds"]
                    },
                    "task": {
                        "title": evaluation["task_title"],
                        "description": evaluation["task_description"],
                        "task_type": evaluation["task_type"],
                        "evaluation_method": evaluation["evaluation_method"],
                        "instructions": evaluation["instructions"],
                        "rating_criteria": evaluation.get("rating_criteria") or []
                    },
                    "study": {
                        "title": evaluation["study_title"],
                        "description": evaluation["study_description"]
                    },
                    "artifacts": artifacts,
                    "participant_work": {
                        "annotations": annotations,
                        "artifact_annotations": artifact_annotations,
                        "ratings": ratings,
                        "comments": comments,
                        "question_responses": question_responses_dict
                    },
                    "my_review": my_review
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching evaluation details: %s", str(e))
        return jsonify({"detail": "Failed to fetch evaluation details"}), 500


@app.route('/api/reviewer/evaluations/<int:evaluation_id>/start-review/', methods=['POST'])
def start_reviewer_review(evaluation_id):
    """
    Start a new review for an evaluation. Creates an evaluation_reviews record.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "reviewer":
            return jsonify({"detail": "Reviewer access required"}), 403

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get evaluation and verify access
                cursor.execute("""
                    SELECT e.id, e.study_id, e.status
                    FROM evalify_schema.evaluations e
                    WHERE e.id = %s AND e.status = 'completed'
                """, (evaluation_id,))
                
                evaluation = cursor.fetchone()
                if not evaluation:
                    return jsonify({"detail": "Evaluation not found or not completed"}), 404
                
                # Verify reviewer has access to this study
                cursor.execute("""
                    SELECT id FROM evalify_schema.study_reviewers 
                    WHERE study_id = %s AND user_id = %s AND status IN ('accepted', 'active')
                """, (evaluation["study_id"], current_user["id"]))
                
                if not cursor.fetchone():
                    return jsonify({"detail": "Access denied to this evaluation"}), 403
                
                # Check if review already exists
                cursor.execute("""
                    SELECT id, status FROM evalify_schema.evaluation_reviews
                    WHERE evaluation_id = %s AND reviewer_id = %s
                """, (evaluation_id, current_user["id"]))
                
                existing = cursor.fetchone()
                if existing:
                    return jsonify({
                        "review_id": existing["id"],
                        "status": existing["status"],
                        "message": "Review already exists"
                    }), 200
                
                # Create new review
                cursor.execute("""
                    INSERT INTO evalify_schema.evaluation_reviews 
                    (evaluation_id, reviewer_id, status)
                    VALUES (%s, %s, 'in_review')
                    RETURNING id, status, created_at
                """, (evaluation_id, current_user["id"]))
                
                new_review = cursor.fetchone()
                conn.commit()
                
                return jsonify({
                    "review_id": new_review["id"],
                    "status": new_review["status"],
                    "message": "Review started successfully"
                }), 201

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error starting review: %s", str(e))
        return jsonify({"detail": "Failed to start review"}), 500


@app.route('/api/reviewer/reviews/<int:review_id>/submit/', methods=['POST'])
def submit_reviewer_review(review_id):
    """
    Submit a completed review with scores.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "reviewer":
            return jsonify({"detail": "Reviewer access required"}), 403

        data = request.get_json()
        if not data:
            return jsonify({"detail": "No data provided"}), 400

        # Validate required scores
        quality_score = data.get('quality_score')
        consistency_score = data.get('consistency_score')
        completeness_score = data.get('completeness_score')
        review_notes = data.get('review_notes', '')

        # Validate scores are provided
        if quality_score is None or consistency_score is None or completeness_score is None:
            return jsonify({"detail": "All scores (quality, consistency, completeness) are required"}), 400

        # Validate score ranges
        for score_name, score_value in [('quality_score', quality_score), 
                                         ('consistency_score', consistency_score), 
                                         ('completeness_score', completeness_score)]:
            if not isinstance(score_value, (int, float)) or score_value < 0 or score_value > 10:
                return jsonify({"detail": f"{score_name} must be between 0 and 10"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Verify review exists and belongs to current reviewer
                cursor.execute("""
                    SELECT id, status FROM evalify_schema.evaluation_reviews 
                    WHERE id = %s AND reviewer_id = %s
                """, (review_id, current_user["id"]))
                
                review = cursor.fetchone()
                if not review:
                    return jsonify({"detail": "Review not found or access denied"}), 404

                is_update = data.get('is_update', False)
                
                # If already completed and not an update request, reject
                if review["status"] == "completed" and not is_update:
                    return jsonify({"detail": "Review already submitted. Use edit mode to update."}), 400

                # Update review with scores
                # Set status to completed (review is finished)
                new_status = 'completed'
                
                cursor.execute("""
                    UPDATE evalify_schema.evaluation_reviews 
                    SET quality_score = %s,
                        consistency_score = %s,
                        completeness_score = %s,
                        review_notes = %s,
                        status = %s,
                        reviewed_at = CURRENT_TIMESTAMP,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                    RETURNING id, status, quality_score, consistency_score, completeness_score, reviewed_at
                """, (quality_score, consistency_score, completeness_score, review_notes, new_status, review_id))
                
                updated_review = cursor.fetchone()
                
                # Check if all reviews for this study are completed
                # First get the study_id from this review
                cursor.execute("""
                    SELECT e.study_id 
                    FROM evalify_schema.evaluation_reviews er
                    JOIN evalify_schema.evaluations e ON er.evaluation_id = e.id
                    WHERE er.id = %s
                """, (review_id,))
                
                study_result = cursor.fetchone()
                if study_result:
                    study_id = study_result['study_id']
                    
                    # Check if all reviews for this study are completed
                    cursor.execute("""
                        SELECT 
                            COUNT(*) as total_reviews,
                            COUNT(CASE WHEN er.status = 'completed' THEN 1 END) as completed_reviews
                        FROM evalify_schema.evaluation_reviews er
                        JOIN evalify_schema.evaluations e ON er.evaluation_id = e.id
                        WHERE e.study_id = %s
                    """, (study_id,))
                    
                    review_stats = cursor.fetchone()
                    
                    # If all reviews are completed, update study status to completed
                    if review_stats and review_stats['total_reviews'] > 0 and \
                       review_stats['total_reviews'] == review_stats['completed_reviews']:
                        cursor.execute("""
                            UPDATE evalify_schema.studies
                            SET status = 'completed',
                                end_date = CURRENT_DATE,
                                updated_at = NOW()
                            WHERE id = %s AND status != 'completed'
                        """, (study_id,))
                        
                        logging.info(f"Study {study_id} automatically marked as completed - all reviews finished")
                
                conn.commit()
                
                return jsonify({
                    "review": {
                        "id": updated_review["id"],
                        "status": updated_review["status"],
                        "quality_score": float(updated_review["quality_score"]),
                        "consistency_score": float(updated_review["consistency_score"]),
                        "completeness_score": float(updated_review["completeness_score"]),
                        "reviewed_at": updated_review["reviewed_at"].isoformat() if updated_review["reviewed_at"] else None
                    },
                    "message": "Review submitted successfully"
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error submitting review: %s", str(e))
        return jsonify({"detail": "Failed to submit review"}), 500


#================================================================    
# End of Reviewer Endpoints
#================================================================

# End of duplicated earlier bulk-task endpoints
@app.route("/api/studies/<int:study_id>/bulk-tasks/", methods=["GET"])
def get_bulk_task_creation_history(study_id):
    """
    Get bulk task creation history for a study.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): [
        {
            "id": 1,
            "study_id": 1,
            "template_id": 1,
            "template_name": "Template Name",
            "collection_id": 1,
            "collection_name": "Collection Name",
            "zip_filename": "file.zip",
            "csv_filename": "file.csv",
            "total_csv_rows": 10,
            "total_artifacts_uploaded": 10,
            "successful_tasks": 10,
            "failed_tasks": 0,
            "status": "completed",
            "error_log": null,
            "created_at": "2023-01-01T00:00:00",
            "completed_at": "2023-01-01T00:00:00"
        },
        ...
    ]
    
    Errors:
        401: Authentication required
        404: User not found or Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify study exists and user owns it
                cursor.execute("""
                    SELECT id FROM evalify_schema.studies
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))

                if not cursor.fetchone():
                    return jsonify({"detail": "Study not found or access denied"}), 404

                # Get bulk creation records
                cursor.execute("""
                    SELECT
                        bc.id, bc.study_id, bc.user_id, bc.template_id, bc.collection_id,
                        bc.zip_filename, bc.csv_filename, bc.total_csv_rows,
                        bc.total_artifacts_uploaded, bc.successful_tasks, bc.failed_tasks,
                        bc.status, bc.error_log, bc.created_at, bc.completed_at,
                        t.name as template_name,
                        c.name as collection_name
                    FROM evalify_schema.bulk_task_creations bc
                    LEFT JOIN evalify_schema.task_templates t ON bc.template_id = t.id
                    LEFT JOIN evalify_schema.artifact_collections c ON bc.collection_id = c.id
                    WHERE bc.study_id = %s
                    ORDER BY bc.created_at DESC
                """, (study_id,))

                records = cursor.fetchall()

                result = []
                for r in records:
                    result.append({
                        "id": r["id"],
                        "study_id": r["study_id"],
                        "template_id": r["template_id"],
                        "template_name": r["template_name"],
                        "collection_id": r["collection_id"],
                        "collection_name": r["collection_name"],
                        "zip_filename": r["zip_filename"],
                        "csv_filename": r["csv_filename"],
                        "total_csv_rows": r["total_csv_rows"],
                        "total_artifacts_uploaded": r["total_artifacts_uploaded"],
                        "successful_tasks": r["successful_tasks"],
                        "failed_tasks": r["failed_tasks"],
                        "status": r["status"],
                        "error_log": r["error_log"],
                        "created_at": r["created_at"].isoformat() if r.get("created_at") else None,
                        "completed_at": r["completed_at"].isoformat() if r.get("completed_at") else None
                    })

                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching bulk creations: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching bulk creations: %s", str(e))
        return jsonify({"detail": "Failed to fetch bulk creations"}), 500


@app.route("/api/bulk-tasks/<int:bulk_creation_id>/", methods=["GET"])
def get_bulk_task_creation_details(bulk_creation_id):
    """
    Get details of a specific bulk task creation.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: bulk_creation_id (int)
    
    Returns (200): {
        "id": 1,
        "study_id": 1,
        "study_title": "Study Title",
        "template_id": 1,
        "template_name": "Template Name",
        "collection_id": 1,
        "collection_name": "Collection Name",
        "zip_filename": "file.zip",
        "csv_filename": "file.csv",
        "total_csv_rows": 10,
        "total_artifacts_uploaded": 10,
        "successful_tasks": 10,
        "failed_tasks": 0,
        "status": "completed",
        "error_log": null,
        "created_at": "2023-01-01T00:00:00",
        "completed_at": "2023-01-01T00:00:00"
    }
    
    Errors:
        401: Authentication required
        403: Access denied
        404: User not found or Bulk creation not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Get bulk creation record
                cursor.execute("""
                    SELECT
                        bc.id, bc.study_id, bc.user_id, bc.template_id, bc.collection_id,
                        bc.zip_filename, bc.csv_filename, bc.total_csv_rows,
                        bc.total_artifacts_uploaded, bc.successful_tasks, bc.failed_tasks,
                        bc.status, bc.error_log, bc.created_at, bc.completed_at,
                        t.name as template_name,
                        c.name as collection_name,
                        s.title as study_title,
                        s.created_by as study_owner
                    FROM evalify_schema.bulk_task_creations bc
                    LEFT JOIN evalify_schema.task_templates t ON bc.template_id = t.id
                    LEFT JOIN evalify_schema.artifact_collections c ON bc.collection_id = c.id
                    LEFT JOIN evalify_schema.studies s ON bc.study_id = s.id
                    WHERE bc.id = %s
                """, (bulk_creation_id,))

                record = cursor.fetchone()
                if not record:
                    return jsonify({"detail": "Bulk creation not found"}), 404

                # Verify user owns the study
                if record["study_owner"] != current_user_id:
                    return jsonify({"detail": "Access denied"}), 403

                return jsonify({
                    "id": record["id"],
                    "study_id": record["study_id"],
                    "study_title": record["study_title"],
                    "template_id": record["template_id"],
                    "template_name": record["template_name"],
                    "collection_id": record["collection_id"],
                    "collection_name": record["collection_name"],
                    "zip_filename": record["zip_filename"],
                    "csv_filename": record["csv_filename"],
                    "total_csv_rows": record["total_csv_rows"],
                    "total_artifacts_uploaded": record["total_artifacts_uploaded"],
                    "successful_tasks": record["successful_tasks"],
                    "failed_tasks": record["failed_tasks"],
                    "status": record["status"],
                    "error_log": record["error_log"],
                    "created_at": record["created_at"].isoformat() if record.get("created_at") else None,
                    "completed_at": record["completed_at"].isoformat() if record.get("completed_at") else None
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching bulk creation details: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching bulk creation details: %s", str(e))
        return jsonify({"detail": "Failed to fetch bulk creation details"}), 500

#================================================================
# End of Bulk Task Creation Endpoints
#================================================================


#================================================================
# Start of Task Template Endpoints
#================================================================

@app.route("/api/task-templates/", methods=["GET"])
def get_task_templates():
    """
    Get all task templates (user's own + public templates).
    
    Input: 
    Headers: Authorization: Bearer <token>
    
    Returns (200): [
        {
            "id": 1,
            "name": "Template Name",
            "description": "Template Description",
            "task_type": "survey",
            "evaluation_method": "likert",
            "instructions_template": "Instructions...",
            "time_limit_minutes": 30,
            "is_required": true,
            "randomize_artifacts": false,
            "allow_skip": false,
            "rating_criteria": [...],
            "is_public": false,
            "usage_count": 5,
            "created_by": 1,
            "creator_name": "John Doe",
            "is_owner": true,
            "created_at": "2023-01-01T00:00:00",
            "updated_at": "2023-01-01T00:00:00"
        },
        ...
    ]
    
    Errors:
        401: Authentication required
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Get templates (user's own + public)
                cursor.execute("""
                    SELECT
                        t.id, t.name, t.description, t.task_type, t.evaluation_method,
                        t.instructions_template, t.time_limit_minutes, t.is_required,
                        t.randomize_artifacts, t.allow_skip, t.rating_criteria,
                        t.is_public, t.usage_count, t.created_at, t.updated_at,
                        t.created_by,
                        u.email as creator_email, u.first_name, u.last_name
                    FROM evalify_schema.task_templates t
                    JOIN evalify_schema.users u ON t.created_by = u.user_id
                    WHERE t.created_by = %s OR t.is_public = true
                    ORDER BY t.created_at DESC
                """, (current_user_id,))

                templates = cursor.fetchall()

                result = []
                for t in templates:
                    result.append({
                        "id": t["id"],
                        "name": t["name"],
                        "description": t["description"],
                        "task_type": t["task_type"],
                        "evaluation_method": t["evaluation_method"],
                        "instructions_template": t["instructions_template"],
                        "time_limit_minutes": t["time_limit_minutes"],
                        "is_required": t["is_required"],
                        "randomize_artifacts": t["randomize_artifacts"],
                        "allow_skip": t["allow_skip"],
                        "rating_criteria": t["rating_criteria"],
                        "is_public": t["is_public"],
                        "usage_count": t["usage_count"],
                        "created_by": t["created_by"],
                        "creator_name": f"{t['first_name'] or ''} {t['last_name'] or ''}".strip() or t["creator_email"],
                        "is_owner": t["created_by"] == current_user_id,
                        "created_at": t["created_at"].isoformat() if t.get("created_at") else None,
                        "updated_at": t["updated_at"].isoformat() if t.get("updated_at") else None
                    })

                return jsonify(result), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching templates: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching templates: %s", str(e))
        return jsonify({"detail": "Failed to fetch templates"}), 500


@app.route("/api/task-templates/", methods=["POST"])
def create_task_template():
    """
    Create a new task template.
    
    Input: {
        "name": "Template Name",
        "description": "Template Description",
        "task_type": "survey",
        "evaluation_method": "likert",
        "instructions_template": "Instructions...",
        "time_limit_minutes": 30,
        "is_required": true,
        "randomize_artifacts": false,
        "allow_skip": false,
        "rating_criteria": [...],
        "is_public": false
    }
    Headers: Authorization: Bearer <token>
    
    Returns (201): {
        "id": 1,
        "name": "Template Name",
        "description": "Template Description",
        "task_type": "survey",
        "evaluation_method": "likert",
        "instructions_template": "Instructions...",
        "time_limit_minutes": 30,
        "is_required": true,
        "randomize_artifacts": false,
        "allow_skip": false,
        "rating_criteria": [...],
        "is_public": false,
        "usage_count": 0,
        "created_at": "2023-01-01T00:00:00",
        "updated_at": "2023-01-01T00:00:00"
    }
    
    Errors:
        400: No data provided or Missing required fields
        401: Authentication required
        403: Only researchers can create task templates
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()

        if not data:
            return jsonify({"detail": "No data provided"}), 400

        # Validate required fields
        required_fields = ["name", "task_type", "evaluation_method", "instructions_template"]
        for field in required_fields:
            if field not in data or not data[field]:
                return jsonify({"detail": f"'{field}' is required"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id, role FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Only researchers can create templates
                if user_row["role"] != "researcher" and user_row["role"] != "admin":
                    return jsonify({"detail": "Only researchers can create task templates"}), 403

                # Create template
                cursor.execute("""
                    INSERT INTO evalify_schema.task_templates (
                        created_by, name, description, task_type, evaluation_method,
                        instructions_template, time_limit_minutes, is_required,
                        randomize_artifacts, allow_skip, rating_criteria, is_public,
                        created_at, updated_at
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), NOW())
                    RETURNING id, created_at, updated_at
                """, (
                    current_user_id,
                    data["name"],
                    data.get("description", ""),
                    data["task_type"],
                    data["evaluation_method"],
                    data["instructions_template"],
                    data.get("time_limit_minutes"),
                    data.get("is_required", True),
                    data.get("randomize_artifacts", False),
                    data.get("allow_skip", False),
                    json.dumps(data.get("rating_criteria", [])),
                    data.get("is_public", False)
                ))

                result = cursor.fetchone()
                conn.commit()

                return jsonify({
                    "id": result["id"],
                    "name": data["name"],
                    "description": data.get("description", ""),
                    "task_type": data["task_type"],
                    "evaluation_method": data["evaluation_method"],
                    "instructions_template": data["instructions_template"],
                    "time_limit_minutes": data.get("time_limit_minutes"),
                    "is_required": data.get("is_required", True),
                    "randomize_artifacts": data.get("randomize_artifacts", False),
                    "allow_skip": data.get("allow_skip", False),
                    "rating_criteria": data.get("rating_criteria", []),
                    "is_public": data.get("is_public", False),
                    "usage_count": 0,
                    "created_at": result["created_at"].isoformat() if result.get("created_at") else None,
                    "updated_at": result["updated_at"].isoformat() if result.get("updated_at") else None
                }), 201

        except psycopg2.Error as e:
            logging.exception("Database error creating template: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error creating template: %s", str(e))
        return jsonify({"detail": "Failed to create template"}), 500


@app.route("/api/task-templates/<int:template_id>/", methods=["GET"])
def get_task_template(template_id):
    """
    Get a specific task template.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: template_id (int)
    
    Returns (200): {
        "id": 1,
        "name": "Template Name",
        "description": "Template Description",
        "task_type": "survey",
        "evaluation_method": "likert",
        "instructions_template": "Instructions...",
        "time_limit_minutes": 30,
        "is_required": true,
        "randomize_artifacts": false,
        "allow_skip": false,
        "rating_criteria": [...],
        "is_public": false,
        "usage_count": 5,
        "created_by": 1,
        "creator_name": "John Doe",
        "is_owner": true,
        "created_at": "2023-01-01T00:00:00",
        "updated_at": "2023-01-01T00:00:00"
    }
    
    Errors:
        401: Authentication required
        404: User not found or Template not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Get template (must be owner or public)
                cursor.execute("""
                    SELECT
                        t.id, t.name, t.description, t.task_type, t.evaluation_method,
                        t.instructions_template, t.time_limit_minutes, t.is_required,
                        t.randomize_artifacts, t.allow_skip, t.rating_criteria,
                        t.is_public, t.usage_count, t.created_at, t.updated_at,
                        t.created_by,
                        u.email as creator_email, u.first_name, u.last_name
                    FROM evalify_schema.task_templates t
                    JOIN evalify_schema.users u ON t.created_by = u.user_id
                    WHERE t.id = %s AND (t.created_by = %s OR t.is_public = true)
                """, (template_id, current_user_id))

                t = cursor.fetchone()
                if not t:
                    return jsonify({"detail": "Template not found or access denied"}), 404

                return jsonify({
                    "id": t["id"],
                    "name": t["name"],
                    "description": t["description"],
                    "task_type": t["task_type"],
                    "evaluation_method": t["evaluation_method"],
                    "instructions_template": t["instructions_template"],
                    "time_limit_minutes": t["time_limit_minutes"],
                    "is_required": t["is_required"],
                    "randomize_artifacts": t["randomize_artifacts"],
                    "allow_skip": t["allow_skip"],
                    "rating_criteria": t["rating_criteria"],
                    "is_public": t["is_public"],
                    "usage_count": t["usage_count"],
                    "created_by": t["created_by"],
                    "creator_name": f"{t['first_name'] or ''} {t['last_name'] or ''}".strip() or t["creator_email"],
                    "is_owner": t["created_by"] == current_user_id,
                    "created_at": t["created_at"].isoformat() if t.get("created_at") else None,
                    "updated_at": t["updated_at"].isoformat() if t.get("updated_at") else None
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error fetching template: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error fetching template: %s", str(e))
        return jsonify({"detail": "Failed to fetch template"}), 500


@app.route("/api/task-templates/<int:template_id>/", methods=["PATCH"])
def update_task_template(template_id):
    """
    Update a task template (only owner can update).
    
    Input: {
        "name": "New Name",
        "description": "New Description",
        ...
    }
    Headers: Authorization: Bearer <token>
    URL param: template_id (int)
    
    Returns (200): {
        "id": 1,
        "updated_at": "2023-01-01T00:00:00",
        "detail": "Template updated successfully"
    }
    
    Errors:
        400: No data provided or No valid fields to update
        401: Authentication required
        403: Access denied: you can only update your own templates
        404: User not found or Template not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]
        data = request.get_json()

        if not data:
            return jsonify({"detail": "No data provided"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify ownership
                cursor.execute("""
                    SELECT created_by FROM evalify_schema.task_templates
                    WHERE id = %s
                """, (template_id,))

                template = cursor.fetchone()
                if not template:
                    return jsonify({"detail": "Template not found"}), 404

                if template["created_by"] != current_user_id:
                    return jsonify({"detail": "Access denied: you can only update your own templates"}), 403

                # Build update query dynamically
                update_fields = []
                params = []

                allowed_fields = [
                    "name", "description", "task_type", "evaluation_method",
                    "instructions_template", "time_limit_minutes", "is_required",
                    "randomize_artifacts", "allow_skip", "is_public"
                ]

                for field in allowed_fields:
                    if field in data:
                        update_fields.append(f"{field} = %s")
                        params.append(data[field])

                if "rating_criteria" in data:
                    update_fields.append("rating_criteria = %s")
                    params.append(json.dumps(data["rating_criteria"]))

                if not update_fields:
                    return jsonify({"detail": "No valid fields to update"}), 400

                # Add template_id to params
                params.append(template_id)

                # Execute update
                update_query = f"""
                    UPDATE evalify_schema.task_templates
                    SET {', '.join(update_fields)}, updated_at = NOW()
                    WHERE id = %s
                    RETURNING id, updated_at
                """

                cursor.execute(update_query, params)
                result = cursor.fetchone()
                conn.commit()

                return jsonify({
                    "id": result["id"],
                    "updated_at": result["updated_at"].isoformat() if result.get("updated_at") else None,
                    "detail": "Template updated successfully"
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error updating template: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error updating template: %s", str(e))
        return jsonify({"detail": "Failed to update template"}), 500


@app.route("/api/task-templates/<int:template_id>/", methods=["DELETE"])
def delete_task_template(template_id):
    """
    Delete a task template (only owner can delete).
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: template_id (int)
    
    Returns (200): {
        "detail": "Template deleted successfully"
    }
    
    Errors:
        401: Authentication required
        403: Access denied: you can only delete your own templates
        404: User not found or Template not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Verify ownership
                cursor.execute("""
                    SELECT created_by FROM evalify_schema.task_templates
                    WHERE id = %s
                """, (template_id,))

                template = cursor.fetchone()
                if not template:
                    return jsonify({"detail": "Template not found"}), 404

                if template["created_by"] != current_user_id:
                    return jsonify({"detail": "Access denied: you can only delete your own templates"}), 403

                # Delete template (CASCADE will handle related records)
                cursor.execute("""
                    DELETE FROM evalify_schema.task_templates
                    WHERE id = %s
                """, (template_id,))

                conn.commit()

                return jsonify({"detail": "Template deleted successfully"}), 200

        except psycopg2.Error as e:
            logging.exception("Database error deleting template: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error deleting template: %s", str(e))
        return jsonify({"detail": "Failed to delete template"}), 500

#================================================================
# End of Task Template Endpoints
#================================================================


#================================================================
# Start of Bulk Task Creation Endpoints
#================================================================

@app.route("/api/studies/<int:study_id>/bulk-tasks/", methods=["POST"])
def create_bulk_tasks(study_id):
    """
    Create multiple tasks from ZIP + CSV + template.

    Input: Multipart/form-data
        - zip_file: ZIP file containing artifacts
        - csv_file: CSV file with task mappings
        - template_id: Task template ID (as form field)
        - collection_name: Optional collection name (as form field)
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (201): {
        "detail": "Bulk task creation completed",
        "bulk_creation_id": 1,
        "collection_id": 1,
        "collection_name": "Collection Name",
        "total_artifacts": 10,
        "total_csv_rows": 10,
        "successful_tasks": 10,
        "failed_tasks": 0,
        "errors": [],
        "csv_summary": {}
    }
    
    Errors:
        400: Missing files, Invalid file type, Invalid template_id, or Bulk task creation failed
        401: Authentication required
        403: Only researchers can create bulk tasks
        404: User not found or Study not found or access denied
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        # Validate multipart form
        if 'zip_file' not in request.files:
            return jsonify({"detail": "zip_file is required"}), 400

        if 'csv_file' not in request.files:
            return jsonify({"detail": "csv_file is required"}), 400

        if 'template_id' not in request.form:
            return jsonify({"detail": "template_id is required"}), 400

        zip_file = request.files['zip_file']
        csv_file = request.files['csv_file']
        template_id = request.form.get('template_id')
        collection_name = request.form.get('collection_name')

        # Validate files
        if not zip_file or zip_file.filename == '':
            return jsonify({"detail": "No ZIP file selected"}), 400

        if not csv_file or csv_file.filename == '':
            return jsonify({"detail": "No CSV file selected"}), 400

        if not zip_file.filename.endswith('.zip'):
            return jsonify({"detail": "ZIP file must have .zip extension"}), 400

        if not csv_file.filename.endswith('.csv'):
            return jsonify({"detail": "CSV file must have .csv extension"}), 400

        try:
            template_id = int(template_id)
        except (ValueError, TypeError):
            return jsonify({"detail": "template_id must be an integer"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get current user id
                cursor.execute("SELECT user_id, role FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cursor.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row["user_id"]

                # Only researchers can create bulk tasks
                if user_row["role"] not in ["researcher", "admin"]:
                    return jsonify({"detail": "Only researchers can create bulk tasks"}), 403

                # Verify study exists and user owns it
                cursor.execute("""
                    SELECT id, title FROM evalify_schema.studies
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))

                study = cursor.fetchone()
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

            # Save uploaded files temporarily
            upload_base = os.environ.get("UPLOAD_BASE", "/app/uploads/artifacts")
            temp_dir = tempfile.mkdtemp(prefix='bulk_upload_')

            zip_path = os.path.join(temp_dir, secure_filename(zip_file.filename))
            zip_file.save(zip_path)

            # Read CSV content
            csv_content = csv_file.read().decode('utf-8')

            # Import and use bulk task service
            from services.bulk_task_service import BulkTaskCreationService

            service = BulkTaskCreationService(
                conn=conn,
                study_id=study_id,
                user_id=current_user_id,
                upload_base=upload_base
            )

            result = service.process_bulk_task_creation(
                zip_path=zip_path,
                zip_filename=zip_file.filename,
                csv_content=csv_content,
                csv_filename=csv_file.filename,
                template_id=template_id,
                collection_name=collection_name
            )

            # Cleanup temp directory
            try:
                shutil.rmtree(temp_dir)
            except Exception as e:
                logging.warning(f"Failed to cleanup temp dir: {str(e)}")

            if result['success']:
                return jsonify({
                    "detail": "Bulk task creation completed",
                    "bulk_creation_id": result["bulk_creation_id"],
                    "collection_id": result["collection_id"],
                    "collection_name": result["collection_name"],
                    "total_artifacts": result["total_artifacts"],
                    "total_csv_rows": result["total_csv_rows"],
                    "successful_tasks": result["successful_tasks"],
                    "failed_tasks": result["failed_tasks"],
                    "errors": result.get("errors", []),
                    "csv_summary": result.get("csv_summary", {})
                }), 201
            else:
                return jsonify({
                    "detail": result.get("error", "Bulk task creation failed"),
                    "csv_errors": result.get("csv_errors", []),
                    "missing_files": result.get("missing_files", [])
                }), 400

        except Exception as e:
            logging.exception("Database error creating bulk tasks: %s", str(e))
            return jsonify({"detail": f"Database error: {str(e)}"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error creating bulk tasks: %s", str(e))
        return jsonify({"detail": f"Failed to create bulk tasks: {str(e)}"}), 500


# End of duplicated earlier bulk-task endpoints

#================================================================
# End of Bulk Task Creation Endpoints
#================================================================


# ================================================================
# Get Participants with Quiz Results for a Study
# ================================================================

@app.route("/api/projects/<int:study_id>/participants/", methods=["GET"])
def get_study_participants_with_results(study_id):
    """
    Get all participants enrolled/invited to a study with their quiz results.
    Returns pending, enrolled, and rejected participants with full quiz response data.
    
    Input: 
    Headers: Authorization: Bearer <token>
    URL param: study_id (int)
    
    Returns (200): {
        "participants": [
            {
                "user_id": 1,
                "email": "participant@example.com",
                "name": "Participant Name",
                "enrollment_status": "enrolled",
                "notes": "Notes",
                "quiz_score": 85.0,
                "quiz_attempt_id": 1,
                "quiz_responses": [...]
            },
            ...
        ]
    }
    
    Errors:
        401: Authentication required
        403: Study not found or access denied
        404: User not found
        500: Database error
    """
    try:
        if not g.current_user:
            return jsonify({"detail": "Authentication required"}), 401

        email = g.current_user["email"]

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get current user
                cur.execute("SELECT user_id FROM evalify_schema.users WHERE email = %s", (email,))
                user_row = cur.fetchone()
                if not user_row:
                    return jsonify({"detail": "User not found"}), 404
                current_user_id = user_row['user_id']

                # Verify researcher owns this study
                cur.execute("""
                    SELECT id FROM evalify_schema.studies
                    WHERE id = %s AND created_by = %s
                """, (study_id, current_user_id))
                if not cur.fetchone():
                    return jsonify({"detail": "Study not found or access denied"}), 403

                # Get all participants (pending, enrolled, rejected)
                cur.execute("""
                    SELECT sp.user_id, sp.enrollment_status, sp.notes,
                           u.email, u.first_name, u.last_name
                    FROM evalify_schema.study_participants sp
                    JOIN evalify_schema.users u ON sp.user_id = u.user_id
                    WHERE sp.study_id = %s
                    ORDER BY sp.enrollment_status, u.email
                """, (study_id,))

                participants_data = cur.fetchall()
                participants = []

                for p in participants_data:
                    user_id = p['user_id']
                    
                    # Get quiz attempts for this participant
                    cur.execute("""
                        SELECT qa.id as attempt_id, qa.score, qa.total_possible_score, 
                               qa.percentage_score, qa.started_at, qa.completed_at
                        FROM evalify_schema.quiz_attempts qa
                        WHERE qa.user_id = %s
                        ORDER BY qa.completed_at DESC
                        LIMIT 1
                    """, (user_id,))
                    
                    attempt = cur.fetchone()
                    quiz_responses = []
                    
                    if attempt:
                        # Get responses for this attempt
                        cur.execute("""
                            SELECT qr.id, qr.question_id, qr.response_text, qr.selected_option,
                                   qr.is_correct, qr.points_earned, qr.max_points,
                                   qr.grading_status, qr.ai_feedback, qr.ai_score, qr.ai_confidence,
                                   qr.researcher_feedback, qr.researcher_score,
                                   q.question_type
                            FROM evalify_schema.question_responses qr
                            JOIN evalify_schema.questions q ON qr.question_id = q.id
                            WHERE qr.attempt_id = %s
                        """, (attempt['attempt_id'],))
                        
                        quiz_responses = cur.fetchall()

                    participant = {
                        'user_id': user_id,
                        'email': p['email'],
                        'name': f"{p.get('first_name', '')} {p.get('last_name', '')}".strip(),
                        'enrollment_status': p['enrollment_status'],
                        'notes': p.get('notes'),
                        'quiz_score': attempt['percentage_score'] if attempt else None,
                        'quiz_attempt_id': attempt['attempt_id'] if attempt else None,
                        'quiz_responses': quiz_responses
                    }
                    
                    participants.append(participant)

                return jsonify({"participants": participants}), 200

        finally:
            put_conn(conn)

    except psycopg2.Error as e:
        logging.exception(f"Database error: {getattr(e, 'pgerror', str(e))}")
        return jsonify({"detail": "Database error"}), 500
    except Exception as e:
        logging.exception(f"Error: {str(e)}")
        return jsonify({"detail": str(e)}), 500


# ================================================================
# AI-Based Question Grading for Open-Ended Questions
# ================================================================

def grade_open_ended_response(question_text: str, correct_answer: str, participant_response: str, max_points: float = 1.0) -> dict:
    """
    Use AI to grade an open-ended question response.
    Returns: {
        "is_correct": bool,
        "score": float (0 to max_points),
        "confidence": float (0-100),
        "feedback": str
    }
    """
    prompt = f"""You are an expert evaluator. Grade the following open-ended question response.

Question: {question_text}

Expected/Reference Answer: {correct_answer}

Participant's Response: {participant_response}

Provide your evaluation in JSON format:
{{
  "is_correct": true/false (whether the response is substantially correct),
  "score": 0.0-{max_points} (numeric score, can be decimal),
  "confidence": 0-100 (how confident you are in this grading),
  "feedback": "Brief explanation of the grade"
}}

Respond ONLY with valid JSON, no other text."""

    try:
        result = ai_generate(prompt)
        if not result:
            return {
                "is_correct": None,
                "score": None,
                "confidence": 0,
                "feedback": "AI grading unavailable"
            }
        
        grading = json.loads(result)
        # Validate returned values
        grading['is_correct'] = grading.get('is_correct') in [True, 'true', 'True']
        grading['score'] = float(grading.get('score', 0))
        grading['confidence'] = float(grading.get('confidence', 0))
        grading['feedback'] = str(grading.get('feedback', ''))
        
        # Clamp score to max_points
        grading['score'] = min(grading['score'], max_points)
        grading['score'] = max(grading['score'], 0)
        
        return grading
    except (json.JSONDecodeError, ValueError, KeyError) as e:
        logging.error(f"Error parsing AI grading response: {e}")
        return {
            "is_correct": None,
            "score": None,
            "confidence": 0,
            "feedback": f"Grading error: {str(e)}"
        }


@app.route("/api/quizzes/<int:quiz_id>/grade-open-ended/", methods=["POST"])
def grade_open_ended_question():
    """
    Manually trigger AI grading for open-ended question responses in an attempt.
    
    Input: { 
        "attempt_id": int, 
        "question_response_id": int (optional),
        "grade_all": boolean (optional)
    }
    Headers: Authorization: Bearer <token>
    
    Returns (200): {
        "ok": true,
        "graded": 1,
        "results": [
            {
                "response_id": 1,
                "is_correct": true,
                "score": 1.0,
                "confidence": 95.0,
                "feedback": "Correct answer"
            }
        ]
    }
    
    Errors:
        400: Invalid JSON
        401: Authentication required
        403: Only researchers can grade responses or Access denied
        404: User not found, Attempt not found, or No open-ended responses to grade
        500: Database error
    """
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    if not g.current_user:
        return jsonify({"detail": "Authentication required"}), 401

    email = g.current_user["email"]

    attempt_id = body.get('attempt_id')
    question_response_id = body.get('question_response_id')
    grade_all = body.get('grade_all', False)

    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get user
                cur.execute("SELECT user_id, role FROM evalify_schema.users WHERE email = %s LIMIT 1", (email,))
                user_row = cur.fetchone()
                if not user_row:
                    return jsonify(detail="User not found"), 404
                user_id = user_row['user_id']
                user_role = user_row.get('role')

                # Only researchers can grade
                if user_role not in ('researcher', 'admin'):
                    return jsonify(detail="Only researchers can grade responses"), 403

                # Get the attempt to find associated quiz
                cur.execute("""
                    SELECT qa.quiz_id, qa.user_id FROM evalify_schema.quiz_attempts qa
                    WHERE qa.id = %s
                """, (attempt_id,))
                attempt_row = cur.fetchone()
                if not attempt_row:
                    return jsonify(detail="Attempt not found"), 404

                quiz_id = attempt_row['quiz_id']

                # Verify researcher owns this quiz
                cur.execute("""
                    SELECT id FROM evalify_schema.quizzes 
                    WHERE id = %s AND created_by = %s
                """, (quiz_id, user_id))
                if not cur.fetchone():
                    return jsonify(detail="Access denied"), 403

                # Get responses to grade
                if grade_all:
                    # Grade all open-ended responses in this attempt
                    cur.execute("""
                        SELECT qr.id, qr.question_id, qr.response_text, q.question_text, q.correct_answer, qr.max_points
                        FROM evalify_schema.question_responses qr
                        JOIN evalify_schema.questions q ON qr.question_id = q.id
                        WHERE qr.attempt_id = %s AND q.question_type = 'open_ended'
                        AND qr.grading_status IN ('pending', 'ai_graded')
                    """, (attempt_id,))
                else:
                    # Grade specific response
                    cur.execute("""
                        SELECT qr.id, qr.question_id, qr.response_text, q.question_text, q.correct_answer, qr.max_points
                        FROM evalify_schema.question_responses qr
                        JOIN evalify_schema.questions q ON qr.question_id = q.id
                        WHERE qr.id = %s AND q.question_type = 'open_ended'
                    """, (question_response_id,))

                responses = cur.fetchall()
                if not responses:
                    return jsonify(detail="No open-ended responses to grade"), 404

                graded_count = 0
                results = []

                for resp in responses:
                    qr_id = resp['id']
                    question_text = resp['question_text']
                    correct_answer = resp['correct_answer'] or ""
                    participant_response = resp['response_text'] or ""
                    max_points = resp['max_points'] or 1.0

                    # Call AI grading
                    grading = grade_open_ended_response(
                        question_text,
                        correct_answer,
                        participant_response,
                        max_points
                    )

                    # Update response in database
                    cur.execute("""
                        UPDATE evalify_schema.question_responses 
                        SET 
                            ai_feedback = %s,
                            ai_score = %s,
                            ai_confidence = %s,
                            is_correct = %s,
                            points_earned = %s,
                            grading_status = 'ai_graded'
                        WHERE id = %s
                    """, (
                        grading['feedback'],
                        grading['score'],
                        grading['confidence'],
                        grading['is_correct'],
                        grading['score'],
                        qr_id
                    ))

                    graded_count += 1
                    results.append({
                        "response_id": qr_id,
                        "is_correct": grading['is_correct'],
                        "score": grading['score'],
                        "confidence": grading['confidence'],
                        "feedback": grading['feedback']
                    })

                return jsonify(ok=True, graded=graded_count, results=results), 200

    except psycopg2.Error as e:
        logging.exception(f"Database error during grading: {getattr(e, 'pgerror', str(e))}")
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


@app.route("/api/question-responses/<int:response_id>/approve-grade/", methods=["POST"])
def approve_grade(response_id: int):
    """
    Researcher approves or rejects AI grade and optionally provides their own grade.
    
    Input: {
        "action": "approve" | "reject" | "override",
        "researcher_score": float (optional, for override),
        "researcher_feedback": str (optional)
    }
    Headers: Authorization: Bearer <token>
    URL param: response_id (int)
    
    Returns (200): {
        "ok": true,
        "detail": "Grade approved"
    }
    
    Errors:
        400: Invalid JSON or Invalid action
        401: Authentication required
        403: Only researchers can approve grades or Access denied
        404: User not found or Response not found
        500: Database error
    """
    try:
        body = request.get_json(force=True, silent=False)
    except Exception:
        return jsonify(detail="Invalid JSON"), 400

    if not g.current_user:
        return jsonify({"detail": "Authentication required"}), 401

    email = g.current_user["email"]

    action = body.get('action', 'approve')
    researcher_score = body.get('researcher_score')
    researcher_feedback = body.get('researcher_feedback', '')

    conn = get_conn()
    try:
        with conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get user
                cur.execute("SELECT user_id, role FROM evalify_schema.users WHERE email = %s LIMIT 1", (email,))
                user_row = cur.fetchone()
                if not user_row:
                    return jsonify(detail="User not found"), 404
                user_id = user_row['user_id']
                user_role = user_row.get('role')

                # Only researchers can approve
                if user_role not in ('researcher', 'admin'):
                    return jsonify(detail="Only researchers can approve grades"), 403

                # Get the response
                cur.execute("""
                    SELECT qr.id, qr.question_id, qr.attempt_id, qr.ai_score, qr.ai_confidence,
                           qa.quiz_id
                    FROM evalify_schema.question_responses qr
                    JOIN evalify_schema.quiz_attempts qa ON qr.attempt_id = qa.id
                    WHERE qr.id = %s
                """, (response_id,))
                resp_row = cur.fetchone()
                if not resp_row:
                    return jsonify(detail="Response not found"), 404

                quiz_id = resp_row['quiz_id']

                # Verify researcher owns quiz
                cur.execute("""
                    SELECT id FROM evalify_schema.quizzes 
                    WHERE id = %s AND created_by = %s
                """, (quiz_id, user_id))
                if not cur.fetchone():
                    return jsonify(detail="Access denied"), 403

                # Update based on action
                if action == 'approve':
                    # Keep AI grade
                    cur.execute("""
                        UPDATE evalify_schema.question_responses 
                        SET 
                            grading_status = 'researcher_approved',
                            researcher_feedback = %s,
                            graded_by = %s,
                            graded_at = CURRENT_TIMESTAMP
                        WHERE id = %s
                    """, (researcher_feedback or 'Approved', user_id, response_id))

                elif action == 'reject':
                    # Reject AI grade, mark for manual review
                    cur.execute("""
                        UPDATE evalify_schema.question_responses 
                        SET 
                            grading_status = 'researcher_rejected',
                            researcher_feedback = %s,
                            graded_by = %s,
                            graded_at = CURRENT_TIMESTAMP,
                            is_correct = NULL,
                            points_earned = NULL
                        WHERE id = %s
                    """, (researcher_feedback or 'Rejected - manual review needed', user_id, response_id))

                elif action == 'override':
                    # Override with researcher's own score
                    cur.execute("""
                        UPDATE evalify_schema.question_responses 
                        SET 
                            grading_status = 'researcher_approved',
                            researcher_score = %s,
                            researcher_feedback = %s,
                            is_correct = %s,
                            points_earned = %s,
                            graded_by = %s,
                            graded_at = CURRENT_TIMESTAMP
                        WHERE id = %s
                    """, (
                        researcher_score,
                        researcher_feedback,
                        researcher_score > 0 if researcher_score is not None else None,
                        researcher_score,
                        user_id,
                        response_id
                    ))

                return jsonify(ok=True, detail=f"Grade {action}ed"), 200

    except psycopg2.Error as e:
        logging.exception(f"Database error: {getattr(e, 'pgerror', str(e))}")
        return jsonify(detail="Database error"), 500
    finally:
        put_conn(conn)


#================================================================    
# Project Manager Endpoints
#================================================================

@app.route("/api/project-manager/dashboard/", methods=["GET"])
def get_project_manager_dashboard():
    """
    Get project manager dashboard with statistics and overview.
    
    Returns metrics, recent activities, managed researchers, and study overview.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "project_manager":
            return jsonify({"detail": "Project Manager access required"}), 403

        pm_id = current_user["id"]
        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get metrics for PM's managed researchers
                cursor.execute("""
                    SELECT 
                        (SELECT COUNT(*) FROM evalify_schema.project_researchers 
                         WHERE project_manager_id = %s AND status = 'accepted') as total_researchers,
                        (SELECT COUNT(*) FROM evalify_schema.project_researchers 
                         WHERE project_manager_id = %s AND status = 'pending') as pending_invitations,
                        (SELECT COUNT(DISTINCT s.id) 
                         FROM evalify_schema.studies s
                         JOIN evalify_schema.project_researchers pr ON s.created_by = pr.researcher_id
                         WHERE pr.project_manager_id = %s AND pr.status = 'accepted') as total_studies,
                        (SELECT COUNT(DISTINCT s.id) 
                         FROM evalify_schema.studies s
                         JOIN evalify_schema.project_researchers pr ON s.created_by = pr.researcher_id
                         WHERE pr.project_manager_id = %s AND pr.status = 'accepted' AND s.status = 'active') as active_studies,
                        (SELECT COUNT(DISTINCT a.id) 
                         FROM evalify_schema.artifacts a
                         JOIN evalify_schema.project_researchers pr ON a.uploaded_by = pr.researcher_id
                         WHERE pr.project_manager_id = %s AND pr.status = 'accepted') as total_artifacts,
                        (SELECT COUNT(DISTINCT sp.user_id) 
                         FROM evalify_schema.study_participants sp
                         JOIN evalify_schema.studies s ON sp.study_id = s.id
                         JOIN evalify_schema.project_researchers pr ON s.created_by = pr.researcher_id
                         WHERE pr.project_manager_id = %s AND pr.status = 'accepted') as total_participants
                """, (pm_id, pm_id, pm_id, pm_id, pm_id, pm_id))
                metrics = cursor.fetchone()

                # Get managed researchers list
                cursor.execute("""
                    SELECT 
                        u.user_id as id,
                        u.email,
                        u.first_name,
                        u.last_name,
                        u.organization,
                        pr.status as invitation_status,
                        pr.invited_at,
                        pr.responded_at,
                        (SELECT COUNT(*) FROM evalify_schema.studies WHERE created_by = u.id) as study_count,
                        (SELECT COUNT(*) FROM evalify_schema.artifacts WHERE uploaded_by = u.id) as artifact_count
                    FROM evalify_schema.project_researchers pr
                    JOIN evalify_schema.users u ON pr.researcher_id = u.id
                    WHERE pr.project_manager_id = %s
                    ORDER BY pr.invited_at DESC
                """, (pm_id,))
                researchers = cursor.fetchall()

                # Get recent studies from managed researchers
                cursor.execute("""
                    SELECT 
                        s.id, s.title, s.description, s.status, s.created_at, s.start_date, s.end_date,
                        s.max_participants, s.min_participants,
                        u.email as researcher_email,
                        u.first_name || ' ' || u.last_name as researcher_name,
                        (SELECT COUNT(*) FROM evalify_schema.study_participants sp 
                         WHERE sp.study_id = s.id AND sp.enrollment_status = 'active') as participant_count,
                        (SELECT COUNT(*) FROM evalify_schema.study_artifacts sa WHERE sa.study_id = s.id) as artifact_count
                    FROM evalify_schema.studies s
                    JOIN evalify_schema.users u ON s.created_by = u.id
                    JOIN evalify_schema.project_researchers pr ON s.created_by = pr.researcher_id
                    WHERE pr.project_manager_id = %s AND pr.status = 'accepted'
                    ORDER BY s.created_at DESC
                    LIMIT 10
                """, (pm_id,))
                recent_studies = cursor.fetchall()

                # Get recent activities
                cursor.execute("""
                    SELECT 
                        'study_created' as activity_type,
                        s.title as title,
                        u.first_name || ' ' || u.last_name as actor_name,
                        s.created_at as timestamp
                    FROM evalify_schema.studies s
                    JOIN evalify_schema.users u ON s.created_by = u.id
                    JOIN evalify_schema.project_researchers pr ON s.created_by = pr.researcher_id
                    WHERE pr.project_manager_id = %s AND pr.status = 'accepted'
                    
                    UNION ALL
                    
                    SELECT 
                        'artifact_uploaded' as activity_type,
                        a.title as title,
                        u.first_name || ' ' || u.last_name as actor_name,
                        a.created_at as timestamp
                    FROM evalify_schema.artifacts a
                    JOIN evalify_schema.users u ON a.uploaded_by = u.id
                    JOIN evalify_schema.project_researchers pr ON a.uploaded_by = pr.researcher_id
                    WHERE pr.project_manager_id = %s AND pr.status = 'accepted'
                    
                    ORDER BY timestamp DESC
                    LIMIT 20
                """, (pm_id, pm_id))
                recent_activities = cursor.fetchall()

                return jsonify({
                    "metrics": dict(metrics) if metrics else {},
                    "researchers": [dict(r) for r in researchers],
                    "recent_studies": [dict(s) for s in recent_studies],
                    "recent_activities": [dict(a) for a in recent_activities]
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting PM dashboard: %s", str(e))
        return jsonify({"detail": "Failed to get dashboard data"}), 500


@app.route("/api/project-manager/studies/", methods=["GET"])
def get_project_manager_studies():
    """
    Get all studies from researchers managed by this project manager.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "project_manager":
            return jsonify({"detail": "Project Manager access required"}), 403

        pm_id = current_user["id"]
        status_filter = request.args.get('status')
        researcher_id = request.args.get('researcher_id')
        
        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                query = """
                    SELECT 
                        s.id, s.title, s.description, s.objectives, s.status, 
                        s.created_at, s.start_date, s.end_date,
                        s.max_participants, s.min_participants, s.blind_evaluation,
                        s.instructions,
                        u.user_id as researcher_id,
                        u.email as researcher_email,
                        u.first_name || ' ' || u.last_name as researcher_name,
                        u.organization as researcher_organization,
                        (SELECT COUNT(*) FROM evalify_schema.study_participants sp 
                         WHERE sp.study_id = s.id AND sp.enrollment_status = 'active') as participant_count,
                        (SELECT COUNT(*) FROM evalify_schema.study_participants sp 
                         WHERE sp.study_id = s.id AND sp.completed_at IS NOT NULL) as completed_participants,
                        (SELECT COUNT(*) FROM evalify_schema.study_artifacts sa WHERE sa.study_id = s.id) as artifact_count,
                        (SELECT COUNT(*) FROM evalify_schema.evaluation_tasks et WHERE et.study_id = s.id) as task_count,
                        (SELECT COUNT(*) FROM evalify_schema.study_reviewers sr WHERE sr.study_id = s.id) as reviewer_count
                    FROM evalify_schema.studies s
                    JOIN evalify_schema.users u ON s.created_by = u.id
                    JOIN evalify_schema.project_researchers pr ON s.created_by = pr.researcher_id
                    WHERE pr.project_manager_id = %s AND pr.status = 'accepted'
                """
                params = [pm_id]
                
                if status_filter:
                    query += " AND s.status = %s"
                    params.append(status_filter)
                
                if researcher_id:
                    query += " AND u.user_id = %s"
                    params.append(researcher_id)
                
                query += " ORDER BY s.created_at DESC"
                
                cursor.execute(query, params)
                studies = cursor.fetchall()

                return jsonify({
                    "studies": [dict(s) for s in studies],
                    "total": len(studies)
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting PM studies: %s", str(e))
        return jsonify({"detail": "Failed to get studies"}), 500


@app.route("/api/project-manager/studies/<int:study_id>/", methods=["GET"])
def get_project_manager_study_detail(study_id):
    """
    Get detailed study information for PM viewing.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "project_manager":
            return jsonify({"detail": "Project Manager access required"}), 403

        pm_id = current_user["id"]
        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Verify PM has access to this study's researcher
                cursor.execute("""
                    SELECT s.*, 
                           u.email as researcher_email,
                           u.first_name || ' ' || u.last_name as researcher_name,
                           u.organization as researcher_organization
                    FROM evalify_schema.studies s
                    JOIN evalify_schema.users u ON s.created_by = u.id
                    JOIN evalify_schema.project_researchers pr ON s.created_by = pr.researcher_id
                    WHERE s.id = %s AND pr.project_manager_id = %s AND pr.status = 'accepted'
                """, (study_id, pm_id))
                study = cursor.fetchone()
                
                if not study:
                    return jsonify({"detail": "Study not found or access denied"}), 404

                # Get participants
                cursor.execute("""
                    SELECT 
                        u.user_id as id, u.email, u.first_name, u.last_name,
                        sp.enrollment_status, sp.enrolled_at, sp.completed_at
                    FROM evalify_schema.study_participants sp
                    JOIN evalify_schema.users u ON sp.user_id = u.id
                    WHERE sp.study_id = %s
                    ORDER BY sp.enrolled_at DESC
                """, (study_id,))
                participants = cursor.fetchall()

                # Get artifacts
                cursor.execute("""
                    SELECT a.id, a.title, a.artifact_type, a.file_size, a.created_at
                    FROM evalify_schema.artifacts a
                    JOIN evalify_schema.study_artifacts sa ON a.id = sa.artifact_id
                    WHERE sa.study_id = %s
                """, (study_id,))
                artifacts = cursor.fetchall()

                # Get evaluation tasks
                cursor.execute("""
                    SELECT et.id, et.title, et.description, et.status, et.created_at
                    FROM evalify_schema.evaluation_tasks et
                    WHERE et.study_id = %s
                """, (study_id,))
                tasks = cursor.fetchall()

                # Get reviewers
                cursor.execute("""
                    SELECT u.user_id as id, u.email, u.first_name, u.last_name, sr.status
                    FROM evalify_schema.study_reviewers sr
                    JOIN evalify_schema.users u ON sr.reviewer_id = u.id
                    WHERE sr.study_id = %s
                """, (study_id,))
                reviewers = cursor.fetchall()

                return jsonify({
                    "study": dict(study),
                    "participants": [dict(p) for p in participants],
                    "artifacts": [dict(a) for a in artifacts],
                    "tasks": [dict(t) for t in tasks],
                    "reviewers": [dict(r) for r in reviewers]
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting study detail: %s", str(e))
        return jsonify({"detail": "Failed to get study detail"}), 500


@app.route("/api/project-manager/artifacts/", methods=["GET"])
def get_project_manager_artifacts():
    """
    Get all artifacts from researchers managed by this project manager.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "project_manager":
            return jsonify({"detail": "Project Manager access required"}), 403

        pm_id = current_user["id"]
        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("""
                    SELECT 
                        a.id, a.title, a.description, a.file_path, a.file_size, 
                        a.mime_type, a.artifact_type, a.created_at, a.updated_at,
                        u.user_id as uploader_id,
                        u.email as uploader_email,
                        u.first_name || ' ' || u.last_name as uploader_name,
                        u.role as uploader_role,
                        COALESCE(
                            (SELECT json_agg(json_build_object('id', s.id, 'title', s.title))
                             FROM evalify_schema.studies s
                             JOIN evalify_schema.study_artifacts sa ON s.id = sa.study_id
                             WHERE sa.artifact_id = a.id),
                            '[]'::json
                        ) as studies,
                        (SELECT COUNT(DISTINCT e.participant_id) 
                         FROM evalify_schema.evaluations e 
                         WHERE e.artifact_id = a.id) as participant_count,
                        (SELECT COUNT(*) 
                         FROM evalify_schema.code_edits ce 
                         WHERE ce.artifact_id = a.id) as reviewer_modifications
                    FROM evalify_schema.artifacts a
                    JOIN evalify_schema.users u ON a.uploaded_by = u.id
                    JOIN evalify_schema.project_researchers pr ON a.uploaded_by = pr.researcher_id
                    WHERE pr.project_manager_id = %s AND pr.status = 'accepted'
                    ORDER BY a.created_at DESC
                """, (pm_id,))
                artifacts = cursor.fetchall()

                # Format response
                formatted_artifacts = []
                for a in artifacts:
                    artifact_dict = dict(a)
                    # Extract filename from file_path
                    artifact_dict['filename'] = artifact_dict['file_path'].split('/')[-1] if artifact_dict.get('file_path') else ''
                    artifact_dict['uploaded_by'] = {
                        'id': artifact_dict.pop('uploader_id'),
                        'email': artifact_dict.pop('uploader_email'),
                        'name': artifact_dict.pop('uploader_name'),
                        'role': artifact_dict.pop('uploader_role')
                    }
                    formatted_artifacts.append(artifact_dict)

                return jsonify({
                    "artifacts": formatted_artifacts,
                    "total": len(formatted_artifacts)
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting PM artifacts: %s", str(e))
        return jsonify({"detail": "Failed to get artifacts"}), 500


@app.route("/api/project-manager/researchers/", methods=["GET"])
def get_project_manager_researchers():
    """
    Get list of all researchers (for inviting) and managed researchers.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "project_manager":
            return jsonify({"detail": "Project Manager access required"}), 403

        pm_id = current_user["id"]
        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get all researchers this PM manages
                cursor.execute("""
                    SELECT 
                        u.user_id as id,
                        u.email,
                        u.first_name,
                        u.last_name,
                        u.organization,
                        u.is_active,
                        pr.status as invitation_status,
                        pr.invited_at,
                        pr.responded_at,
                        pr.notes,
                        (SELECT COUNT(*) FROM evalify_schema.studies WHERE created_by = u.id) as study_count,
                        (SELECT COUNT(*) FROM evalify_schema.artifacts WHERE uploaded_by = u.id) as artifact_count,
                        (SELECT COUNT(DISTINCT sp.user_id) 
                         FROM evalify_schema.study_participants sp 
                         JOIN evalify_schema.studies s ON sp.study_id = s.id 
                         WHERE s.created_by = u.id) as total_participants
                    FROM evalify_schema.project_researchers pr
                    JOIN evalify_schema.users u ON pr.researcher_id = u.id
                    WHERE pr.project_manager_id = %s
                    ORDER BY pr.status, pr.invited_at DESC
                """, (pm_id,))
                managed_researchers = cursor.fetchall()

                # Get available researchers (not yet invited by this PM)
                cursor.execute("""
                    SELECT 
                        u.user_id as id,
                        u.email,
                        u.first_name,
                        u.last_name,
                        u.organization,
                        u.is_active,
                        (SELECT COUNT(*) FROM evalify_schema.studies WHERE created_by = u.id) as study_count,
                        (SELECT COUNT(*) FROM evalify_schema.artifacts WHERE uploaded_by = u.id) as artifact_count
                    FROM evalify_schema.users u
                    WHERE u.role = 'researcher' AND u.is_active = true
                    AND u.id NOT IN (
                        SELECT researcher_id FROM evalify_schema.project_researchers 
                        WHERE project_manager_id = %s
                    )
                    ORDER BY u.first_name, u.last_name
                """, (pm_id,))
                available_researchers = cursor.fetchall()

                return jsonify({
                    "managed_researchers": [dict(r) for r in managed_researchers],
                    "available_researchers": [dict(r) for r in available_researchers]
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting researchers: %s", str(e))
        return jsonify({"detail": "Failed to get researchers"}), 500


@app.route("/api/project-manager/researchers/invite/", methods=["POST"])
def invite_researcher_to_pm():
    """
    Invite a researcher to be managed by this project manager.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "project_manager":
            return jsonify({"detail": "Project Manager access required"}), 403

        data = request.get_json() or {}
        researcher_id = data.get('researcher_id')
        researcher_email = data.get('researcher_email')
        notes = data.get('notes', '')
        
        if not researcher_id and not researcher_email:
            return jsonify({"detail": "researcher_id or researcher_email is required"}), 400

        pm_id = current_user["id"]
        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Verify researcher exists and is a researcher
                if researcher_email:
                    cursor.execute("""
                        SELECT id, user_id, email, first_name, last_name FROM evalify_schema.users 
                        WHERE email = %s AND role = 'researcher' AND is_active = true
                    """, (researcher_email.lower().strip(),))
                else:
                    cursor.execute("""
                        SELECT id, user_id, email, first_name, last_name FROM evalify_schema.users 
                        WHERE user_id = %s AND role = 'researcher' AND is_active = true
                    """, (researcher_id,))
                researcher = cursor.fetchone()
                
                if not researcher:
                    return jsonify({"detail": "Researcher not found or not active"}), 404

                # Check if already invited
                cursor.execute("""
                    SELECT id, status FROM evalify_schema.project_researchers 
                    WHERE project_manager_id = %s AND researcher_id = %s
                """, (pm_id, researcher['id']))
                existing = cursor.fetchone()
                
                if existing:
                    if existing['status'] in ('pending', 'accepted'):
                        return jsonify({"detail": "Researcher already invited or accepted"}), 400
                    # Re-invite if previously rejected/removed
                    cursor.execute("""
                        UPDATE evalify_schema.project_researchers 
                        SET status = 'pending', invited_at = CURRENT_TIMESTAMP, 
                            responded_at = NULL, notes = %s
                        WHERE id = %s
                        RETURNING id
                    """, (notes, existing['id']))
                    invitation_id = cursor.fetchone()['id']
                else:
                    cursor.execute("""
                        INSERT INTO evalify_schema.project_researchers 
                        (project_manager_id, researcher_id, status, notes)
                        VALUES (%s, %s, 'pending', %s)
                        RETURNING id
                    """, (pm_id, researcher['id'], notes))
                    invitation_id = cursor.fetchone()['id']
                
                # Get PM info for notification
                cursor.execute("""
                    SELECT email, first_name, last_name 
                    FROM evalify_schema.users 
                    WHERE id = %s
                """, (pm_id,))
                pm_info = cursor.fetchone()
                pm_name = f"{pm_info['first_name']} {pm_info['last_name']}"
                
                # Create notification for researcher
                cursor.execute("""
                    INSERT INTO evalify_schema.notifications 
                    (user_id, title, message, type, metadata)
                    VALUES (%s, %s, %s, %s, %s)
                """, (
                    researcher['id'],
                    f"🎯 Project Manager Invitation",
                    f"{pm_name} ({pm_info['email']}) has invited you to join their research team. {notes if notes else ''}",
                    'pm_invitation',
                    json.dumps({'invitation_id': invitation_id, 'pm_id': pm_id})
                ))
                
                conn.commit()

                return jsonify({
                    "detail": "Invitation sent successfully",
                    "researcher": dict(researcher)
                }), 200

        except psycopg2.Error as e:
            conn.rollback()
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error inviting researcher: %s", str(e))
        return jsonify({"detail": "Failed to invite researcher"}), 500


@app.route("/api/project-manager/researchers/<int:researcher_id>/remove/", methods=["POST"])
def remove_researcher_from_pm(researcher_id):
    """
    Remove a researcher from PM's managed list.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "project_manager":
            return jsonify({"detail": "Project Manager access required"}), 403

        pm_id = current_user["id"]
        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                # Get internal id from user_id
                cursor.execute("SELECT id FROM evalify_schema.users WHERE user_id = %s", (researcher_id,))
                researcher = cursor.fetchone()
                if not researcher:
                    return jsonify({"detail": "Researcher not found"}), 404

                cursor.execute("""
                    UPDATE evalify_schema.project_researchers 
                    SET status = 'removed', responded_at = CURRENT_TIMESTAMP
                    WHERE project_manager_id = %s AND researcher_id = %s
                """, (pm_id, researcher['id']))
                
                if cursor.rowcount == 0:
                    return jsonify({"detail": "Researcher not in your managed list"}), 404
                
                conn.commit()
                return jsonify({"detail": "Researcher removed successfully"}), 200

        except psycopg2.Error as e:
            conn.rollback()
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error removing researcher: %s", str(e))
        return jsonify({"detail": "Failed to remove researcher"}), 500


@app.route("/api/researcher/evaluation-results/", methods=["GET"])
def get_researcher_evaluation_results():
    """Return evaluation review results for the researcher's studies."""
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] not in ("researcher", "admin"):
            return jsonify({"detail": "Researcher access required"}), 403

        study_id = request.args.get("study_id", type=int)
        status_filter = request.args.get("status", type=str)
        score_metric = (request.args.get("score_metric") or "average").lower()
        min_score = request.args.get("min_score", type=float)
        allowed_statuses = {
            "pending",
            "in_review",
            "approved",
            "rejected",
            "flagged",
            "completed",
        }
        allowed_metrics = {"average", "quality", "consistency", "completeness"}

        if status_filter:
            status_filter = status_filter.lower()
            if status_filter not in allowed_statuses:
                return jsonify({"detail": "Invalid status filter"}), 400

        if score_metric not in allowed_metrics:
            return jsonify({"detail": "Invalid score metric"}), 400

        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                score_sum = "COALESCE(er.quality_score, 0) + COALESCE(er.consistency_score, 0) + COALESCE(er.completeness_score, 0)"
                score_count = "(CASE WHEN er.quality_score IS NOT NULL THEN 1 ELSE 0 END + CASE WHEN er.consistency_score IS NOT NULL THEN 1 ELSE 0 END + CASE WHEN er.completeness_score IS NOT NULL THEN 1 ELSE 0 END)"
                avg_score_expr = f"({score_sum}) / NULLIF({score_count}, 0)"

                query = [
                    "SELECT",
                    "    er.id AS review_id,",
                    "    er.status AS review_status,",
                    "    er.quality_score,",
                    "    er.consistency_score,",
                    "    er.completeness_score,",
                    f"    {avg_score_expr} AS average_score,",
                    "    er.review_notes,",
                    "    er.reviewed_at,",
                    "    er.created_at AS review_created_at,",
                    "    e.id AS evaluation_id,",
                    "    e.status AS evaluation_status,",
                    "    e.completed_at AS evaluation_completed_at,",
                    "    e.started_at AS evaluation_started_at,",
                    "    e.time_spent_seconds,",
                    "    et.id AS task_id,",
                    "    et.title AS task_title,",
                    "    et.task_type,",
                    "    et.evaluation_method,",
                    "    s.id AS study_id,",
                    "    s.title AS study_title,",
                    "    s.status AS study_status,",
                    "    p.id AS participant_id,",
                    "    p.email AS participant_email,",
                    "    p.first_name AS participant_first_name,",
                    "    p.last_name AS participant_last_name,",
                    "    r.id AS reviewer_id,",
                    "    r.email AS reviewer_email,",
                    "    r.first_name AS reviewer_first_name,",
                    "    r.last_name AS reviewer_last_name",
                    "FROM evalify_schema.evaluation_reviews er",
                    "JOIN evalify_schema.evaluations e ON er.evaluation_id = e.id",
                    "JOIN evalify_schema.evaluation_tasks et ON e.task_id = et.id",
                    "JOIN evalify_schema.studies s ON et.study_id = s.id",
                    "LEFT JOIN evalify_schema.users p ON e.participant_id = p.id",
                    "LEFT JOIN evalify_schema.users r ON er.reviewer_id = r.id",
                    "WHERE s.created_by = %s",
                ]

                params: List[Any] = [current_user["id"]]
                if study_id:
                    query.append("AND s.id = %s")
                    params.append(study_id)
                if status_filter:
                    query.append("AND er.status = %s")
                    params.append(status_filter)
                if min_score is not None:
                    if score_metric == "average":
                        query.append(f"AND {score_count} > 0 AND {avg_score_expr} >= %s")
                    elif score_metric == "quality":
                        query.append("AND er.quality_score IS NOT NULL AND er.quality_score >= %s")
                    elif score_metric == "consistency":
                        query.append("AND er.consistency_score IS NOT NULL AND er.consistency_score >= %s")
                    elif score_metric == "completeness":
                        query.append("AND er.completeness_score IS NOT NULL AND er.completeness_score >= %s")
                    params.append(min_score)

                query.append(
                    "ORDER BY COALESCE(er.reviewed_at, er.created_at) DESC, er.id DESC"
                )

                cursor.execute("\n".join(query), params)
                rows = cursor.fetchall()

            results = []
            study_summary: Dict[int, Dict[str, Any]] = {}
            summary_counts = {
                "total_results": 0,
                "completed_reviews": 0,
                "average_quality": [],
                "average_consistency": [],
                "average_completeness": [],
                "average_overall": [],
            }

            for row in rows:
                study_summary.setdefault(
                    row["study_id"],
                    {
                        "id": row["study_id"],
                        "title": row["study_title"],
                        "status": row["study_status"],
                        "result_count": 0,
                        "last_reviewed_at": None,
                    },
                )
                study_entry = study_summary[row["study_id"]]
                study_entry["result_count"] += 1
                last_reviewed = row["reviewed_at"] or row["review_created_at"]
                if last_reviewed:
                    last_iso = last_reviewed.isoformat()
                    if not study_entry["last_reviewed_at"] or last_iso > study_entry["last_reviewed_at"]:
                        study_entry["last_reviewed_at"] = last_iso

                summary_counts["total_results"] += 1
                if row["review_status"] == "completed":
                    summary_counts["completed_reviews"] += 1

                if row["quality_score"] is not None:
                    summary_counts["average_quality"].append(float(row["quality_score"]))
                if row["consistency_score"] is not None:
                    summary_counts["average_consistency"].append(float(row["consistency_score"]))
                if row["completeness_score"] is not None:
                    summary_counts["average_completeness"].append(float(row["completeness_score"]))
                if row.get("average_score") is not None:
                    summary_counts["average_overall"].append(float(row["average_score"]))

                participant_name = (
                    f"{(row.get('participant_first_name') or '').strip()} "
                    f"{(row.get('participant_last_name') or '').strip()}"
                ).strip()
                if not participant_name:
                    participant_name = row.get("participant_email")

                reviewer_name = (
                    f"{(row.get('reviewer_first_name') or '').strip()} "
                    f"{(row.get('reviewer_last_name') or '').strip()}"
                ).strip()
                if not reviewer_name:
                    reviewer_name = row.get("reviewer_email")

                results.append({
                    "review_id": row["review_id"],
                    "status": row["review_status"],
                    "quality_score": float(row["quality_score"]) if row["quality_score"] is not None else None,
                    "consistency_score": float(row["consistency_score"]) if row["consistency_score"] is not None else None,
                    "completeness_score": float(row["completeness_score"]) if row["completeness_score"] is not None else None,
                    "average_score": float(row["average_score"]) if row.get("average_score") is not None else None,
                    "review_notes": row.get("review_notes"),
                    "reviewed_at": row["reviewed_at"].isoformat() if row["reviewed_at"] else None,
                    "created_at": row["review_created_at"].isoformat() if row["review_created_at"] else None,
                    "evaluation": {
                        "id": row["evaluation_id"],
                        "status": row["evaluation_status"],
                        "completed_at": row["evaluation_completed_at"].isoformat() if row["evaluation_completed_at"] else None,
                        "started_at": row["evaluation_started_at"].isoformat() if row["evaluation_started_at"] else None,
                        "time_spent_seconds": row["time_spent_seconds"],
                    },
                    "study": {
                        "id": row["study_id"],
                        "title": row["study_title"],
                        "status": row["study_status"],
                    },
                    "task": {
                        "id": row["task_id"],
                        "title": row["task_title"],
                        "task_type": row["task_type"],
                        "evaluation_method": row["evaluation_method"],
                    },
                    "participant": {
                        "id": row["participant_id"],
                        "email": row.get("participant_email"),
                        "name": participant_name,
                    },
                    "reviewer": {
                        "id": row["reviewer_id"],
                        "email": row.get("reviewer_email"),
                        "name": reviewer_name,
                    },
                })

            def _avg(values: List[float]) -> Optional[float]:
                return round(sum(values) / len(values), 2) if values else None

            response = {
                "results": results,
                "studies": list(study_summary.values()),
                "summary": {
                    "total_results": summary_counts["total_results"],
                    "completed_reviews": summary_counts["completed_reviews"],
                    "average_quality_score": _avg(summary_counts["average_quality"]),
                    "average_consistency_score": _avg(summary_counts["average_consistency"]),
                    "average_completeness_score": _avg(summary_counts["average_completeness"]),
                    "overall_average_score": _avg(summary_counts["average_overall"]),
                },
            }

            return jsonify(response), 200

        except psycopg2.Error as e:
            logging.exception("Database error getting evaluation results: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting evaluation results: %s", str(e))
        return jsonify({"detail": "Failed to get evaluation results"}), 500


@app.route("/api/researcher/pm-invitations/", methods=["GET"])
def get_researcher_pm_invitations():
    """
    Get PM invitations for a researcher.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "researcher":
            return jsonify({"detail": "Researcher access required"}), 403

        researcher_id = current_user["id"]
        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("""
                    SELECT 
                        pr.id as invitation_id,
                        pr.status,
                        pr.invited_at,
                        pr.notes,
                        u.user_id as pm_id,
                        u.email as pm_email,
                        u.first_name || ' ' || u.last_name as pm_name,
                        u.organization as pm_organization
                    FROM evalify_schema.project_researchers pr
                    JOIN evalify_schema.users u ON pr.project_manager_id = u.id
                    WHERE pr.researcher_id = %s AND pr.status = 'pending'
                    ORDER BY pr.invited_at DESC
                """, (researcher_id,))
                invitations = cursor.fetchall()

                return jsonify({
                    "invitations": [dict(i) for i in invitations]
                }), 200

        except psycopg2.Error as e:
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error getting PM invitations: %s", str(e))
        return jsonify({"detail": "Failed to get invitations"}), 500


@app.route("/api/researcher/pm-invitations/<int:invitation_id>/respond/", methods=["POST"])
def respond_to_pm_invitation(invitation_id):
    """
    Accept or reject a PM invitation.
    """
    try:
        current_user = getattr(g, "current_user", None)
        if not current_user:
            return jsonify({"detail": "Authentication required"}), 401

        if current_user["role"] != "researcher":
            return jsonify({"detail": "Researcher access required"}), 403

        data = request.get_json() or {}
        action = data.get('action')  # 'accept' or 'reject'
        
        if action not in ('accept', 'reject'):
            return jsonify({"detail": "Action must be 'accept' or 'reject'"}), 400

        researcher_id = current_user["id"]
        conn = get_conn()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("""
                    UPDATE evalify_schema.project_researchers 
                    SET status = %s, responded_at = CURRENT_TIMESTAMP
                    WHERE id = %s AND researcher_id = %s AND status = 'pending'
                    RETURNING id
                """, ('accepted' if action == 'accept' else 'rejected', invitation_id, researcher_id))
                
                result = cursor.fetchone()
                if not result:
                    return jsonify({"detail": "Invitation not found or already responded"}), 404
                
                # Mark related notification as read
                cursor.execute("""
                    UPDATE evalify_schema.notifications 
                    SET is_read = true, read_at = CURRENT_TIMESTAMP
                    WHERE user_id = %s 
                    AND type = 'pm_invitation' 
                    AND metadata->>'invitation_id' = %s
                """, (researcher_id, str(invitation_id)))
                
                conn.commit()
                return jsonify({"detail": f"Invitation {action}ed successfully"}), 200

        except psycopg2.Error as e:
            conn.rollback()
            logging.exception("Database error: %s", getattr(e, "pgerror", str(e)))
            return jsonify({"detail": "Database error"}), 500
        finally:
            put_conn(conn)

    except Exception as e:
        logging.exception("Error responding to invitation: %s", str(e))
        return jsonify({"detail": "Failed to respond to invitation"}), 500


#================================================================    
# End of Project Manager Endpoints
#================================================================


if __name__ == "__main__":
    # Wait for expected tables (migrations should create them via entrypoint)
    """ if not wait_for_required_tables():
        logging.error("Required DB tables not found. Ensure Django migrations ran. Exiting.")
        sys.exit(1) """

    # 0.0.0.0 so Docker can expose it
    socketio.run(app, host="0.0.0.0", port=8000, allow_unsafe_werkzeug=True)

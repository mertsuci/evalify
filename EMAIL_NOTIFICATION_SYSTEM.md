# Email Notification System - Comprehensive Documentation

## Table of Contents
1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Implementation Details](#implementation-details)
4. [Database Integration](#database-integration)
5. [Backend Implementation](#backend-implementation)
6. [Frontend Integration](#frontend-integration)
7. [Configuration Guide](#configuration-guide)
8. [Testing Guide](#testing-guide)
9. [Next Steps & Future Enhancements](#next-steps--future-enhancements)
10. [Troubleshooting](#troubleshooting)

---

## Overview

The Evalify Email Notification System is a comprehensive email delivery solution integrated into the platform to automatically send transactional emails to users. The system is built using **Flask-Mail** for email delivery and **Gmail SMTP** for production email delivery, with full database logging and error handling capabilities.

### Key Features

✅ **Automated Welcome Emails** - Sent immediately upon user registration
✅ **Beautiful HTML Templates** - Professional, responsive email designs
✅ **Database Logging** - All emails tracked in PostgreSQL
✅ **Error Handling** - Graceful degradation, non-blocking operation
✅ **Role-Based Content** - Personalized emails based on user role
✅ **Gmail SMTP Integration** - Production-ready email delivery
✅ **Real Email Delivery** - Sends to actual user email addresses

### Technology Stack

- **Email Library**: Flask-Mail 0.9.1
- **Email Provider**: Gmail SMTP (smtp.gmail.com:587)
- **Database**: PostgreSQL 15 (email_queue table)
- **Backend**: Flask 3.0.3 (Python 3.12)
- **Template Engine**: Python f-strings (HTML/Text)

---

## Architecture

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                         EVALIFY PLATFORM                             │
├─────────────────────────────────────────────────────────────────────┤
│                                                                       │
│  ┌────────────────┐         ┌──────────────────┐                   │
│  │   FRONTEND     │         │     BACKEND      │                   │
│  │   (Next.js)    │────────▶│   (Flask API)    │                   │
│  │                │  POST   │                  │                   │
│  │  Registration  │  /api/  │  Registration    │                   │
│  │      Form      │  auth/  │    Endpoint      │                   │
│  └────────────────┘register/└─────────┬────────┘                   │
│                                        │                             │
│                                        │ 1. Validate Data            │
│                                        │ 2. Create User              │
│                                        ▼                             │
│                           ┌─────────────────────┐                   │
│                           │   PostgreSQL DB     │                   │
│                           │  ┌───────────────┐  │                   │
│                           │  │  users table  │  │                   │
│                           │  │  id, email,   │  │                   │
│                           │  │  name, role   │  │                   │
│                           │  └───────────────┘  │                   │
│                           │                     │                   │
│                           │  ┌───────────────┐  │                   │
│                           │  │ email_queue   │  │◀────────┐         │
│                           │  │ id, recipient │  │         │         │
│                           │  │ subject, body │  │         │         │
│                           │  │ status, sent  │  │         │         │
│                           │  └───────────────┘  │         │         │
│                           └─────────────────────┘         │         │
│                                        │                  │         │
│                           3. User      │                  │         │
│                              Created   │                  │         │
│                                        │                  │         │
│                                        ▼                  │         │
│                           ┌─────────────────────┐        │         │
│                           │   Email Service     │        │         │
│                           │  (email_service.py) │        │         │
│                           │                     │        │         │
│                           │  4. Prepare Email   │        │         │
│                           │  5. Log to Queue ───┼────────┘         │
│                           │  6. Send via SMTP   │                   │
│                           └──────────┬──────────┘                   │
│                                      │                               │
│                           7. SMTP    │                               │
│                              Request │                               │
│                                      ▼                               │
└──────────────────────────────────────┼───────────────────────────────┘
                                       │
                                       │ TLS Connection
                                       │ Port 587
                                       ▼
                         ┌────────────────────────┐
                         │    GMAIL SMTP          │
                         │  (smtp.gmail.com)      │
                         │                        │
                         │  ✉ Sends real emails   │
                         │  ✉ Production ready    │
                         │  ✉ 500 emails/day      │
                         └────────────────────────┘
                                       │
                                       │ Email delivery
                                       ▼
                         ┌────────────────────────┐
                         │  User Email Inbox      │
                         │  (Gmail, Outlook, etc) │
                         └────────────────────────┘
```

### Data Flow Sequence

```
User Registration Flow with Email:

1. USER ACTION
   └─▶ Frontend: Fill registration form
       └─▶ Submit to /api/auth/register/

2. BACKEND PROCESSING
   └─▶ app.py: register() endpoint
       ├─▶ Validate input data
       ├─▶ Check email uniqueness
       └─▶ Hash password

3. DATABASE TRANSACTION
   └─▶ INSERT INTO evalify_schema.users
       ├─▶ Store user data
       └─▶ RETURNING user_id, created_at

4. EMAIL SERVICE INVOCATION
   └─▶ send_welcome_email(mail, user_data, conn)
       ├─▶ Prepare HTML email template
       ├─▶ Prepare plain text fallback
       └─▶ Call send_email()

5. DATABASE LOGGING
   └─▶ INSERT INTO evalify_schema.email_queue
       ├─▶ recipient_email
       ├─▶ subject, body_html, body_text
       ├─▶ status = 'sending'
       └─▶ RETURNING email_id

6. SMTP DELIVERY
   └─▶ Flask-Mail: mail.send(msg)
       ├─▶ Connect to sandbox.smtp.mailtrap.io:2525
       ├─▶ Authenticate with credentials
       ├─▶ Send email via TLS
       └─▶ Close connection

7. STATUS UPDATE
   └─▶ UPDATE evalify_schema.email_queue
       ├─▶ SET status = 'sent'
       ├─▶ SET sent_at = NOW()
       └─▶ WHERE id = email_id

8. RESPONSE TO USER
   └─▶ Return 201 Created
       └─▶ User account created successfully

9. EMAIL VERIFICATION (Mailtrap)
   └─▶ Developer views email at https://mailtrap.io
       ├─▶ Check HTML rendering
       ├─▶ Verify content accuracy
       └─▶ Test responsiveness
```

---

## Implementation Details

### File Structure

```
S1-T7-IGroup-Evalify/
├── .env                                 # Environment variables (ADDED MAIL_* configs)
├── backend/
│   ├── app.py                          # Main Flask app (MODIFIED)
│   │   ├── Added Flask-Mail import
│   │   ├── Added email config loading
│   │   ├── Initialized Flask-Mail
│   │   └── Modified register() to send welcome email
│   ├── requirements.txt                # Python dependencies (ADDED flask-mail)
│   └── services/                       # NEW DIRECTORY
│       ├── __init__.py                 # Package initializer
│       └── email_service.py            # NEW FILE - Email service module
└── database/
    └── modules/
        └── 09_notification_system.sql  # MODIFIED - Added 'user_registration' enum
```

### Code Components

#### 1. **Environment Configuration** (`.env`)

```env
# Email Configuration (Gmail SMTP - PRODUCTION)
MAIL_SERVER=smtp.gmail.com
MAIL_PORT=587
MAIL_USE_TLS=True
MAIL_USE_SSL=False
MAIL_USERNAME=evalifymail@gmail.com
MAIL_PASSWORD=REDACTED
MAIL_DEFAULT_SENDER=evalifymail@gmail.com
MAIL_DEFAULT_SENDER_NAME=Evalify Platform
```

**Purpose**: Store email configuration securely outside source code.

**Security Notes**:
- Never commit real credentials to Git
- Password shown is Gmail App Password (not regular password)
- Requires 2-Factor Authentication enabled on Gmail account
- Can revoke app password anytime at https://myaccount.google.com/apppasswords
- Gmail limit: 500 emails per day for free accounts

#### 2. **Database Schema** (`database/modules/09_notification_system.sql`)

```sql
-- Notification types enum (ADDED 'user_registration')
CREATE TYPE notification_type AS ENUM (
    'user_registration',    -- NEW: For welcome emails
    'study_invitation',
    'task_assigned',
    'task_reminder',
    'quiz_result',
    'enrollment_approved',
    'enrollment_rejected',
    'deadline_approaching',
    'study_completed',
    'review_feedback'
);

-- Email queue for async sending
CREATE TABLE email_queue (
    id SERIAL PRIMARY KEY,
    recipient_email VARCHAR(255) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    body_html TEXT,                      -- HTML version of email
    body_text TEXT,                      -- Plain text fallback
    status VARCHAR(20) DEFAULT 'pending', -- pending/sending/sent/failed
    attempts INTEGER DEFAULT 0,           -- Retry counter
    sent_at TIMESTAMP,                   -- When successfully sent
    error_message TEXT,                  -- Error details if failed
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    scheduled_for TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Purpose**: Track all email sending attempts with full audit trail.

**Key Fields**:
- `status`: Tracks email lifecycle (pending → sending → sent/failed)
- `attempts`: Enables retry logic for failed emails
- `error_message`: Debugging information for failures
- `body_html` + `body_text`: Both formats for email client compatibility

#### 3. **Flask Application Setup** (`backend/app.py`)

**Imports Added**:
```python
from flask_mail import Mail, Message
from services.email_service import send_welcome_email
```

**Configuration Loading**:
```python
# Email configuration
MAIL_SERVER = os.environ.get("MAIL_SERVER", "sandbox.smtp.mailtrap.io")
MAIL_PORT = int(os.environ.get("MAIL_PORT", "2525"))
MAIL_USE_TLS = os.environ.get("MAIL_USE_TLS", "True").lower() == "true"
MAIL_USE_SSL = os.environ.get("MAIL_USE_SSL", "False").lower() == "true"
MAIL_USERNAME = os.environ.get("MAIL_USERNAME", "")
MAIL_PASSWORD = os.environ.get("MAIL_PASSWORD", "")
MAIL_DEFAULT_SENDER = os.environ.get("MAIL_DEFAULT_SENDER", "noreply@evalify.com")
MAIL_DEFAULT_SENDER_NAME = os.environ.get("MAIL_DEFAULT_SENDER_NAME", "Evalify Platform")
```

**Flask-Mail Initialization**:
```python
app.config['MAIL_SERVER'] = MAIL_SERVER
app.config['MAIL_PORT'] = MAIL_PORT
app.config['MAIL_USE_TLS'] = MAIL_USE_TLS
app.config['MAIL_USE_SSL'] = MAIL_USE_SSL
app.config['MAIL_USERNAME'] = MAIL_USERNAME
app.config['MAIL_PASSWORD'] = MAIL_PASSWORD
app.config['MAIL_DEFAULT_SENDER'] = (MAIL_DEFAULT_SENDER_NAME, MAIL_DEFAULT_SENDER)

mail = Mail(app)  # Initialize Flask-Mail extension
```

**Registration Endpoint Integration**:
```python
@app.route("/api/auth/register/", methods=["POST"])
def register():
    # ... existing validation and user creation code ...

    # After successful user creation:
    user_id, created_at = cur.fetchone()

    # Send welcome email (non-blocking)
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
            logging.warning(f"Failed to send welcome email: {email_result['message']}")
    except Exception as e:
        # Log error but don't fail the registration
        logging.error(f"Error sending welcome email: {str(e)}")

    return jsonify(ok=True, user={...}), 201
```

**Key Design Decision**: Email sending is **non-blocking** and failures don't prevent user registration. This ensures reliability - users can still sign up even if email service is down.

#### 4. **Email Service Module** (`backend/services/email_service.py`)

This is the core of the email system. Let's break down each function:

##### **a. `send_email()` - Generic Email Sender**

```python
def send_email(
    mail_instance,      # Flask-Mail instance
    recipient: str,     # Who to send to
    subject: str,       # Email subject
    body_html: str,     # HTML version
    body_text: str,     # Plain text version
    conn: Optional[psycopg2.extensions.connection] = None,
    log_to_db: bool = True
) -> Dict[str, Any]:
```

**Workflow**:
1. Create Flask-Mail `Message` object
2. Log to `email_queue` with status='sending'
3. Send email via SMTP
4. Update database status to 'sent' (or 'failed')
5. Return result dictionary

**Return Value**:
```python
{
    'success': True/False,
    'message': 'Email sent successfully' or error message,
    'email_id': 123  # Database ID for tracking
}
```

**Error Handling**:
- Catches all exceptions during sending
- Logs errors to database `error_message` field
- Returns failure result without raising exceptions
- Increments `attempts` counter for retry logic

##### **b. `send_welcome_email()` - Welcome Email Generator**

```python
def send_welcome_email(
    mail_instance,
    user_data: Dict[str, Any],  # email, first_name, last_name, role
    conn: Optional[psycopg2.extensions.connection] = None
) -> Dict[str, Any]:
```

**Workflow**:
1. Extract user information from `user_data` dict
2. Generate HTML email body (responsive design)
3. Generate plain text email body (fallback)
4. Call `send_email()` with prepared content

**Email Template Features**:

**HTML Version**:
- Professional gradient header
- Personalized greeting with user's full name
- Role badge showing user's role (color-coded)
- Role-specific feature list (dynamic based on role)
- Call-to-action button linking to dashboard
- Help/support section
- Branded footer with copyright
- Fully responsive CSS (mobile-friendly)
- Inline styles (email client compatibility)

**Plain Text Version**:
- Same content as HTML but text-only
- Works in email clients that don't support HTML
- Fallback for accessibility (screen readers)

**Role-Specific Content**:
```python
# Researcher sees:
- Create and manage research studies
- Upload and organize software artifacts

# Participant sees:
- Participate in evaluation tasks
- Complete competency assessments

# Reviewer sees:
- Review evaluation quality

# Admin sees:
- Manage system settings and users
```

##### **c. `_log_email_to_queue()` - Database Logger**

```python
def _log_email_to_queue(
    conn: psycopg2.extensions.connection,
    recipient: str,
    subject: str,
    body_html: str,
    body_text: str,
    status: str = 'pending'
) -> int:
```

**Workflow**:
1. Execute INSERT query to `email_queue` table
2. Return auto-generated `id` from database
3. Commit transaction

**SQL Query**:
```sql
INSERT INTO evalify_schema.email_queue
(recipient_email, subject, body_html, body_text, status, created_at)
VALUES (%s, %s, %s, %s, %s, %s)
RETURNING id
```

**Purpose**: Create audit trail for all email attempts before sending.

##### **d. `_update_email_status()` - Status Updater**

```python
def _update_email_status(
    conn: psycopg2.extensions.connection,
    email_id: int,
    status: str,           # 'sent' or 'failed'
    sent_at: Optional[datetime] = None,
    error_message: Optional[str] = None
):
```

**Workflow**:
1. Update existing email_queue record
2. Set final status (sent/failed)
3. Record timestamp (if sent)
4. Record error message (if failed)
5. Increment attempts counter

**SQL Query**:
```sql
UPDATE evalify_schema.email_queue
SET status = %s,
    sent_at = %s,
    error_message = %s,
    attempts = attempts + 1
WHERE id = %s
```

**Purpose**: Complete the audit trail after email sending attempt.

##### **e. `get_email_history()` - History Retriever**

```python
def get_email_history(
    conn: psycopg2.extensions.connection,
    recipient: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = 100
) -> list:
```

**Purpose**: Query email history for admin dashboards or debugging.

**Features**:
- Filter by recipient email
- Filter by status (sent, failed, pending)
- Limit results for pagination
- Returns list of dictionaries (easy to serialize to JSON)

**Use Cases**:
- Admin dashboard showing recent emails
- User profile showing their email history
- Debugging failed email deliveries
- Analytics on email delivery rates

---

## Database Integration

### Tables Involved

#### 1. **users** (Primary Table)
```sql
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    username VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    role VARCHAR(20) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Relationship**: Source of user data for personalized emails.

**Email Trigger**: When a new user is inserted, registration endpoint calls email service.

#### 2. **email_queue** (Email Log Table)
```sql
CREATE TABLE email_queue (
    id SERIAL PRIMARY KEY,
    recipient_email VARCHAR(255) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    body_html TEXT,
    body_text TEXT,
    status VARCHAR(20) DEFAULT 'pending',
    attempts INTEGER DEFAULT 0,
    sent_at TIMESTAMP,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    scheduled_for TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Purpose**: Complete audit trail of all email operations.

**Status Lifecycle**:
```
pending → sending → sent
              └──→ failed (with error_message)
```

**Indexes** (Recommended for performance):
```sql
CREATE INDEX idx_email_queue_status ON email_queue(status);
CREATE INDEX idx_email_queue_recipient ON email_queue(recipient_email);
CREATE INDEX idx_email_queue_created ON email_queue(created_at DESC);
```

### Database Queries Used

#### Insert User (Registration)
```sql
INSERT INTO evalify_schema.users
    (first_name, last_name, email, password_hash, role, organization)
VALUES ($1, $2, $3, $4, $5, NULLIF($6, ''))
RETURNING user_id, created_at;
```

**Transaction Scope**: User creation and email logging happen in same connection but email failure doesn't rollback user creation.

#### Log Email Attempt
```sql
INSERT INTO evalify_schema.email_queue
    (recipient_email, subject, body_html, body_text, status, created_at)
VALUES ($1, $2, $3, $4, 'sending', NOW())
RETURNING id;
```

**Timing**: Executed immediately before SMTP send attempt.

#### Update Email Status (Success)
```sql
UPDATE evalify_schema.email_queue
SET status = 'sent',
    sent_at = $1,
    attempts = attempts + 1
WHERE id = $2;
```

**Timing**: Executed immediately after successful SMTP delivery.

#### Update Email Status (Failure)
```sql
UPDATE evalify_schema.email_queue
SET status = 'failed',
    error_message = $1,
    attempts = attempts + 1
WHERE id = $2;
```

**Timing**: Executed when exception occurs during SMTP delivery.

#### Query Email History
```sql
SELECT * FROM evalify_schema.email_queue
WHERE recipient_email = $1  -- Optional filter
  AND status = $2           -- Optional filter
ORDER BY created_at DESC
LIMIT $3;
```

**Use Case**: Admin dashboard, user email history, debugging.

### Database Connection Management

```python
# Get connection from pool
conn = get_conn()

try:
    # User creation with transaction
    with conn:
        with conn.cursor() as cur:
            cur.execute("INSERT INTO users ...")
            user_id = cur.fetchone()[0]

    # Email sending (uses same connection)
    send_welcome_email(mail, user_data, conn)

finally:
    # Always return connection to pool
    put_conn(conn)
```

**Key Points**:
- Connection pooling for efficiency (10 connections max)
- Email operations reuse registration connection
- Connection always returned to pool (even on error)
- Commits are explicit (no autocommit)

---

## Backend Implementation

### Flask-Mail Integration

#### Configuration
```python
app.config['MAIL_SERVER'] = 'sandbox.smtp.mailtrap.io'
app.config['MAIL_PORT'] = 2525
app.config['MAIL_USE_TLS'] = True
app.config['MAIL_USE_SSL'] = False
app.config['MAIL_USERNAME'] = '8124ebbf03c05a'
app.config['MAIL_PASSWORD'] = 'REDACTED'
app.config['MAIL_DEFAULT_SENDER'] = ('Evalify Platform', 'noreply@evalify.com')

mail = Mail(app)
```

#### Message Creation
```python
msg = Message(
    subject="Welcome to Evalify",
    recipients=["user@example.com"],
    body="Plain text version",     # Text fallback
    html="<html>...</html>",        # Rich HTML version
    sender=("Evalify Platform", "noreply@evalify.com")  # From address
)

mail.send(msg)
```

### SMTP Communication

**Connection Flow**:
```
1. DNS Lookup: sandbox.smtp.mailtrap.io → IP address
2. TCP Connection: Connect to port 2525
3. STARTTLS: Upgrade to encrypted connection
4. Authentication: SMTP AUTH with username/password
5. MAIL FROM: Sender address
6. RCPT TO: Recipient address
7. DATA: Email headers and body
8. QUIT: Close connection
```

**Security**:
- TLS encryption (port 2525 or 587)
- Authentication required (username + password)
- No SSL (port 465) - TLS is preferred modern standard

### Error Handling Strategy

#### Level 1: Email Service Errors
```python
def send_email(...):
    try:
        mail_instance.send(msg)
        return {'success': True}
    except Exception as e:
        logger.error(f"SMTP error: {e}")
        return {'success': False, 'message': str(e)}
```

**Caught Errors**:
- SMTP authentication failures
- Network timeouts
- Invalid email addresses
- SMTP server errors (5xx codes)

#### Level 2: Registration Endpoint Errors
```python
def register():
    try:
        # User creation...

        # Email sending (wrapped in try-catch)
        try:
            email_result = send_welcome_email(mail, user_data, conn)
            if not email_result['success']:
                logging.warning(f"Email failed: {email_result['message']}")
        except Exception as e:
            logging.error(f"Email service error: {e}")

        # Registration still succeeds!
        return jsonify(ok=True, user={...}), 201
    except psycopg2.Error as e:
        return jsonify(detail="Database error"), 500
```

**Design Philosophy**:
- Email failure NEVER blocks user registration
- All errors logged for debugging
- Database transaction remains atomic
- User receives 201 response regardless of email status

#### Level 3: Database Logging Errors
```python
try:
    email_id = _log_email_to_queue(conn, ...)
except Exception as e:
    logger.warning(f"Failed to log email: {e}")
    email_id = None  # Continue without DB logging
```

**Fallback**: If database logging fails, email still attempts to send.

### Logging Strategy

```python
# INFO: Successful operations
logging.info(f"Welcome email sent to {email}")

# WARNING: Email failed but operation continues
logging.warning(f"Failed to send welcome email: {error}")

# ERROR: Unexpected errors requiring attention
logging.error(f"Error sending welcome email: {str(e)}")

# EXCEPTION: Include full traceback for debugging
logging.exception(f"Database error during register: {e}")
```

**Log Locations**:
- Docker container stdout (visible in `docker-compose logs backend`)
- Can be configured to write to files
- Production: Use log aggregation (e.g., ELK stack, CloudWatch)

---

## Frontend Integration

### Current State

**No Changes Required**: The email system is transparent to the frontend. Registration flow remains unchanged:

```javascript
// Frontend registration (Next.js)
const response = await fetch('http://localhost:8000/api/auth/register/', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    first_name: 'John',
    last_name: 'Doe',
    email: 'john@example.com',
    password: 'SecurePass123',
    confirm_password: 'SecurePass123',
    role: 'participant'
  })
});

if (response.ok) {
  // User created successfully
  // Email sent automatically in background
  alert('Registration successful! Check your email.');
}
```

### Future Frontend Enhancements

#### 1. Email Status Indicator
```javascript
// Show email status in UI
const { user, email_sent } = await response.json();

if (email_sent) {
  showNotification('Account created! Welcome email sent to ' + user.email);
} else {
  showNotification('Account created! Email notification pending.');
}
```

**Backend Change Required**:
```python
# Return email status in response
return jsonify(
    ok=True,
    user={...},
    email_sent=email_result['success']  # Add this field
), 201
```

#### 2. Email Verification Flow
```javascript
// Future enhancement: Require email verification
const response = await register(userData);
const { user, verification_token } = await response.json();

// Redirect to "Check your email" page
router.push('/verify-email?email=' + user.email);
```

**Backend Changes Required**:
- Add `email_verified` boolean to users table
- Add `verification_tokens` table
- Generate unique token in registration
- Send verification link in welcome email
- Create `/api/auth/verify/` endpoint

#### 3. Resend Email Button
```javascript
// Allow user to resend welcome email
const resendEmail = async (email) => {
  await fetch('/api/auth/resend-welcome/', {
    method: 'POST',
    body: JSON.stringify({ email })
  });
  alert('Email resent!');
};
```

**Backend Endpoint Needed**:
```python
@app.route("/api/auth/resend-welcome/", methods=["POST"])
def resend_welcome_email():
    body = request.get_json()
    email = body.get('email')

    # Get user from database
    user = get_user_by_email(email)

    # Resend welcome email
    result = send_welcome_email(mail, user, conn)

    return jsonify(result), 200
```

#### 4. Email Preferences Page
```javascript
// User settings page
<EmailPreferences>
  <Checkbox checked={preferences.welcome_emails}>
    Receive welcome emails
  </Checkbox>
  <Checkbox checked={preferences.study_invitations}>
    Receive study invitation emails
  </Checkbox>
  <Checkbox checked={preferences.task_reminders}>
    Receive task reminder emails
  </Checkbox>
</EmailPreferences>
```

**Backend Changes Required**:
- Add `email_preferences` table
- Check preferences before sending emails
- Create `/api/users/email-preferences/` endpoint

---

## Configuration Guide

### Step 1: Environment Variables

Edit `.env` file in project root:

```env
# Email Configuration (Flask-Mail with Mailtrap.io)
MAIL_SERVER=sandbox.smtp.mailtrap.io
MAIL_PORT=2525
MAIL_USE_TLS=True
MAIL_USE_SSL=False
MAIL_USERNAME=your-mailtrap-username
MAIL_PASSWORD=your-mailtrap-password
MAIL_DEFAULT_SENDER=noreply@evalify.com
MAIL_DEFAULT_SENDER_NAME=Evalify Platform
```

### Step 2: Mailtrap.io Setup

**Create Account**:
1. Go to https://mailtrap.io/
2. Sign up (free account - 500 emails/month)
3. Verify email address

**Get Credentials**:
1. Login to Mailtrap dashboard
2. Navigate to "Email Testing" → "Inboxes"
3. Click "My Inbox" (or create new inbox)
4. Go to "SMTP Settings" tab
5. Copy credentials:
   - Host: `sandbox.smtp.mailtrap.io`
   - Port: `2525` (or 587, 465)
   - Username: `[16-char string]`
   - Password: `[16-char string]`

**Update .env**:
```env
MAIL_USERNAME=your-actual-username-here
MAIL_PASSWORD=your-actual-password-here
```

### Step 3: Alternative SMTP Providers

#### Gmail (for production)
```env
MAIL_SERVER=smtp.gmail.com
MAIL_PORT=587
MAIL_USE_TLS=True
MAIL_USE_SSL=False
MAIL_USERNAME=your-email@gmail.com
MAIL_PASSWORD=your-16-char-app-password
MAIL_DEFAULT_SENDER=your-email@gmail.com
```

**Gmail Setup**:
1. Enable 2-Factor Authentication
2. Go to https://myaccount.google.com/apppasswords
3. Generate app password for "Mail"
4. Use 16-character password (no spaces)

**Gmail Limitations**:
- 500 emails/day for free accounts
- 2000 emails/day for Google Workspace
- Not recommended for high-volume production

#### SendGrid (recommended for production)
```env
MAIL_SERVER=smtp.sendgrid.net
MAIL_PORT=587
MAIL_USE_TLS=True
MAIL_USE_SSL=False
MAIL_USERNAME=apikey
MAIL_PASSWORD=your-sendgrid-api-key
MAIL_DEFAULT_SENDER=verified-sender@yourdomain.com
```

**SendGrid Setup**:
1. Create account at https://sendgrid.com/
2. Free tier: 100 emails/day
3. Go to Settings → API Keys → Create API Key
4. Set permissions: "Mail Send" (Full Access)
5. Verify sender email/domain

**SendGrid Advantages**:
- High deliverability rates
- Email analytics and tracking
- 100 emails/day free (scalable)
- Dedicated IP addresses (paid plans)

#### AWS SES (for large scale)
```env
MAIL_SERVER=email-smtp.us-east-1.amazonaws.com
MAIL_PORT=587
MAIL_USE_TLS=True
MAIL_USE_SSL=False
MAIL_USERNAME=your-aws-smtp-username
MAIL_PASSWORD=your-aws-smtp-password
MAIL_DEFAULT_SENDER=verified@yourdomain.com
```

**AWS SES Setup**:
1. Create AWS account
2. Go to Amazon SES console
3. Verify email addresses/domains
4. Generate SMTP credentials
5. Request production access (initially in sandbox mode)

**AWS SES Advantages**:
- Cheapest at scale ($0.10 per 1000 emails)
- Integrates with AWS infrastructure
- Very high delivery limits

### Step 4: Docker Compose Integration

The `.env` file is automatically loaded by Docker Compose. No changes needed to `compose.yaml`.

Verification:
```bash
# Check if environment variables are loaded
docker exec -it evalify-research-backend env | grep MAIL_
```

Expected output:
```
MAIL_SERVER=sandbox.smtp.mailtrap.io
MAIL_PORT=2525
MAIL_USERNAME=8124ebbf03c05a
...
```

---

## Testing Guide

### Prerequisites

1. **Docker & Docker Compose** installed
2. **Mailtrap account** created and credentials configured
3. **Database volume cleared** (to apply schema changes)

### Complete Testing Procedure

#### Step 1: Rebuild Docker Containers

```bash
cd "C:\Users\ahmet\Desktop\319 project\S1-T7-IGroup-Evalify"

# Stop all containers
docker-compose down

# Remove database volume (applies schema changes)
docker volume rm s1-t7-igroup-evalify_database_data

# Rebuild with new dependencies
docker-compose up --build
```

**Wait for Services**:
```
✓ Database: "database system is ready to accept connections"
✓ Backend: "Running on http://0.0.0.0:8000"
✓ Frontend: "ready on http://localhost:3000"
```

#### Step 2: Verify Email Configuration

```bash
# Check backend environment variables
docker exec evalify-research-backend env | grep MAIL_

# Expected output:
MAIL_SERVER=sandbox.smtp.mailtrap.io
MAIL_PORT=2525
MAIL_USE_TLS=True
MAIL_USERNAME=8124ebbf03c05a
MAIL_PASSWORD=REDACTED
MAIL_DEFAULT_SENDER=noreply@evalify.com
MAIL_DEFAULT_SENDER_NAME=Evalify Platform
```

#### Step 3: Test User Registration (API)

**Using curl**:
```bash
curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{
    "first_name": "John",
    "last_name": "Doe",
    "email": "john.doe@example.com",
    "password": "SecurePass123",
    "confirm_password": "SecurePass123",
    "role": "participant"
  }'
```

**Expected Response**:
```json
{
  "ok": true,
  "user": {
    "id": 1,
    "first_name": "John",
    "last_name": "Doe",
    "email": "john.doe@example.com",
    "role": "participant",
    "organization": null,
    "created_at": "2024-10-26T18:30:00"
  }
}
```

**Using Postman**:
1. Create new POST request
2. URL: `http://localhost:8000/api/auth/register/`
3. Headers: `Content-Type: application/json`
4. Body (raw JSON):
```json
{
  "first_name": "Jane",
  "last_name": "Smith",
  "email": "jane.smith@example.com",
  "password": "SecurePass456",
  "confirm_password": "SecurePass456",
  "role": "researcher"
}
```
5. Send request

#### Step 4: Test User Registration (Frontend)

1. Open browser: http://localhost:3000
2. Navigate to registration page
3. Fill form:
   - First Name: `Alice`
   - Last Name: `Johnson`
   - Email: `alice@example.com`
   - Password: `SecurePass789`
   - Confirm Password: `SecurePass789`
   - Role: `Reviewer`
4. Submit form
5. Check for success message

#### Step 5: Verify Email in Mailtrap

1. Go to https://mailtrap.io/inboxes
2. Login with your credentials
3. Click "My Inbox"
4. You should see 3 emails (from tests above):
   - To: john.doe@example.com
   - To: jane.smith@example.com
   - To: alice@example.com

**Check Email Content**:
- Click on any email
- Verify HTML rendering
- Check personalization (correct name, role)
- Test "Go to Dashboard" button (hover to check link)
- Switch to "Text" tab (plain text version)
- Check "HTML Source" tab (raw HTML)

**Test Responsiveness**:
- Mailtrap → "Preview" tab
- Select different email clients:
  - Gmail (Desktop)
  - Outlook (Desktop)
  - iPhone Mail
  - Gmail (Mobile)
- Verify email displays correctly in all views

#### Step 6: Check Database Logs

```bash
# Connect to database
docker exec -it evalify-research-database psql -U evalify_admin -d evalify_research_database

# Query users table
SELECT id, first_name, last_name, email, role, created_at
FROM evalify_schema.users
ORDER BY created_at DESC
LIMIT 5;

# Query email queue
SELECT id, recipient_email, subject, status, attempts, sent_at, created_at, error_message
FROM evalify_schema.email_queue
ORDER BY created_at DESC
LIMIT 5;

# Expected output:
 id | recipient_email          | subject                              | status | attempts | sent_at             | created_at          | error_message
----+--------------------------+--------------------------------------+--------+----------+---------------------+---------------------+---------------
  3 | alice@example.com        | Welcome to Evalify - Your Account... | sent   |        1 | 2024-10-26 18:35:00 | 2024-10-26 18:35:00 | NULL
  2 | jane.smith@example.com   | Welcome to Evalify - Your Account... | sent   |        1 | 2024-10-26 18:32:00 | 2024-10-26 18:32:00 | NULL
  1 | john.doe@example.com     | Welcome to Evalify - Your Account... | sent   |        1 | 2024-10-26 18:30:00 | 2024-10-26 18:30:00 | NULL

# Exit psql
\q
```

#### Step 7: Check Backend Logs

```bash
# View backend logs
docker-compose logs backend

# Filter for email-related logs
docker-compose logs backend | grep -i email

# Expected output:
backend_1  | INFO:root:Welcome email sent to john.doe@example.com
backend_1  | INFO:root:Welcome email sent to jane.smith@example.com
backend_1  | INFO:root:Welcome email sent to alice@example.com
```

#### Step 8: Test Different User Roles

Create users with each role to verify role-specific content:

```bash
# Researcher
curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Bob","last_name":"Researcher","email":"bob@example.com","password":"Pass123","confirm_password":"Pass123","role":"researcher"}'

# Participant
curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Carol","last_name":"Participant","email":"carol@example.com","password":"Pass123","confirm_password":"Pass123","role":"participant"}'

# Reviewer
curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Dave","last_name":"Reviewer","email":"dave@example.com","password":"Pass123","confirm_password":"Pass123","role":"reviewer"}'

# Admin
curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Eve","last_name":"Admin","email":"eve@example.com","password":"Pass123","confirm_password":"Pass123","role":"admin"}'
```

**Verify in Mailtrap**:
- Bob's email shows: "Create and manage research studies"
- Carol's email shows: "Participate in evaluation tasks"
- Dave's email shows: "Review evaluation quality"
- Eve's email shows: "Manage system settings and users"

#### Step 9: Test Error Scenarios

**Test 1: Invalid Email Format**
```bash
curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Test","last_name":"User","email":"invalid-email","password":"Pass123","confirm_password":"Pass123","role":"participant"}'
```

**Expected**: Email still attempts to send, logged as failed in database.

**Test 2: Duplicate Email**
```bash
# Register same email twice
curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Test","last_name":"User","email":"test@example.com","password":"Pass123","confirm_password":"Pass123","role":"participant"}'

# Second attempt
curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Test2","last_name":"User2","email":"test@example.com","password":"Pass456","confirm_password":"Pass456","role":"participant"}'
```

**Expected**: Second registration fails (409 Conflict), no email sent.

**Test 3: Simulate SMTP Failure**

Temporarily change MAIL_PASSWORD in `.env` to invalid value:
```env
MAIL_PASSWORD=invalid-password-123
```

Restart backend:
```bash
docker-compose restart backend
```

Register new user:
```bash
curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Test","last_name":"SMTP","email":"smtp-test@example.com","password":"Pass123","confirm_password":"Pass123","role":"participant"}'
```

**Expected**:
- User registration SUCCEEDS (201 Created)
- Email marked as 'failed' in database
- Error message in `email_queue.error_message`
- Warning in backend logs

Check database:
```sql
SELECT recipient_email, status, error_message
FROM evalify_schema.email_queue
WHERE recipient_email = 'smtp-test@example.com';

-- Expected:
smtp-test@example.com | failed | (535, b'5.7.8 Authentication failed...')
```

**Restore Configuration**:
```env
MAIL_PASSWORD=REDACTED
```
```bash
docker-compose restart backend
```

#### Step 10: Performance Testing

**Test 1: Rapid Registrations**
```bash
# Register 10 users quickly
for i in {1..10}; do
  curl -X POST http://localhost:8000/api/auth/register/ \
    -H "Content-Type: application/json" \
    -d "{\"first_name\":\"User\",\"last_name\":\"$i\",\"email\":\"user$i@example.com\",\"password\":\"Pass123\",\"confirm_password\":\"Pass123\",\"role\":\"participant\"}" &
done
wait
```

**Expected**:
- All 10 users created successfully
- All 10 emails sent
- No race conditions or database deadlocks
- Check email_queue: 10 emails with status='sent'

**Test 2: Measure Email Sending Time**
```bash
time curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Perf","last_name":"Test","email":"perftest@example.com","password":"Pass123","confirm_password":"Pass123","role":"participant"}'
```

**Expected**: Total time < 3 seconds (including SMTP round-trip)

---

## Next Steps & Future Enhancements

### Short Term (Immediate Next Steps)

#### 1. **Add Email Verification** (High Priority)
**Purpose**: Confirm user owns email address before allowing full access.

**Implementation**:
```sql
-- Add to users table
ALTER TABLE evalify_schema.users
ADD COLUMN email_verified BOOLEAN DEFAULT false,
ADD COLUMN verification_token VARCHAR(255),
ADD COLUMN verification_token_expires TIMESTAMP;

-- Create index
CREATE INDEX idx_users_verification_token ON evalify_schema.users(verification_token);
```

```python
# Generate verification token
import secrets
verification_token = secrets.token_urlsafe(32)
expires = datetime.now() + timedelta(hours=24)

# Store in database during registration
cur.execute("""
    UPDATE evalify_schema.users
    SET verification_token = %s, verification_token_expires = %s
    WHERE id = %s
""", (verification_token, expires, user_id))

# Send in welcome email
verification_link = f"http://localhost:3000/verify?token={verification_token}"
```

**Email Changes**:
```html
<a href="{{verification_link}}" class="cta-button">
  Verify Your Email
</a>
<p>This link expires in 24 hours.</p>
```

**New Endpoint**:
```python
@app.route("/api/auth/verify/", methods=["POST"])
def verify_email():
    token = request.json.get('token')

    cur.execute("""
        UPDATE evalify_schema.users
        SET email_verified = true, verification_token = NULL
        WHERE verification_token = %s
          AND verification_token_expires > NOW()
        RETURNING id, email
    """, (token,))

    if cur.rowcount == 0:
        return jsonify(detail="Invalid or expired token"), 400

    return jsonify(message="Email verified successfully"), 200
```

#### 2. **Add Password Reset Emails** (High Priority)
**Purpose**: Allow users to reset forgotten passwords.

**Implementation**:
```sql
CREATE TABLE password_reset_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES evalify_schema.users(id) ON DELETE CASCADE,
    token VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    used BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Email Template**:
```python
def send_password_reset_email(mail_instance, user_data, reset_token, conn):
    reset_link = f"http://localhost:3000/reset-password?token={reset_token}"

    body_html = f"""
    <h1>Password Reset Request</h1>
    <p>Hello {user_data['first_name']},</p>
    <p>Click the link below to reset your password:</p>
    <a href="{reset_link}">Reset Password</a>
    <p>This link expires in 1 hour.</p>
    <p>If you didn't request this, please ignore this email.</p>
    """

    return send_email(mail_instance, user_data['email'],
                      "Reset Your Evalify Password",
                      body_html, body_text, conn)
```

**Endpoints Needed**:
```python
@app.route("/api/auth/request-reset/", methods=["POST"])
def request_password_reset():
    # Generate token, store in DB, send email
    pass

@app.route("/api/auth/reset-password/", methods=["POST"])
def reset_password():
    # Validate token, update password
    pass
```

#### 3. **Create Email Templates Directory** (Medium Priority)
**Purpose**: Separate HTML templates from Python code for easier maintenance.

**Structure**:
```
backend/
└── templates/
    └── emails/
        ├── base.html              # Base template with header/footer
        ├── welcome.html           # Welcome email
        ├── password_reset.html    # Password reset
        ├── study_invitation.html  # Study invitation
        └── task_reminder.html     # Task reminder
```

**Implementation**:
```python
from flask import render_template

def send_welcome_email(mail_instance, user_data, conn):
    html = render_template('emails/welcome.html',
                          first_name=user_data['first_name'],
                          role=user_data['role'])

    return send_email(mail_instance, user_data['email'],
                      "Welcome to Evalify", html, "", conn)
```

**Jinja2 Template Example**:
```html
<!-- templates/emails/welcome.html -->
{% extends "emails/base.html" %}

{% block content %}
<h2>Hello {{ first_name }}!</h2>
<p>Welcome to Evalify. Your role is: <strong>{{ role }}</strong></p>

{% if role == 'researcher' %}
  <p>You can now create studies and upload artifacts.</p>
{% elif role == 'participant' %}
  <p>You can now participate in evaluation tasks.</p>
{% endif %}
{% endblock %}
```

### Medium Term (1-2 Weeks)

#### 4. **Study Invitation Emails**
**Purpose**: Notify participants when invited to studies.

**Database**:
```sql
-- Modify notification enum
ALTER TYPE notification_type ADD VALUE 'study_invitation_email';
```

**Email Function**:
```python
def send_study_invitation_email(mail_instance, user_data, study_data, conn):
    subject = f"Invitation: {study_data['title']}"

    body_html = f"""
    <h1>Study Invitation</h1>
    <p>Hello {user_data['first_name']},</p>
    <p>You've been invited to participate in:</p>
    <h2>{study_data['title']}</h2>
    <p>{study_data['description']}</p>
    <p><strong>Start Date:</strong> {study_data['start_date']}</p>
    <p><strong>Duration:</strong> {study_data['duration']}</p>
    <a href="http://localhost:3000/studies/{study_data['id']}/accept">
      Accept Invitation
    </a>
    """

    return send_email(mail_instance, user_data['email'],
                      subject, body_html, "", conn)
```

**Integration**:
```python
@app.route("/api/studies/<int:study_id>/invite/", methods=["POST"])
def invite_participants(study_id):
    participant_ids = request.json.get('participant_ids', [])

    for participant_id in participant_ids:
        user = get_user_by_id(participant_id)
        study = get_study_by_id(study_id)

        send_study_invitation_email(mail, user, study, conn)

    return jsonify(message=f"Invited {len(participant_ids)} participants"), 200
```

#### 5. **Task Reminder Emails**
**Purpose**: Remind participants of pending tasks and deadlines.

**Scheduled Task** (using cron or Celery):
```python
def send_task_reminders():
    """Run daily to check for upcoming deadlines"""
    conn = get_conn()

    try:
        # Get tasks due in next 24 hours
        cur.execute("""
            SELECT t.id, t.title, t.due_date, u.email, u.first_name
            FROM evalify_schema.tasks t
            JOIN evalify_schema.users u ON t.assigned_to = u.id
            WHERE t.status = 'pending'
              AND t.due_date > NOW()
              AND t.due_date < NOW() + INTERVAL '24 hours'
              AND t.reminder_sent = false
        """)

        for task in cur.fetchall():
            send_task_reminder_email(mail, task, conn)

            # Mark reminder as sent
            cur.execute("""
                UPDATE evalify_schema.tasks
                SET reminder_sent = true
                WHERE id = %s
            """, (task['id'],))

        conn.commit()
    finally:
        put_conn(conn)
```

**Cron Job** (add to backend container):
```bash
# Run every day at 9 AM
0 9 * * * /usr/local/bin/python /app/scripts/send_reminders.py
```

#### 6. **Email Preferences System**
**Purpose**: Allow users to opt-in/out of email types.

**Database**:
```sql
CREATE TABLE email_preferences (
    user_id INTEGER PRIMARY KEY REFERENCES evalify_schema.users(id) ON DELETE CASCADE,
    welcome_emails BOOLEAN DEFAULT true,
    study_invitations BOOLEAN DEFAULT true,
    task_reminders BOOLEAN DEFAULT true,
    evaluation_feedback BOOLEAN DEFAULT true,
    system_notifications BOOLEAN DEFAULT true,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Check Before Sending**:
```python
def should_send_email(user_id, email_type, conn):
    """Check if user has opted in for this email type"""
    cur = conn.cursor()
    cur.execute("""
        SELECT {email_type} FROM email_preferences
        WHERE user_id = %s
    """, (user_id,))

    result = cur.fetchone()
    return result[0] if result else True  # Default to sending
```

**UI Endpoint**:
```python
@app.route("/api/users/email-preferences/", methods=["GET", "PATCH"])
def email_preferences():
    user_id = get_current_user_id()

    if request.method == "GET":
        prefs = get_email_preferences(user_id)
        return jsonify(prefs), 200

    elif request.method == "PATCH":
        updates = request.json
        update_email_preferences(user_id, updates)
        return jsonify(message="Preferences updated"), 200
```

### Long Term (1+ Month)

#### 7. **Background Email Queue with Celery**
**Purpose**: Asynchronous email sending for better performance and retry logic.

**Setup**:
```bash
# Add to requirements.txt
celery==5.3.4
redis==5.0.1
```

**Celery Configuration**:
```python
# backend/celery_app.py
from celery import Celery

celery = Celery('evalify',
                broker='redis://redis:6379/0',
                backend='redis://redis:6379/0')

@celery.task(bind=True, max_retries=3)
def send_email_task(self, recipient, subject, body_html, body_text):
    try:
        send_email(mail, recipient, subject, body_html, body_text, None, False)
    except Exception as e:
        # Retry after 1 minute
        raise self.retry(exc=e, countdown=60)
```

**Usage**:
```python
# Instead of synchronous send
send_welcome_email(mail, user_data, conn)

# Use async task
from celery_app import send_email_task
send_email_task.delay(user_data['email'], subject, html, text)
```

**Docker Compose**:
```yaml
services:
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  celery:
    build: ./backend
    command: celery -A celery_app worker --loglevel=info
    depends_on:
      - redis
      - database
```

#### 8. **Email Analytics Dashboard**
**Purpose**: Monitor email delivery rates, open rates, click rates.

**Database**:
```sql
CREATE TABLE email_events (
    id SERIAL PRIMARY KEY,
    email_queue_id INTEGER REFERENCES evalify_schema.email_queue(id),
    event_type VARCHAR(20), -- 'sent', 'delivered', 'opened', 'clicked', 'bounced'
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB
);
```

**Tracking Pixel** (for open tracking):
```html
<!-- Add to email template -->
<img src="http://api.evalify.com/track/open/{{email_id}}"
     width="1" height="1" style="display:none" />
```

**Click Tracking**:
```python
def track_link(email_id, url):
    """Generate tracked link"""
    return f"http://api.evalify.com/track/click/{email_id}?redirect={url}"
```

**Analytics Endpoint**:
```python
@app.route("/api/admin/email-analytics/", methods=["GET"])
def email_analytics():
    stats = {
        'total_sent': get_total_sent(),
        'delivered_rate': get_delivered_rate(),
        'open_rate': get_open_rate(),
        'click_rate': get_click_rate(),
        'bounce_rate': get_bounce_rate()
    }
    return jsonify(stats), 200
```

#### 9. **Multi-Language Support**
**Purpose**: Send emails in user's preferred language.

**Database**:
```sql
ALTER TABLE evalify_schema.users
ADD COLUMN preferred_language VARCHAR(5) DEFAULT 'en';
```

**Templates**:
```
templates/
└── emails/
    ├── en/
    │   ├── welcome.html
    │   └── password_reset.html
    ├── tr/
    │   ├── welcome.html
    │   └── password_reset.html
    └── es/
        ├── welcome.html
        └── password_reset.html
```

**Implementation**:
```python
def send_welcome_email(mail_instance, user_data, conn):
    language = user_data.get('preferred_language', 'en')

    html = render_template(f'emails/{language}/welcome.html',
                          first_name=user_data['first_name'])

    subjects = {
        'en': 'Welcome to Evalify',
        'tr': 'Evalify\'ye Hoş Geldiniz',
        'es': 'Bienvenido a Evalify'
    }

    return send_email(mail_instance, user_data['email'],
                      subjects[language], html, "", conn)
```

#### 10. **Email Attachment Support**
**Purpose**: Send PDF reports, study results, certificates.

**Implementation**:
```python
def send_email_with_attachment(mail_instance, recipient, subject,
                               body_html, body_text, attachment_path, conn):
    msg = Message(subject=subject, recipients=[recipient],
                  body=body_text, html=body_html)

    with open(attachment_path, 'rb') as f:
        msg.attach(
            filename=os.path.basename(attachment_path),
            content_type='application/pdf',
            data=f.read()
        )

    mail_instance.send(msg)
```

**Use Case**:
```python
# Send study completion certificate
certificate_pdf = generate_certificate(user_id, study_id)
send_email_with_attachment(mail, user.email,
                           "Study Completion Certificate",
                           html, text, certificate_pdf, conn)
```

---

## Troubleshooting

### Common Issues & Solutions

#### Issue 1: "Connection refused" error

**Error**:
```
ConnectionRefusedError: [Errno 111] Connection refused
```

**Causes**:
- SMTP server unreachable
- Wrong port number
- Firewall blocking connection

**Solutions**:
```bash
# Check if port is accessible
telnet sandbox.smtp.mailtrap.io 2525

# Check Docker network
docker network inspect s1-t7-igroup-evalify_default

# Check backend logs
docker-compose logs backend | grep -i smtp

# Verify environment variables
docker exec evalify-research-backend env | grep MAIL_
```

#### Issue 2: "Authentication failed" error

**Error**:
```
(535, b'5.7.8 Authentication failed')
```

**Causes**:
- Wrong username/password
- Credentials not loaded from .env
- Typo in environment variable names

**Solutions**:
```bash
# Verify credentials in Mailtrap dashboard
# Check https://mailtrap.io/inboxes → SMTP Settings

# Verify environment variables are correct
docker exec evalify-research-backend env | grep MAIL_USERNAME
docker exec evalify-research-backend env | grep MAIL_PASSWORD

# Restart backend after .env changes
docker-compose restart backend

# Test with curl to isolate issue
curl --url 'smtps://sandbox.smtp.mailtrap.io:2525' \
     --mail-from 'test@evalify.com' \
     --mail-rcpt 'recipient@example.com' \
     --user '8124ebbf03c05a:REDACTED'
```

#### Issue 3: Email sent but not appearing in Mailtrap

**Symptoms**:
- Backend logs show "Email sent successfully"
- Database shows status='sent'
- Email not visible in Mailtrap inbox

**Causes**:
- Looking at wrong Mailtrap inbox
- Mailtrap inbox quota exceeded
- Email filtered/deleted

**Solutions**:
```bash
# Check which inbox you're using
docker exec evalify-research-backend env | grep MAIL_USERNAME
# Compare with Mailtrap inbox SMTP credentials

# Check Mailtrap quota
# Go to https://mailtrap.io/inboxes
# Look for "X of 500 emails used this month"

# Check all inboxes
# Mailtrap Dashboard → Email Testing → All Inboxes

# Check spam/trash in Mailtrap
# Some accounts have separate spam folder
```

#### Issue 4: Email stuck in "pending" status

**Symptoms**:
- Database shows status='pending' or 'sending'
- Never changes to 'sent'

**Causes**:
- Exception occurred before status update
- Database transaction rolled back
- Connection pool exhausted

**Solutions**:
```sql
-- Check for emails stuck in sending
SELECT id, recipient_email, status, attempts, created_at, error_message
FROM evalify_schema.email_queue
WHERE status IN ('pending', 'sending')
  AND created_at < NOW() - INTERVAL '5 minutes';

-- Manually retry failed emails
UPDATE evalify_schema.email_queue
SET status = 'pending', attempts = 0
WHERE status = 'sending'
  AND created_at < NOW() - INTERVAL '10 minutes';
```

**Backend Logs**:
```bash
# Check for exceptions
docker-compose logs backend | grep -A 10 "Error sending"

# Check database connection pool
docker-compose logs backend | grep -i "pool"
```

#### Issue 5: HTML not rendering in email

**Symptoms**:
- Email shows raw HTML code
- No styling/formatting

**Causes**:
- Email client stripping HTML
- Invalid HTML syntax
- Missing Content-Type header

**Solutions**:
```python
# Ensure both HTML and text versions provided
send_email(mail, recipient, subject,
           body_html="<html>...</html>",  # Must be valid HTML
           body_text="Plain text version",  # Always provide fallback
           conn=conn)

# Use inline CSS (email clients strip <style> tags)
<p style="color: #333; font-size: 16px;">Text</p>

# Test in multiple clients
# Mailtrap → Preview → Select different email clients
```

#### Issue 6: User registration succeeds but no email

**Symptoms**:
- API returns 201 Created
- User appears in database
- No email in Mailtrap
- No error in logs

**Causes**:
- Email sending wrapped in try-catch (by design)
- Silent failure without logging

**Solutions**:
```bash
# Check backend logs for warnings
docker-compose logs backend | grep -i "email\|warning"

# Check database for failed emails
docker exec -it evalify-research-database psql -U evalify_admin -d evalify_research_database -c "SELECT * FROM evalify_schema.email_queue WHERE status = 'failed' ORDER BY created_at DESC LIMIT 5;"

# Enable debug logging
# In app.py:
logging.basicConfig(level=logging.DEBUG)

# Restart backend
docker-compose restart backend
```

#### Issue 7: Slow email sending

**Symptoms**:
- Registration takes >5 seconds
- API timeout errors

**Causes**:
- SMTP server slow to respond
- Network latency
- Synchronous email sending blocking request

**Solutions**:
```python
# Measure email sending time
import time
start = time.time()
send_welcome_email(mail, user_data, conn)
print(f"Email took {time.time() - start:.2f}s")

# Check SMTP connectivity
telnet sandbox.smtp.mailtrap.io 2525

# Implement timeout
app.config['MAIL_CONNECT_TIMEOUT'] = 5  # 5 second timeout
app.config['MAIL_SEND_TIMEOUT'] = 10    # 10 second timeout

# Future: Use async email queue (Celery)
```

#### Issue 8: Database connection errors during email

**Error**:
```
psycopg2.errors.ConnectionFailure: connection to server was lost
```

**Causes**:
- Connection pool exhausted
- Long-running transactions
- Database restart

**Solutions**:
```python
# Always use try-finally for connections
conn = get_conn()
try:
    send_welcome_email(mail, user_data, conn)
finally:
    put_conn(conn)  # Always return to pool

# Increase connection pool size (if needed)
pool = psycopg2.pool.SimpleConnectionPool(
    1, 20,  # Increase from 10 to 20
    host=DATABASE_HOST,
    port=DATABASE_PORT,
    dbname=DATABASE_NAME,
    user=DATABASE_USER,
    password=DATABASE_PASSWORD
)

# Check pool status
docker-compose logs database | grep "connection"
```

### Debugging Tools

#### 1. **Mailtrap Debug Information**

Every email in Mailtrap includes debug info:

- **Raw** tab: Full email source (headers + body)
- **HTML** tab: Rendered HTML
- **Text** tab: Plain text version
- **Spam Analysis**: Check spam score
- **Validation**: HTML/CSS validation

#### 2. **Database Queries for Debugging**

```sql
-- Get recent email activity
SELECT
    recipient_email,
    subject,
    status,
    attempts,
    error_message,
    created_at,
    sent_at
FROM evalify_schema.email_queue
ORDER BY created_at DESC
LIMIT 20;

-- Count emails by status
SELECT status, COUNT(*) as count
FROM evalify_schema.email_queue
GROUP BY status;

-- Find failed emails with errors
SELECT recipient_email, error_message, attempts
FROM evalify_schema.email_queue
WHERE status = 'failed'
ORDER BY created_at DESC;

-- Average time to send emails
SELECT AVG(EXTRACT(EPOCH FROM (sent_at - created_at))) as avg_seconds
FROM evalify_schema.email_queue
WHERE status = 'sent';
```

#### 3. **Backend Logging Commands**

```bash
# Follow logs in real-time
docker-compose logs -f backend

# Search for email-related logs
docker-compose logs backend | grep -i email

# Search for errors
docker-compose logs backend | grep -i error

# Export logs to file
docker-compose logs backend > backend_logs.txt

# Check last 100 lines
docker-compose logs --tail=100 backend
```

#### 4. **Test Email Configuration**

Create a test script:
```python
# backend/test_email.py
from app import mail, get_conn, put_conn
from services.email_service import send_email

conn = get_conn()
try:
    result = send_email(
        mail,
        "test@example.com",
        "Test Email",
        "<h1>Test</h1>",
        "Test",
        conn
    )
    print(result)
finally:
    put_conn(conn)
```

Run in Docker:
```bash
docker exec evalify-research-backend python test_email.py
```

### Support Resources

**Mailtrap Documentation**:
- https://help.mailtrap.io/

**Flask-Mail Documentation**:
- https://pythonhosted.org/Flask-Mail/

**SMTP Debugging**:
- Use `telnet` or `openssl s_client` for low-level testing
- Wireshark for packet inspection
- Postman for API testing

**Community Help**:
- Stack Overflow: [flask-mail] tag
- GitHub Issues: anthropics/evalify (if applicable)

---

## Summary

The Email Notification System in Evalify provides:

✅ **Automated welcome emails** on user registration
✅ **Beautiful, responsive HTML templates**
✅ **Complete database audit trail**
✅ **Robust error handling** (non-blocking)
✅ **Test-friendly** with Mailtrap.io
✅ **Production-ready** architecture
✅ **Extensible** for future email types

**Implementation Status**: ✅ **COMPLETE**

**Next Priority**: Email verification (security enhancement)

**Documentation Version**: 1.0
**Last Updated**: October 26, 2024
**Author**: Claude Code AI Assistant

---


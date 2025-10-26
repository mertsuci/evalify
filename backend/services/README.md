# Email Service API Documentation

## Overview

The `email_service.py` module provides a comprehensive email delivery system for the Evalify platform. It handles email sending, templating, database logging, and error handling.

## Module: `email_service.py`

### Functions

---

#### `send_email()`

Generic email sending function with database logging.

**Signature:**
```python
def send_email(
    mail_instance,                                           # Flask-Mail instance
    recipient: str,                                          # Email address
    subject: str,                                            # Subject line
    body_html: str,                                          # HTML body
    body_text: str,                                          # Plain text body
    conn: Optional[psycopg2.extensions.connection] = None,  # Database connection
    log_to_db: bool = True                                   # Enable database logging
) -> Dict[str, Any]:
```

**Parameters:**
- `mail_instance` (Mail): Flask-Mail instance from `app.py`
- `recipient` (str): Email address of the recipient
- `subject` (str): Email subject line
- `body_html` (str): HTML version of email body
- `body_text` (str): Plain text fallback version
- `conn` (psycopg2.connection, optional): Database connection for logging
- `log_to_db` (bool): Whether to log to database (default: True)

**Returns:**
```python
{
    'success': bool,           # True if sent, False if failed
    'message': str,            # Success/error message
    'email_id': Optional[int]  # Database ID (if logged)
}
```

**Example:**
```python
from services.email_service import send_email

result = send_email(
    mail_instance=mail,
    recipient="user@example.com",
    subject="Test Email",
    body_html="<h1>Hello</h1><p>This is a test.</p>",
    body_text="Hello\n\nThis is a test.",
    conn=conn,
    log_to_db=True
)

if result['success']:
    print(f"Email sent! ID: {result['email_id']}")
else:
    print(f"Failed: {result['message']}")
```

**Error Handling:**
- Never raises exceptions
- Returns failure dict with error message
- Logs errors to database if `conn` provided
- Logs errors to Python logger

---

#### `send_welcome_email()`

Send a welcome email to newly registered users with role-specific content.

**Signature:**
```python
def send_welcome_email(
    mail_instance,                                           # Flask-Mail instance
    user_data: Dict[str, Any],                              # User information
    conn: Optional[psycopg2.extensions.connection] = None   # Database connection
) -> Dict[str, Any]:
```

**Parameters:**
- `mail_instance` (Mail): Flask-Mail instance from `app.py`
- `user_data` (dict): Dictionary containing user information
  - `email` (str, required): User's email address
  - `first_name` (str, optional): User's first name (default: "User")
  - `last_name` (str, optional): User's last name (default: "")
  - `role` (str, optional): User role (default: "participant")
- `conn` (psycopg2.connection, optional): Database connection for logging

**Returns:**
Same as `send_email()` - dict with `success`, `message`, `email_id`

**Example:**
```python
from services.email_service import send_welcome_email

user_data = {
    'email': 'john.doe@example.com',
    'first_name': 'John',
    'last_name': 'Doe',
    'role': 'researcher'
}

result = send_welcome_email(
    mail_instance=mail,
    user_data=user_data,
    conn=conn
)
```

**Email Content:**
- **Subject**: "Welcome to Evalify - Your Account is Ready!"
- **HTML Template**:
  - Professional gradient header
  - Personalized greeting with user's full name
  - Role badge (color-coded)
  - Role-specific feature list (researcher, participant, reviewer, admin)
  - Call-to-action button linking to dashboard
  - Help/support section
  - Branded footer
- **Plain Text**: Full text version for accessibility

**Role-Specific Features:**

| Role | Features Shown |
|------|---------------|
| Researcher | Create studies, upload artifacts |
| Participant | Participate in evaluations, complete quizzes |
| Reviewer | Review evaluation quality |
| Admin | Manage system settings and users |
| All Roles | Track progress, access analytics, collaborate |

---

#### `get_email_history()`

Query email history from database for admin dashboards or debugging.

**Signature:**
```python
def get_email_history(
    conn: psycopg2.extensions.connection,  # Database connection
    recipient: Optional[str] = None,        # Filter by recipient
    status: Optional[str] = None,           # Filter by status
    limit: int = 100                        # Max records to return
) -> list:
```

**Parameters:**
- `conn` (psycopg2.connection, required): Database connection
- `recipient` (str, optional): Filter by recipient email address
- `status` (str, optional): Filter by status ('pending', 'sending', 'sent', 'failed')
- `limit` (int): Maximum number of records (default: 100)

**Returns:**
```python
[
    {
        'id': int,
        'recipient_email': str,
        'subject': str,
        'body_html': str,
        'body_text': str,
        'status': str,
        'attempts': int,
        'sent_at': datetime,
        'error_message': str,
        'created_at': datetime,
        'scheduled_for': datetime
    },
    ...
]
```

**Example:**
```python
from services.email_service import get_email_history

# Get all recent emails
recent_emails = get_email_history(conn, limit=50)

# Get emails for specific user
user_emails = get_email_history(
    conn,
    recipient="user@example.com",
    limit=20
)

# Get all failed emails
failed_emails = get_email_history(
    conn,
    status="failed",
    limit=100
)
```

---

### Internal Functions (Private)

These functions are used internally by the module and not intended for direct use.

#### `_log_email_to_queue()`

Log email attempt to database before sending.

**Signature:**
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

**Returns:** Email ID (int)

---

#### `_update_email_status()`

Update email status after sending attempt.

**Signature:**
```python
def _update_email_status(
    conn: psycopg2.extensions.connection,
    email_id: int,
    status: str,
    sent_at: Optional[datetime] = None,
    error_message: Optional[str] = None
):
```

**Returns:** None

---

## Usage in Flask Application

### Step 1: Initialize Flask-Mail

In `app.py`:

```python
from flask import Flask
from flask_mail import Mail

app = Flask(__name__)

# Configure Flask-Mail
app.config['MAIL_SERVER'] = os.environ.get('MAIL_SERVER')
app.config['MAIL_PORT'] = int(os.environ.get('MAIL_PORT'))
app.config['MAIL_USE_TLS'] = os.environ.get('MAIL_USE_TLS') == 'True'
app.config['MAIL_USERNAME'] = os.environ.get('MAIL_USERNAME')
app.config['MAIL_PASSWORD'] = os.environ.get('MAIL_PASSWORD')
app.config['MAIL_DEFAULT_SENDER'] = (
    os.environ.get('MAIL_DEFAULT_SENDER_NAME'),
    os.environ.get('MAIL_DEFAULT_SENDER')
)

mail = Mail(app)
```

### Step 2: Import Email Service

```python
from services.email_service import send_welcome_email
```

### Step 3: Use in Endpoints

```python
@app.route("/api/auth/register/", methods=["POST"])
def register():
    # ... user registration logic ...

    conn = get_conn()
    try:
        # Create user in database
        cur.execute("INSERT INTO users ...")
        user_id = cur.fetchone()[0]

        # Send welcome email
        user_data = {
            'email': email,
            'first_name': first_name,
            'last_name': last_name,
            'role': role
        }

        email_result = send_welcome_email(mail, user_data, conn)

        if email_result['success']:
            logging.info(f"Welcome email sent to {email}")
        else:
            logging.warning(f"Email failed: {email_result['message']}")

        return jsonify(user=...), 201

    finally:
        put_conn(conn)
```

---

## Database Schema

The email service interacts with the `email_queue` table:

```sql
CREATE TABLE evalify_schema.email_queue (
    id SERIAL PRIMARY KEY,
    recipient_email VARCHAR(255) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    body_html TEXT,
    body_text TEXT,
    status VARCHAR(20) DEFAULT 'pending',  -- pending/sending/sent/failed
    attempts INTEGER DEFAULT 0,
    sent_at TIMESTAMP,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    scheduled_for TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Status Lifecycle:**
```
pending → sending → sent
               └──→ failed (with error_message)
```

---

## Error Handling

All functions handle errors gracefully:

```python
try:
    result = send_welcome_email(mail, user_data, conn)
    if result['success']:
        # Email sent successfully
        email_id = result['email_id']
    else:
        # Email failed, but user registration can continue
        error_message = result['message']
        logging.warning(f"Email failed: {error_message}")
except Exception as e:
    # Unexpected error, log but don't fail the request
    logging.error(f"Email service error: {e}")
```

**Design Philosophy:**
- Email failures NEVER block critical operations (like user registration)
- All errors logged for debugging
- Database transaction integrity maintained
- Retry capability through `attempts` counter

---

## Configuration

Email service requires these environment variables in `.env`:

```env
MAIL_SERVER=sandbox.smtp.mailtrap.io
MAIL_PORT=2525
MAIL_USE_TLS=True
MAIL_USE_SSL=False
MAIL_USERNAME=your-username
MAIL_PASSWORD=your-password
MAIL_DEFAULT_SENDER=noreply@evalify.com
MAIL_DEFAULT_SENDER_NAME=Evalify Platform
```

---

## Testing

### Manual Testing

```python
# Test email sending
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

### Check Mailtrap Inbox

1. Go to https://mailtrap.io/inboxes
2. Login with your credentials
3. View emails in "My Inbox"
4. Check HTML rendering, spam score, validation

### Check Database Logs

```sql
-- View recent emails
SELECT recipient_email, subject, status, sent_at
FROM evalify_schema.email_queue
ORDER BY created_at DESC
LIMIT 10;

-- Count by status
SELECT status, COUNT(*)
FROM evalify_schema.email_queue
GROUP BY status;

-- Find errors
SELECT recipient_email, error_message
FROM evalify_schema.email_queue
WHERE status = 'failed';
```

---

## Future Enhancements

### Planned Features

1. **Additional Email Types**:
   - `send_password_reset_email()`
   - `send_study_invitation_email()`
   - `send_task_reminder_email()`
   - `send_evaluation_feedback_email()`

2. **Template System**:
   - Move HTML to separate template files
   - Use Jinja2 for templating
   - Support multiple languages

3. **Background Queue**:
   - Celery integration for async sending
   - Retry logic for failed emails
   - Scheduled email delivery

4. **Email Preferences**:
   - User opt-in/opt-out settings
   - Preference checking before sending

5. **Analytics**:
   - Open rate tracking
   - Click tracking
   - Delivery statistics

---

## Support

For issues or questions:
- Check `EMAIL_NOTIFICATION_SYSTEM.md` for comprehensive documentation
- Review Flask-Mail documentation: https://pythonhosted.org/Flask-Mail/
- Check Mailtrap help: https://help.mailtrap.io/

---

**Version**: 1.0
**Last Updated**: October 26, 2024
**Author**: Evalify Development Team

"""
Email Service Module for Evalify Platform
Handles email sending, templating, and database logging
"""

import logging
from datetime import datetime
from typing import Optional, Dict, Any
from flask_mail import Message
from flask import render_template_string
import psycopg2


# Configure logging
logger = logging.getLogger(__name__)


def send_email(
    mail_instance,
    recipient: str,
    subject: str,
    body_html: str,
    body_text: str,
    conn: Optional[psycopg2.extensions.connection] = None,
    log_to_db: bool = True
) -> Dict[str, Any]:
    """
    Send an email and optionally log to database.

    Args:
        mail_instance: Flask-Mail instance
        recipient: Email address of recipient
        subject: Email subject line
        body_html: HTML version of email body
        body_text: Plain text version of email body
        conn: Database connection for logging (optional)
        log_to_db: Whether to log email to database

    Returns:
        Dict with 'success' (bool), 'message' (str), and optional 'email_id' (int)
    """
    try:
        # Create message
        msg = Message(
            subject=subject,
            recipients=[recipient],
            body=body_text,
            html=body_html
        )

        # Log to database before sending (status: pending)
        email_id = None
        if log_to_db and conn:
            try:
                email_id = _log_email_to_queue(
                    conn=conn,
                    recipient=recipient,
                    subject=subject,
                    body_html=body_html,
                    body_text=body_text,
                    status='sending'
                )
            except Exception as e:
                logger.warning(f"Failed to log email to database: {e}")

        # Send email
        mail_instance.send(msg)

        # Update database log (status: sent)
        if log_to_db and conn and email_id:
            try:
                _update_email_status(
                    conn=conn,
                    email_id=email_id,
                    status='sent',
                    sent_at=datetime.now()
                )
            except Exception as e:
                logger.warning(f"Failed to update email status in database: {e}")

        logger.info(f"Email sent successfully to {recipient}")
        return {
            'success': True,
            'message': 'Email sent successfully',
            'email_id': email_id
        }

    except Exception as e:
        error_msg = f"Failed to send email to {recipient}: {str(e)}"
        logger.error(error_msg)

        # Update database log (status: failed)
        if log_to_db and conn and email_id:
            try:
                _update_email_status(
                    conn=conn,
                    email_id=email_id,
                    status='failed',
                    error_message=str(e)
                )
            except Exception as db_error:
                logger.warning(f"Failed to log email error to database: {db_error}")

        return {
            'success': False,
            'message': error_msg,
            'email_id': email_id
        }


def send_welcome_email(
    mail_instance,
    user_data: Dict[str, Any],
    conn: Optional[psycopg2.extensions.connection] = None
) -> Dict[str, Any]:
    """
    Send a welcome email to a newly registered user.

    Args:
        mail_instance: Flask-Mail instance
        user_data: Dictionary containing user information (email, first_name, last_name, role)
        conn: Database connection for logging (optional)

    Returns:
        Dict with 'success' (bool), 'message' (str), and optional 'email_id' (int)
    """
    email = user_data.get('email')
    first_name = user_data.get('first_name', 'User')
    last_name = user_data.get('last_name', '')
    role = user_data.get('role', 'participant')

    if not email:
        return {
            'success': False,
            'message': 'Email address is required'
        }

    # Email subject
    subject = "Welcome to Evalify - Your Account is Ready!"

    # HTML email body
    body_html = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
            body {{
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                line-height: 1.6;
                color: #333;
                max-width: 600px;
                margin: 0 auto;
                padding: 20px;
            }}
            .header {{
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                padding: 30px;
                text-align: center;
                border-radius: 10px 10px 0 0;
            }}
            .header h1 {{
                margin: 0;
                font-size: 28px;
            }}
            .content {{
                background: #f9f9f9;
                padding: 30px;
                border-radius: 0 0 10px 10px;
            }}
            .welcome-message {{
                background: white;
                padding: 20px;
                border-radius: 8px;
                margin-bottom: 20px;
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }}
            .role-badge {{
                display: inline-block;
                background: #667eea;
                color: white;
                padding: 5px 15px;
                border-radius: 20px;
                font-size: 14px;
                font-weight: bold;
                margin: 10px 0;
            }}
            .features {{
                background: white;
                padding: 20px;
                border-radius: 8px;
                margin-bottom: 20px;
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }}
            .features h3 {{
                color: #667eea;
                margin-top: 0;
            }}
            .features ul {{
                list-style: none;
                padding-left: 0;
            }}
            .features li {{
                padding: 8px 0;
                border-bottom: 1px solid #eee;
            }}
            .features li:before {{
                content: "✓ ";
                color: #667eea;
                font-weight: bold;
                margin-right: 10px;
            }}
            .cta-button {{
                display: inline-block;
                background: #667eea;
                color: white;
                padding: 12px 30px;
                text-decoration: none;
                border-radius: 5px;
                font-weight: bold;
                margin: 20px 0;
            }}
            .footer {{
                text-align: center;
                padding: 20px;
                color: #666;
                font-size: 14px;
            }}
        </style>
    </head>
    <body>
        <div class="header">
            <h1>🎉 Welcome to Evalify!</h1>
        </div>
        <div class="content">
            <div class="welcome-message">
                <h2>Hello {first_name} {last_name}!</h2>
                <p>Thank you for joining <strong>Evalify</strong>, the premier platform for conducting human-subject studies on software artifacts.</p>
                <p>Your account has been successfully created with the role:</p>
                <div class="role-badge">{role.upper()}</div>
            </div>

            <div class="features">
                <h3>What You Can Do:</h3>
                <ul>
                    {'<li>Create and manage research studies</li>' if role == 'researcher' else ''}
                    {'<li>Upload and organize software artifacts</li>' if role == 'researcher' else ''}
                    {'<li>Participate in evaluation tasks</li>' if role == 'participant' else ''}
                    {'<li>Complete competency assessments</li>' if role == 'participant' else ''}
                    {'<li>Review evaluation quality</li>' if role == 'reviewer' else ''}
                    {'<li>Manage system settings and users</li>' if role == 'admin' else ''}
                    <li>Track your progress and contributions</li>
                    <li>Access detailed analytics and reports</li>
                    <li>Collaborate with the research community</li>
                </ul>
            </div>

            <div class="welcome-message">
                <h3>Getting Started</h3>
                <p>Log in to your account to explore the platform and access your personalized dashboard.</p>
                <center>
                    <a href="http://localhost:3000/login" class="cta-button">Go to Dashboard</a>
                </center>
            </div>

            <div class="welcome-message">
                <p><strong>Need Help?</strong></p>
                <p>If you have any questions or need assistance, please don't hesitate to reach out to our support team.</p>
            </div>
        </div>
        <div class="footer">
            <p>This email was sent by Evalify Platform</p>
            <p>© 2024 Evalify - Research Study Evaluation Platform</p>
        </div>
    </body>
    </html>
    """

    # Plain text email body (fallback)
    body_text = f"""
Welcome to Evalify!

Hello {first_name} {last_name},

Thank you for joining Evalify, the premier platform for conducting human-subject studies on software artifacts.

Your account has been successfully created with the role: {role.upper()}

What You Can Do:
- {'Create and manage research studies' if role == 'researcher' else ''}
- {'Upload and organize software artifacts' if role == 'researcher' else ''}
- {'Participate in evaluation tasks' if role == 'participant' else ''}
- {'Complete competency assessments' if role == 'participant' else ''}
- {'Review evaluation quality' if role == 'reviewer' else ''}
- {'Manage system settings and users' if role == 'admin' else ''}
- Track your progress and contributions
- Access detailed analytics and reports
- Collaborate with the research community

Getting Started:
Log in to your account at http://localhost:3000/login to explore the platform.

Need Help?
If you have any questions, please reach out to our support team.

---
Evalify Platform
© 2024 Evalify - Research Study Evaluation Platform
    """

    # Send the email
    return send_email(
        mail_instance=mail_instance,
        recipient=email,
        subject=subject,
        body_html=body_html,
        body_text=body_text,
        conn=conn,
        log_to_db=True
    )


def _log_email_to_queue(
    conn: psycopg2.extensions.connection,
    recipient: str,
    subject: str,
    body_html: str,
    body_text: str,
    status: str = 'pending'
) -> int:
    """
    Log email to database queue.

    Args:
        conn: Database connection
        recipient: Email recipient
        subject: Email subject
        body_html: HTML body
        body_text: Plain text body
        status: Email status (pending, sending, sent, failed)

    Returns:
        int: Email ID from database
    """
    with conn.cursor() as cur:
        cur.execute("""
            INSERT INTO evalify_schema.email_queue
            (recipient_email, subject, body_html, body_text, status, created_at)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
        """, (recipient, subject, body_html, body_text, status, datetime.now()))
        email_id = cur.fetchone()[0]
        conn.commit()
        return email_id


def _update_email_status(
    conn: psycopg2.extensions.connection,
    email_id: int,
    status: str,
    sent_at: Optional[datetime] = None,
    error_message: Optional[str] = None
):
    """
    Update email status in database.

    Args:
        conn: Database connection
        email_id: Email ID from database
        status: New status (sent, failed)
        sent_at: Timestamp when email was sent
        error_message: Error message if failed
    """
    with conn.cursor() as cur:
        cur.execute("""
            UPDATE evalify_schema.email_queue
            SET status = %s,
                sent_at = %s,
                error_message = %s,
                attempts = attempts + 1
            WHERE id = %s
        """, (status, sent_at, error_message, email_id))
        conn.commit()


def get_email_history(
    conn: psycopg2.extensions.connection,
    recipient: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = 100
) -> list:
    """
    Get email history from database.

    Args:
        conn: Database connection
        recipient: Filter by recipient email (optional)
        status: Filter by status (optional)
        limit: Maximum number of records to return

    Returns:
        List of email records
    """
    with conn.cursor() as cur:
        query = "SELECT * FROM evalify_schema.email_queue WHERE 1=1"
        params = []

        if recipient:
            query += " AND recipient_email = %s"
            params.append(recipient)

        if status:
            query += " AND status = %s"
            params.append(status)

        query += " ORDER BY created_at DESC LIMIT %s"
        params.append(limit)

        cur.execute(query, tuple(params))
        columns = [desc[0] for desc in cur.description]
        results = []
        for row in cur.fetchall():
            results.append(dict(zip(columns, row)))

        return results


def send_password_reset_email(
    mail_instance,
    recipient: str,
    reset_token: str,
    frontend_url: str = "http://localhost:3000",
    conn: Optional[psycopg2.extensions.connection] = None,
    log_to_db: bool = True
) -> Dict[str, Any]:
    """
    Send password reset email with reset link.

    Args:
        mail_instance: Flask-Mail instance
        recipient: Email address of recipient
        reset_token: Password reset token
        frontend_url: Base URL of frontend application
        conn: Database connection for logging (optional)
        log_to_db: Whether to log email to database

    Returns:
        Dict with 'success' (bool), 'message' (str), and optional 'email_id' (int)
    """
    reset_link = f"{frontend_url}/confirm-reset?token={reset_token}"

    subject = "Password Reset Request - Evalify"

    body_html = f"""
    <html>
    <body>
        <h2>Password Reset Request</h2>
        <p>You have requested to reset your password for your Evalify account.</p>
        <p>Click the link below to reset your password:</p>
        <p><a href="{reset_link}">Reset Password</a></p>
        <p>This link will expire in 1 hour.</p>
        <p>If you did not request this password reset, please ignore this email.</p>
        <br>
        <p>Best regards,<br>Evalify Team</p>
    </body>
    </html>
    """

    body_text = f"""
    Password Reset Request

    You have requested to reset your password for your Evalify account.

    Click the link below to reset your password:
    {reset_link}

    This link will expire in 1 hour.

    If you did not request this password reset, please ignore this email.

    Best regards,
    Evalify Team
    """

    return send_email(
        mail_instance=mail_instance,
        recipient=recipient,
        subject=subject,
        body_html=body_html,
        body_text=body_text,
        conn=conn,
        log_to_db=log_to_db
    )


def send_study_invitation_email(
    mail_instance,
    recipient: str,
    study_data: Dict[str, Any],
    researcher_name: str,
    frontend_url: str = "http://localhost:3000",
    conn: Optional[psycopg2.extensions.connection] = None,
    log_to_db: bool = True
) -> Dict[str, Any]:
    """
    Send study invitation email to a participant.

    Args:
        mail_instance: Flask-Mail instance
        recipient: Email address of participant
        study_data: Dictionary containing study information (id, title, description)
        researcher_name: Name of the researcher inviting the participant
        frontend_url: Base URL of frontend application
        conn: Database connection for logging (optional)
        log_to_db: Whether to log email to database

    Returns:
        Dict with 'success' (bool), 'message' (str), and optional 'email_id' (int)
    """
    study_id = study_data.get('id')
    study_title = study_data.get('title', 'Untitled Study')
    study_description = study_data.get('description', 'No description provided')

    if not recipient:
        return {
            'success': False,
            'message': 'Recipient email is required'
        }

    subject = f"Study Invitation: {study_title}"

    body_html = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
            body {{
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                line-height: 1.6;
                color: #333;
                max-width: 600px;
                margin: 0 auto;
                padding: 20px;
                background-color: #f5f5f5;
            }}
            .container {{
                background: white;
                border-radius: 12px;
                overflow: hidden;
                box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            }}
            .header {{
                background: linear-gradient(135deg, #B0003A 0%, #8B0030 100%);
                color: white;
                padding: 30px;
                text-align: center;
            }}
            .header h1 {{
                margin: 0;
                font-size: 26px;
            }}
            .content {{
                padding: 30px;
            }}
            .invitation-box {{
                background: #f9f9f9;
                padding: 20px;
                border-radius: 8px;
                margin: 20px 0;
                border-left: 4px solid #B0003A;
            }}
            .study-title {{
                font-size: 20px;
                font-weight: bold;
                color: #B0003A;
                margin-bottom: 10px;
            }}
            .study-description {{
                color: #666;
                margin-bottom: 15px;
            }}
            .researcher-info {{
                font-size: 14px;
                color: #888;
                margin-top: 10px;
            }}
            .cta-button {{
                display: inline-block;
                background: #B0003A;
                color: white !important;
                padding: 14px 32px;
                text-decoration: none;
                border-radius: 6px;
                font-weight: bold;
                margin: 20px 0;
                text-align: center;
            }}
            .cta-button:hover {{
                background: #8B0030;
            }}
            .steps {{
                background: #f9f9f9;
                padding: 20px;
                border-radius: 8px;
                margin: 20px 0;
            }}
            .steps h3 {{
                color: #B0003A;
                margin-top: 0;
            }}
            .steps ol {{
                padding-left: 20px;
            }}
            .steps li {{
                padding: 8px 0;
            }}
            .footer {{
                text-align: center;
                padding: 20px;
                color: #666;
                font-size: 14px;
                background: #f9f9f9;
            }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>📋 You're Invited to a Research Study!</h1>
            </div>
            <div class="content">
                <p>Hello,</p>
                <p><strong>{researcher_name}</strong> has invited you to participate in a research study on the Evalify platform.</p>

                <div class="invitation-box">
                    <div class="study-title">{study_title}</div>
                    <div class="study-description">{study_description}</div>
                    <div class="researcher-info">Invited by: {researcher_name}</div>
                </div>

                <div class="steps">
                    <h3>Next Steps:</h3>
                    <ol>
                        <li><strong>Accept the invitation</strong> - Click the button below to get started</li>
                        <li><strong>Complete the pre-quiz</strong> - Demonstrate your competency</li>
                        <li><strong>Participate in evaluation tasks</strong> - Provide your valuable insights</li>
                    </ol>
                </div>

                <center>
                    <a href="{frontend_url}/participant/study-invitation?study_id={study_id}" class="cta-button">
                        Accept Invitation
                    </a>
                </center>

                <p style="margin-top: 30px; color: #666; font-size: 14px;">
                    <strong>Note:</strong> This invitation is specifically for you. Please log in to your Evalify account to accept the invitation and begin participation.
                </p>
            </div>
            <div class="footer">
                <p>This email was sent by Evalify Platform</p>
                <p>© 2024 Evalify - Research Study Evaluation Platform</p>
            </div>
        </div>
    </body>
    </html>
    """

    body_text = f"""
Study Invitation: {study_title}

Hello,

{researcher_name} has invited you to participate in a research study on the Evalify platform.

Study Details:
Title: {study_title}
Description: {study_description}
Invited by: {researcher_name}

Next Steps:
1. Accept the invitation - Visit {frontend_url}/participant/study-invitation?study_id={study_id}
2. Complete the pre-quiz - Demonstrate your competency
3. Participate in evaluation tasks - Provide your valuable insights

This invitation is specifically for you. Please log in to your Evalify account to accept the invitation and begin participation.

---
Evalify Platform
© 2024 Evalify - Research Study Evaluation Platform
    """

    return send_email(
        mail_instance=mail_instance,
        recipient=recipient,
        subject=subject,
        body_html=body_html,
        body_text=body_text,
        conn=conn,
        log_to_db=log_to_db
    )


def send_participant_approval_email(
    mail_instance,
    recipient: str,
    participant_name: str,
    study_title: str,
    study_id: int,
    frontend_url: str = "http://localhost:3000",
    conn: Optional[psycopg2.extensions.connection] = None,
    log_to_db: bool = True
) -> Dict[str, Any]:
    """
    Send email notification when participant is approved for a study.

    Args:
        mail_instance: Flask-Mail instance
        recipient: Participant's email address
        participant_name: Name of the participant
        study_title: Title of the study
        study_id: Study ID
        frontend_url: Frontend URL for links
        conn: Database connection for logging
        log_to_db: Whether to log email to database

    Returns:
        Dict with 'success', 'message', and optional 'email_id'
    """
    subject = f"You've been approved for '{study_title}' - Evalify"

    body_html = f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; background-color: #f5f5f5; margin: 0; padding: 0; }}
        .container {{ max-width: 600px; margin: 40px auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }}
        .header {{ background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 40px 30px; text-align: center; }}
        .header h1 {{ margin: 0; font-size: 28px; font-weight: 700; }}
        .content {{ padding: 40px 30px; }}
        .success-badge {{ display: inline-block; background: #10b981; color: white; padding: 8px 16px; border-radius: 20px; font-size: 14px; font-weight: 600; margin-bottom: 20px; }}
        .study-name {{ font-size: 20px; font-weight: 700; color: #667eea; margin: 20px 0; }}
        .message {{ font-size: 16px; color: #555; margin: 20px 0; line-height: 1.8; }}
        .cta-button {{ display: inline-block; background: #10b981; color: white; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; margin: 20px 0; transition: background 0.3s; }}
        .cta-button:hover {{ background: #059669; }}
        .next-steps {{ background: #f0f9ff; border-left: 4px solid #3b82f6; padding: 20px; margin: 20px 0; border-radius: 8px; }}
        .next-steps h3 {{ margin-top: 0; color: #1e40af; font-size: 16px; }}
        .next-steps ol {{ margin: 10px 0; padding-left: 20px; }}
        .next-steps li {{ margin: 8px 0; color: #555; }}
        .footer {{ background: #f9fafb; padding: 30px; text-align: center; font-size: 13px; color: #6b7280; border-top: 1px solid #e5e7eb; }}
        .footer a {{ color: #667eea; text-decoration: none; }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🎉 Congratulations!</h1>
        </div>
        <div class="content">
            <div class="success-badge">✓ APPROVED</div>
            <p class="message">Dear {participant_name},</p>
            <p class="message">
                Great news! The researcher has reviewed your quiz responses and approved your participation in the study:
            </p>
            <div class="study-name">"{study_title}"</div>

            <div class="next-steps">
                <h3>📋 Next Steps</h3>
                <ol>
                    <li>Click the button below to access the study</li>
                    <li>Click "Join Study" to activate your participation</li>
                    <li>Start completing the evaluation tasks</li>
                </ol>
            </div>

            <div style="text-align: center;">
                <a href="{frontend_url}/participant/home" class="cta-button">
                    Go to Study Dashboard →
                </a>
            </div>

            <p class="message" style="margin-top: 30px; font-size: 14px; color: #6b7280;">
                Thank you for your participation in this research study. Your contributions are valuable to advancing knowledge in this field.
            </p>
        </div>
        <div class="footer">
            <p><strong>Evalify Research Platform</strong></p>
            <p>This is an automated email. Please do not reply to this message.</p>
            <p>Questions? Contact the study researcher for assistance.</p>
        </div>
    </div>
</body>
</html>
"""

    body_text = f"""
CONGRATULATIONS - You've Been Approved!

Dear {participant_name},

Great news! The researcher has reviewed your quiz responses and approved your participation in the study:

"{study_title}"

NEXT STEPS:
1. Visit your participant dashboard: {frontend_url}/participant/home
2. Click "Join Study" to activate your participation
3. Start completing the evaluation tasks

Thank you for your participation in this research study. Your contributions are valuable to advancing knowledge in this field.

---
Evalify Research Platform
This is an automated email. Please do not reply to this message.
Questions? Contact the study researcher for assistance.
"""

    return send_email(
        mail_instance=mail_instance,
        recipient=recipient,
        subject=subject,
        body_html=body_html,
        body_text=body_text,
        conn=conn,
        log_to_db=log_to_db
    )


def send_participant_rejection_email(
    mail_instance,
    recipient: str,
    participant_name: str,
    study_title: str,
    rejection_reason: Optional[str] = None,
    frontend_url: str = "http://localhost:3000",
    conn: Optional[psycopg2.extensions.connection] = None,
    log_to_db: bool = True
) -> Dict[str, Any]:
    """
    Send email notification when participant is rejected from a study.

    Args:
        mail_instance: Flask-Mail instance
        recipient: Participant's email address
        participant_name: Name of the participant
        study_title: Title of the study
        rejection_reason: Optional reason for rejection
        frontend_url: Frontend URL for links
        conn: Database connection for logging
        log_to_db: Whether to log email to database

    Returns:
        Dict with 'success', 'message', and optional 'email_id'
    """
    subject = f"Application Update for '{study_title}' - Evalify"

    reason_html = ""
    reason_text = ""
    if rejection_reason:
        reason_html = f"""
            <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 16px; margin: 20px 0; border-radius: 8px;">
                <p style="margin: 0; color: #92400e;"><strong>Researcher's Note:</strong></p>
                <p style="margin: 8px 0 0 0; color: #92400e;">{rejection_reason}</p>
            </div>
        """
        reason_text = f"\n\nRESEARCHER'S NOTE:\n{rejection_reason}\n"

    body_html = f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; background-color: #f5f5f5; margin: 0; padding: 0; }}
        .container {{ max-width: 600px; margin: 40px auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }}
        .header {{ background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 40px 30px; text-align: center; }}
        .header h1 {{ margin: 0; font-size: 28px; font-weight: 700; }}
        .content {{ padding: 40px 30px; }}
        .study-name {{ font-size: 18px; font-weight: 700; color: #667eea; margin: 20px 0; }}
        .message {{ font-size: 16px; color: #555; margin: 20px 0; line-height: 1.8; }}
        .cta-button {{ display: inline-block; background: #667eea; color: white; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; margin: 20px 0; transition: background 0.3s; }}
        .cta-button:hover {{ background: #5568d3; }}
        .footer {{ background: #f9fafb; padding: 30px; text-align: center; font-size: 13px; color: #6b7280; border-top: 1px solid #e5e7eb; }}
        .footer a {{ color: #667eea; text-decoration: none; }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Application Status Update</h1>
        </div>
        <div class="content">
            <p class="message">Dear {participant_name},</p>
            <p class="message">
                Thank you for your interest in participating in the study:
            </p>
            <div class="study-name">"{study_title}"</div>

            <p class="message">
                After careful review, the researcher has decided not to proceed with your participation at this time.
                This decision may be based on study requirements, participant quota limits, or other research criteria.
            </p>

            {reason_html}

            <p class="message">
                We appreciate your time and effort in completing the screening quiz. We encourage you to explore other
                available studies on the Evalify platform that may be a better match.
            </p>

            <div style="text-align: center;">
                <a href="{frontend_url}/participant/home" class="cta-button">
                    Browse Other Studies →
                </a>
            </div>

            <p class="message" style="margin-top: 30px; font-size: 14px; color: #6b7280;">
                Thank you for your understanding and continued interest in research participation.
            </p>
        </div>
        <div class="footer">
            <p><strong>Evalify Research Platform</strong></p>
            <p>This is an automated email. Please do not reply to this message.</p>
            <p>Questions? Contact the study researcher for more information.</p>
        </div>
    </div>
</body>
</html>
"""

    body_text = f"""
Application Status Update

Dear {participant_name},

Thank you for your interest in participating in the study:

"{study_title}"

After careful review, the researcher has decided not to proceed with your participation at this time.
This decision may be based on study requirements, participant quota limits, or other research criteria.
{reason_text}
We appreciate your time and effort in completing the screening quiz. We encourage you to explore other
available studies on the Evalify platform that may be a better match.

Browse other studies: {frontend_url}/participant/home

Thank you for your understanding and continued interest in research participation.

---
Evalify Research Platform
This is an automated email. Please do not reply to this message.
Questions? Contact the study researcher for more information.
"""

    return send_email(
        mail_instance=mail_instance,
        recipient=recipient,
        subject=subject,
        body_html=body_html,
        body_text=body_text,
        conn=conn,
        log_to_db=log_to_db
    )

# Gmail SMTP Configuration Summary

## ✅ Configuration Complete

Your Evalify platform is now configured to send **real emails** using Gmail SMTP!

---

## 📧 Current Email Configuration

### Gmail SMTP Details

```env
MAIL_SERVER=smtp.gmail.com
MAIL_PORT=587
MAIL_USE_TLS=True
MAIL_USE_SSL=False
MAIL_USERNAME=evalifymail@gmail.com
MAIL_PASSWORD=REDACTED
MAIL_DEFAULT_SENDER=evalifymail@gmail.com
MAIL_DEFAULT_SENDER_NAME=Evalify Platform
```

### Account Details
- **Email**: evalifymail@gmail.com
- **Password Type**: Gmail App Password (16 characters)
- **Daily Limit**: 500 emails per day (free Gmail account)
- **Status**: ✅ Production-ready

---

## 📝 Files Modified

### 1. `.env` - Environment Configuration
**Status**: ✅ Updated

**Changes**:
- Switched from Mailtrap to Gmail SMTP
- Updated MAIL_SERVER to `smtp.gmail.com`
- Updated MAIL_PORT to `587`
- Updated credentials to Gmail account

**Location**: `S1-T7-IGroup-Evalify/.env`

### 2. `EMAIL_NOTIFICATION_SYSTEM.md` - Comprehensive Documentation
**Status**: ✅ Updated

**Changes**:
- Updated overview to mention Gmail SMTP
- Updated architecture diagram (Gmail instead of Mailtrap)
- Updated configuration examples
- Updated security notes for Gmail

**Location**: `S1-T7-IGroup-Evalify/EMAIL_NOTIFICATION_SYSTEM.md`

### 3. `README.md` - Project README
**Status**: ✅ Updated

**Changes**:
- Updated prerequisites (Gmail instead of Mailtrap)
- Updated quick start guide with Gmail config
- Updated email testing instructions (use real email addresses)
- Added Gmail limitations section

**Location**: `S1-T7-IGroup-Evalify/README.md`

### 4. `claude.md` - Developer Context
**Status**: ✅ Updated

**Changes**:
- Updated email notification system description
- Updated environment variables section
- Updated API endpoints documentation
- Added Gmail limitations

**Location**: `claude.md`

---

## 🚀 What Works Now

### User Registration Flow

1. **User registers** on frontend or via API
2. **Backend creates** user account in database
3. **Email service automatically sends** welcome email via Gmail SMTP
4. **User receives** real email in their inbox (Gmail, Outlook, Yahoo, etc.)
5. **Database logs** email attempt in `email_queue` table

### Email Features

✅ **Automated Welcome Emails** - Sent on registration
✅ **Beautiful HTML Templates** - Professional design with gradients
✅ **Role-Specific Content** - Different content for researcher, participant, reviewer, admin
✅ **Database Logging** - Complete audit trail
✅ **Error Handling** - Non-blocking (registration succeeds even if email fails)
✅ **Real Email Delivery** - Sends to actual user email addresses

---

## ⚠️ Important Notes

### Gmail Limitations

1. **Daily Limit**: 500 emails per day
   - Counter resets at midnight Pacific Time
   - Exceeding limit results in "Daily sending quota exceeded" error
   - For higher volume, consider SendGrid or AWS SES

2. **Spam Folder**: First emails may go to spam
   - Ask recipients to mark as "Not Spam"
   - Gmail reputation improves over time
   - Use consistent sender name and address

3. **Security**:
   - Password is Gmail App Password (not regular password)
   - Requires 2-Factor Authentication enabled
   - Can revoke password at https://myaccount.google.com/apppasswords
   - Never share password publicly

4. **Best Practices**:
   - Monitor daily email count
   - Don't spam users with unnecessary emails
   - Implement user email preferences (future enhancement)
   - Consider rate limiting for bulk operations

---

## 🧪 Testing Instructions

### Test 1: Register with Your Email

```bash
curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{
    "first_name": "Your",
    "last_name": "Name",
    "email": "YOUR-ACTUAL-EMAIL@gmail.com",
    "password": "TestPass123",
    "confirm_password": "TestPass123",
    "role": "researcher"
  }'
```

⚠️ **Important**: Use your REAL email address!

### Test 2: Check Your Inbox

1. Check your email inbox
2. Look for email from "Evalify Platform <evalifymail@gmail.com>"
3. Subject: "Welcome to Evalify - Your Account is Ready!"
4. If not in inbox, check spam/junk folder

### Test 3: Verify Backend Logs

```bash
docker-compose logs backend | grep -i email

# Expected output:
INFO:root:Welcome email sent to your-email@example.com
```

### Test 4: Check Database

```bash
docker exec -it evalify-research-database psql -U evalify_admin -d evalify_research_database

SELECT recipient_email, subject, status, sent_at
FROM evalify_schema.email_queue
ORDER BY created_at DESC
LIMIT 5;

# Expected status: 'sent'
```

---

## 🔧 Troubleshooting

### Issue: "Username and Password not accepted"

**Error**:
```
(535, b'5.7.8 Username and Password not accepted')
```

**Solution**:
1. Verify 2FA is enabled on evalifymail@gmail.com
2. Verify app password is correct: `REDACTED`
3. Restart backend: `docker-compose restart backend`
4. If still failing, regenerate app password

### Issue: "Daily sending quota exceeded"

**Error**:
```
(550, b'5.4.5 Daily sending quota exceeded')
```

**Solution**:
- Wait 24 hours for quota reset
- Quota resets at midnight Pacific Time
- For production: Switch to SendGrid or AWS SES

### Issue: Email goes to spam

**Solution**:
1. Ask recipients to mark as "Not Spam"
2. First emails often go to spam (normal)
3. Reputation improves with consistent sending
4. Use consistent sender name and address

### Issue: Slow email delivery

**Gmail SMTP can take 5-30 seconds per email**

**Solution**:
- This is normal for Gmail SMTP
- For faster delivery: Implement Celery background queue (future)
- For instant delivery: Use SendGrid (faster infrastructure)

---

## 📊 Monitoring Email Usage

### Check Email Queue

```sql
-- Total emails sent today
SELECT COUNT(*)
FROM evalify_schema.email_queue
WHERE sent_at > CURRENT_DATE;

-- Failed emails
SELECT recipient_email, error_message
FROM evalify_schema.email_queue
WHERE status = 'failed'
ORDER BY created_at DESC;

-- Email statistics
SELECT
    status,
    COUNT(*) as count,
    DATE(created_at) as date
FROM evalify_schema.email_queue
GROUP BY status, DATE(created_at)
ORDER BY date DESC;
```

### Monitor Daily Quota

Keep track of emails sent per day to avoid exceeding 500 limit:

```sql
SELECT DATE(created_at) as date, COUNT(*) as emails_sent
FROM evalify_schema.email_queue
WHERE status = 'sent'
GROUP BY DATE(created_at)
ORDER BY date DESC
LIMIT 7;
```

---

## 🚀 Scaling Beyond Gmail

When you need more than 500 emails/day:

### Option 1: SendGrid (Recommended)

```env
MAIL_SERVER=smtp.sendgrid.net
MAIL_PORT=587
MAIL_USE_TLS=True
MAIL_USERNAME=apikey
MAIL_PASSWORD=your-sendgrid-api-key
MAIL_DEFAULT_SENDER=verified@yourdomain.com
```

**Benefits**:
- 100 emails/day FREE
- 40,000 emails/month on paid plans
- Better deliverability (99%+)
- Email analytics (open rates, click rates)
- No daily limits (on paid plans)

**Setup**: https://sendgrid.com/

### Option 2: AWS SES

```env
MAIL_SERVER=email-smtp.us-east-1.amazonaws.com
MAIL_PORT=587
MAIL_USERNAME=your-aws-smtp-username
MAIL_PASSWORD=your-aws-smtp-password
```

**Benefits**:
- $0.10 per 1,000 emails
- Virtually unlimited sending
- High deliverability
- Requires AWS account

**Setup**: https://aws.amazon.com/ses/

---

## 📈 Next Steps

### Immediate (Working Now)
- ✅ Users receive welcome emails on registration
- ✅ Emails logged in database
- ✅ Production-ready with Gmail

### Short Term (Future Enhancements)
1. **Email Verification** - Require users to verify email
2. **Password Reset Emails** - Send reset links
3. **Study Invitation Emails** - Invite participants to studies
4. **Email Templates Directory** - Move HTML to separate files

### Long Term (Scalability)
1. **Celery Background Queue** - Async email sending
2. **SendGrid Migration** - Better deliverability, higher limits
3. **Email Analytics** - Track open/click rates
4. **Email Preferences** - User opt-in/opt-out settings

---

## 🔐 Security Checklist

- [x] App Password used (not regular password)
- [x] 2-Factor Authentication enabled on Gmail
- [x] Password stored in `.env` (not in code)
- [x] `.env` in `.gitignore` (not committed to Git)
- [x] Can revoke app password anytime
- [x] Daily sending limit prevents abuse

---

## 📞 Support

### Documentation
- **Comprehensive Guide**: `EMAIL_NOTIFICATION_SYSTEM.md`
- **API Documentation**: `backend/services/README.md`
- **Project README**: `README.md`
- **Developer Context**: `claude.md`

### Resources
- Gmail App Passwords: https://myaccount.google.com/apppasswords
- Flask-Mail Docs: https://pythonhosted.org/Flask-Mail/
- Gmail SMTP Settings: https://support.google.com/mail/answer/7126229

---

## ✅ Summary

**Configuration Status**: ✅ **COMPLETE AND PRODUCTION-READY**

**What You Can Do**:
1. ✅ Users register and receive welcome emails automatically
2. ✅ Emails sent to real user email addresses
3. ✅ Beautiful HTML templates with role-specific content
4. ✅ Complete database logging and audit trail
5. ✅ Monitor email delivery with SQL queries
6. ✅ 500 emails per day capacity

**Your Evalify platform is now live with email notifications!** 🎉

---

**Last Updated**: October 26, 2024
**Configuration**: Gmail SMTP (evalifymail@gmail.com)
**Status**: Production-Ready ✅

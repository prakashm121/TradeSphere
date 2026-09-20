import json
import urllib.request
from pydantic import EmailStr
from app.core.config import settings

async def send_verification_email(email: EmailStr, token: str):
    verification_link = f"{settings.VERIFICATION_BASE_URL.rstrip('/')}/auth/verify?token={token}"
    
    # Mock mode
    if settings.MOCK_EMAIL:
        print(f"Mock Email: Verification link for {email} is {verification_link}")
        return

    if not all([settings.MAIL_PASSWORD, settings.MAIL_FROM]):
        raise ValueError("Email settings are incomplete. Configure MAIL_PASSWORD and MAIL_FROM.")

    # Use Resend's HTTP API directly to bypass Railway's SMTP block
    url = "https://api.resend.com/emails"
    headers = {
        "Authorization": f"Bearer {settings.MAIL_PASSWORD}",
        "Content-Type": "application/json"
    }
    data = {
        "from": settings.MAIL_FROM,
        "to": [email],
        "subject": "Verify your TradeSphere account",
        "html": f"<p>Click the link to verify your account: <a href='{verification_link}'>{verification_link}</a></p>"
    }
    
    req = urllib.request.Request(url, data=json.dumps(data).encode('utf-8'), headers=headers, method='POST')
    try:
        with urllib.request.urlopen(req) as response:
            res = response.read()
            print("Email sent successfully via Resend HTTP API:", res)
    except Exception as e:
        print("Failed to send email via HTTP API:", e)
        raise e
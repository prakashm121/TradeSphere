import json
import logging
import secrets
import urllib.request
from datetime import timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import verify_password, get_password_hash, create_access_token, verify_token
from app.core.config import settings
from app.models.user import User
from app.schemas.auth import UserRegister, UserLogin, GoogleAuthRequest, Token, UserResponse

router = APIRouter(prefix="/auth", tags=["authentication"])
logger = logging.getLogger(__name__)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/token")


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    """Get the current authenticated user from JWT token."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    payload = verify_token(token)
    if payload is None:
        raise credentials_exception
    
    email: str = payload.get("sub")
    if email is None:
        raise credentials_exception
    
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        raise credentials_exception
    
    # Auto-verify any legacy unverified user
    if not user.is_verified:
        user.is_verified = True
        db.commit()
    
    return user


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
def register(
    user_data: UserRegister,
    db: Session = Depends(get_db)
):
    """Register a new user directly without requiring email verification link."""
    email = user_data.email.strip().lower()
    password = user_data.password.strip()
    
    if not email or not password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email and password required"
        )
    
    # Check if user already exists
    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    # Hash password with Argon2
    hashed_password = get_password_hash(password)
    
    # Create new user - immediately verified
    new_user = User(
        email=email,
        password=hashed_password,
        balance=50000.0,
        margin_held=0.0,
        is_verified=True,
        verification_token=None
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    # Generate access token so user is logged in immediately
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": new_user.email, "user_id": new_user.user_id},
        expires_delta=access_token_expires
    )
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": new_user
    }


@router.get("/verify")
def verify_email(token: Optional[str] = None, db: Session = Depends(get_db)):
    """Keep verify endpoint as safe fallback."""
    if token:
        user = db.query(User).filter(User.verification_token == token).first()
        if user:
            user.is_verified = True
            user.verification_token = None
            db.commit()
    return {"message": "Email successfully verified"}


@router.post("/login", response_model=Token)
def login(user_data: UserLogin, db: Session = Depends(get_db)):
    """Login and get access token (JSON body)."""
    email = user_data.email.strip().lower()
    password = user_data.password.strip()
    
    if not email or not password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email and password required"
        )
    
    # Get user from database
    user = db.query(User).filter(User.email == email).first()
    
    if not user or not verify_password(password, user.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # Auto-verify if user was unverified
    if not user.is_verified:
        user.is_verified = True
        db.commit()

    # Create access token
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.email, "user_id": user.user_id},
        expires_delta=access_token_expires
    )
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


@router.post("/token", response_model=Token)
def login_oauth2(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    """Login and get access token (OAuth2 form data)."""
    email = form_data.username.strip().lower()
    password = form_data.password.strip()
    
    if not email or not password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email and password required"
        )
    
    user = db.query(User).filter(User.email == email).first()
    
    if not user or not verify_password(password, user.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
        
    if not user.is_verified:
        user.is_verified = True
        db.commit()
    
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.email, "user_id": user.user_id},
        expires_delta=access_token_expires
    )
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


@router.post("/google", response_model=Token)
def google_auth(payload: GoogleAuthRequest, db: Session = Depends(get_db)):
    """
    Sign in or register with Google via Supabase OAuth.
    Validates user credentials and synchronizes account in PostgreSQL.
    """
    resolved_email: Optional[str] = None

    if not payload.access_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google OAuth access token is required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Verify token with Supabase Auth endpoint (fail closed)
    if settings.SUPABASE_URL and settings.SUPABASE_KEY:
        try:
            url = f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/user"
            req = urllib.request.Request(
                url,
                headers={
                    "apikey": settings.SUPABASE_KEY,
                    "Authorization": f"Bearer {payload.access_token}"
                }
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                if resp.status == 200:
                    sb_user = json.loads(resp.read().decode())
                    resolved_email = sb_user.get("email")
        except Exception as exc:
            logger.error("Supabase Auth API validation failed: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired Google OAuth session",
                headers={"WWW-Authenticate": "Bearer"},
            )
    else:
        logger.error("Supabase configuration missing on server")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Authentication provider is not properly configured on server"
        )

    if not resolved_email:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not verify identity from authentication provider",
            headers={"WWW-Authenticate": "Bearer"},
        )

    clean_email = resolved_email.strip().lower()

    # Find or create user in PostgreSQL
    user = db.query(User).filter(User.email == clean_email).first()
    if not user:
        random_password = secrets.token_urlsafe(32)
        user = User(
            email=clean_email,
            password=get_password_hash(random_password),
            balance=50000.0,
            margin_held=0.0,
            is_verified=True,
            verification_token=None
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        logger.info("Created new user via Google Sign-In in PostgreSQL: %s", clean_email)
    else:
        if not user.is_verified:
            user.is_verified = True
            db.commit()
        logger.info("Existing user logged in via Google Sign-In: %s", clean_email)

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.email, "user_id": user.user_id},
        expires_delta=access_token_expires
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


@router.get("/me", response_model=UserResponse)
def get_current_user_info(current_user: User = Depends(get_current_user)):
    """Get current user information."""
    return current_user

"""
Authentication service for user management, password hashing, and JWT tokens.
"""

import os
import sqlite3
from datetime import datetime, timedelta
from typing import Optional
import bcrypt
from jose import JWTError, jwt
from fastapi import HTTPException, status

from database import get_db
from schemas.auth import UserCreate, UserLogin, UserResponse, TokenPayload

# JWT configuration
_raw_secret = os.getenv("JWT_SECRET_KEY")
_is_production = os.getenv("ENVIRONMENT", "development").lower() in ("production", "prod")
if not _raw_secret:
    if _is_production:
        raise RuntimeError(
            "JWT_SECRET_KEY environment variable is not set. "
            "Set a strong random secret before starting in production."
        )
    import warnings
    warnings.warn(
        "JWT_SECRET_KEY is not set — using insecure default. "
        "Set JWT_SECRET_KEY before deploying to production.",
        stacklevel=1,
    )
SECRET_KEY = _raw_secret or "dev-only-insecure-default-change-before-production"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24 hours


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain password against a hashed password."""
    # Bcrypt has a 72-byte limit, truncate if necessary
    password_bytes = plain_password.encode('utf-8')[:72]
    hashed_bytes = hashed_password.encode('utf-8') if isinstance(hashed_password, str) else hashed_password
    return bcrypt.checkpw(password_bytes, hashed_bytes)


def get_password_hash(password: str) -> str:
    """Hash a plain password."""
    # Bcrypt has a 72-byte limit, truncate if necessary
    password_bytes = password.encode('utf-8')[:72]
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password_bytes, salt)
    return hashed.decode('utf-8')


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Create a JWT access token."""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def decode_access_token(token: str) -> Optional[TokenPayload]:
    """Decode and validate a JWT access token."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if user_id is None:
            return None
        return TokenPayload(sub=int(user_id), exp=payload.get("exp"))
    except JWTError:
        return None


class AuthService:
    """Service for authentication operations."""
    
    def create_user(self, user_data: UserCreate) -> UserResponse:
        """Create a new user with hashed password."""
        hashed_password = get_password_hash(user_data.password)
        
        with get_db() as conn:
            cursor = conn.cursor()
            try:
                cursor.execute(
                    """
                    INSERT INTO users (email, username, hashed_password, is_active)
                    VALUES (?, ?, ?, ?)
                    """,
                    (user_data.email, user_data.username, hashed_password, True)
                )
                conn.commit()
                user_id = cursor.lastrowid
                
                # Fetch created user
                cursor.execute(
                    "SELECT id, email, username, is_active, created_at FROM users WHERE id = ?",
                    (user_id,)
                )
                row = cursor.fetchone()
                return UserResponse(
                    id=row["id"],
                    email=row["email"],
                    username=row["username"],
                    is_active=row["is_active"],
                    created_at=datetime.fromisoformat(row["created_at"])
                )
            except sqlite3.IntegrityError as e:
                error_msg = str(e).lower()
                if "email" in error_msg:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Email already registered"
                    )
                elif "username" in error_msg:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Username already taken"
                    )
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="User already exists"
                )
    
    def authenticate_user(self, login_data: UserLogin) -> UserResponse:
        """Authenticate a user by email and password."""
        with get_db() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT id, email, username, hashed_password, is_active, created_at FROM users WHERE email = ?",
                (login_data.email,)
            )
            row = cursor.fetchone()
            
            if not row:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="No account found with this email address. Please register first.",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            
            if not verify_password(login_data.password, row["hashed_password"]):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Incorrect password. Please try again.",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            
            if not row["is_active"]:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Your account has been disabled. Please contact support."
                )
            
            return UserResponse(
                id=row["id"],
                email=row["email"],
                username=row["username"],
                is_active=row["is_active"],
                created_at=datetime.fromisoformat(row["created_at"])
            )
    
    def get_user_by_id(self, user_id: int) -> Optional[UserResponse]:
        """Get a user by ID."""
        with get_db() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT id, email, username, is_active, created_at FROM users WHERE id = ?",
                (user_id,)
            )
            row = cursor.fetchone()
            
            if not row:
                return None
            
            return UserResponse(
                id=row["id"],
                email=row["email"],
                username=row["username"],
                is_active=row["is_active"],
                created_at=datetime.fromisoformat(row["created_at"])
            )


# Singleton instance
_auth_service: Optional[AuthService] = None


def get_auth_service() -> AuthService:
    """Get or create the auth service singleton."""
    global _auth_service
    if _auth_service is None:
        _auth_service = AuthService()
    return _auth_service

from pydantic import BaseModel, EmailStr, Field
from typing import Optional


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class GoogleAuthRequest(BaseModel):
    email: Optional[EmailStr] = None
    access_token: Optional[str] = None
    id_token: Optional[str] = None


class UserResponse(BaseModel):
    user_id: int
    email: str
    is_verified: bool
    balance: float
    
    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: Optional[UserResponse] = None


class TokenData(BaseModel):
    email: Optional[str] = None
    user_id: Optional[int] = None

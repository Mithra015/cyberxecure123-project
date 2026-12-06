"""Administrator user management."""

from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.api.deps import AdminUser, AnalystUser, DbSession
from app.core.security import hash_password, validate_password_policy
from app.models import User
from app.schemas.auth import EmailAddress, UserOut

router = APIRouter(prefix="/users", tags=["Users"])


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]+$")
    email: EmailAddress
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=72)
    role: Literal["admin", "analyst", "viewer"] = "viewer"


class RoleUpdate(BaseModel):
    role: Literal["admin", "analyst", "viewer"]


class ActiveUpdate(BaseModel):
    is_active: bool


@router.get("", response_model=list[UserOut])
def list_users(db: DbSession, _user: AnalystUser) -> list[User]:
    return list(db.scalars(select(User).order_by(User.full_name)).all())


@router.post("", response_model=UserOut, status_code=201)
def create_user(payload: UserCreate, db: DbSession, _admin: AdminUser) -> User:
    try:
        validate_password_policy(payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    user = User(
        username=payload.username.lower(),
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        role=payload.role,
        password_hash=hash_password(payload.password),
        is_active=True,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Username or email already exists.") from exc
    db.refresh(user)
    return user


@router.patch("/{user_id}/role", response_model=UserOut)
def update_role(
    user_id: int, payload: RoleUpdate, db: DbSession, admin: AdminUser
) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.id == admin.id and payload.role != "admin":
        raise HTTPException(status_code=400, detail="You cannot demote your own account.")
    if user.role == "admin" and payload.role != "admin":
        admin_count = db.scalar(
            select(func.count(User.id)).where(User.role == "admin", User.is_active.is_(True))
        )
        if int(admin_count or 0) <= 1:
            raise HTTPException(status_code=400, detail="At least one active administrator is required.")
    user.role = payload.role
    db.commit()
    db.refresh(user)
    return user


@router.patch("/{user_id}/active", response_model=UserOut)
def update_active(
    user_id: int, payload: ActiveUpdate, db: DbSession, admin: AdminUser
) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.id == admin.id and not payload.is_active:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own account.")
    user.is_active = payload.is_active
    db.commit()
    db.refresh(user)
    return user

from typing import Annotated

from core.db import get_session
from fastapi import APIRouter, Body, Cookie, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from features import structures

from .models import (
    OPEN_SIGNUP,
    REQUEST_SIGNUP,
    AccountRequest,
    Approval,
    Credentials,
    PasswordChange,
    Registration,
    User,
    UserOut,
)
from .passwords import DUMMY_HASH, hash_password, verify_password
from .sessions import (
    COOKIE,
    close_other_sessions,
    close_session,
    current_user,
    open_session,
    team_member,
)

router = APIRouter(prefix="/api/auth")
Db = Annotated[Session, Depends(get_session)]
Team = Annotated[User, Depends(team_member)]
PENDING_MESSAGE = "Votre demande est en attente de validation par l’équipe."


@router.post("/register", status_code=201)
def register(form: Registration, db: Db, request: Request, response: Response):
    if form.space not in OPEN_SIGNUP | REQUEST_SIGNUP:
        raise HTTPException(403, "Les comptes de cet espace sont créés par l’équipe.")
    pending = form.space in REQUEST_SIGNUP
    user = User(
        email=form.email.lower(),
        name=form.name.strip(),
        role=form.space,
        password_hash=hash_password(form.password),
        status="pending" if pending else "active",
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "Un compte existe déjà avec cette adresse.")
    if pending:
        response.status_code = 202
        return {"pending": True, "detail": PENDING_MESSAGE}
    open_session(db, user, request, response)
    return UserOut.model_validate(user)


@router.post("/login")
def login(form: Credentials, db: Db, request: Request, response: Response):
    user = db.scalars(select(User).where(User.email == form.email.lower())).first()
    valid = verify_password(form.password, user.password_hash if user else DUMMY_HASH)
    # Same message for every failure, so the form does not reveal who has an account.
    if not (user and valid and user.role == form.space):
        raise HTTPException(401, "Adresse ou mot de passe incorrect pour cet espace.")
    if user.status != "active":
        raise HTTPException(403, PENDING_MESSAGE)
    open_session(db, user, request, response)
    return UserOut.model_validate(user)


@router.post("/logout", status_code=204)
def logout(
    db: Db,
    response: Response,
    token: Annotated[str | None, Cookie(alias=COOKIE)] = None,
):
    close_session(db, token, response)


@router.post("/password", status_code=204)
def change_password(
    form: PasswordChange,
    db: Db,
    user: Annotated[User, Depends(current_user)],
    token: Annotated[str | None, Cookie(alias=COOKIE)] = None,
):
    """Any signed-in account changes its own password; its other sessions are closed."""
    if not verify_password(form.password, user.password_hash):
        raise HTTPException(403, "Le mot de passe actuel n’est pas le bon.")
    if form.new_password == form.password:
        raise HTTPException(422, "Choisissez un mot de passe différent de l’actuel.")
    user.password_hash = hash_password(form.new_password)
    close_other_sessions(db, user, token)
    db.commit()


@router.get("/me")
def me(user: Annotated[User, Depends(current_user)]) -> UserOut:
    return UserOut.model_validate(user)


@router.get("/requests")
def list_requests(db: Db, _: Team) -> list[AccountRequest]:
    query = select(User).where(User.status == "pending").order_by(User.created_at)
    return [
        AccountRequest.model_validate(user).model_copy(
            update={"structure": structures.find(user.structure, user.name)}
        )
        for user in db.scalars(query)
    ]


@router.get("/structures")
def list_structures(_: Team) -> list[dict]:
    """The structures an association account can be linked to."""
    return [{"id": s["id"], "name": s["name"]} for s in structures.all_structures()]


def _pending(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if not user or user.status != "pending":
        raise HTTPException(404, "Demande introuvable.")
    return user


def _structure(choice: Approval) -> str:
    """An association is linked to a structure the team picks, or creates for it."""
    if choice.new_structure and choice.new_structure.strip():
        return structures.add(choice.new_structure)["id"]
    if structures.get(choice.structure):
        return choice.structure  # type: ignore[return-value]
    raise HTTPException(422, "Choisissez la structure de cette association.")


@router.post("/requests/{user_id}/approve")
def approve_request(
    user_id: int,
    db: Db,
    _: Team,
    choice: Annotated[Approval, Body()] = Approval(),  # noqa: B008
) -> UserOut:
    user = _pending(db, user_id)
    if user.role == "partenaires":
        user.structure = _structure(choice)
    user.status = "active"
    db.commit()
    return UserOut.model_validate(user)


@router.delete("/requests/{user_id}", status_code=204)
def reject_request(user_id: int, db: Db, _: Team):
    db.delete(_pending(db, user_id))
    db.commit()

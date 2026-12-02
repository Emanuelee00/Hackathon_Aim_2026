"""Gives an account a new password from the command line (the webmaster, when someone has forgotten theirs).

Nobody can read a password: only its hash is kept. The account's sessions are all closed; the person signs in with
the new password and can change it in « Mot de passe », next to « Se déconnecter ».

Usage: PYTHONPATH=backend uv run python -m features.accounts.reset_password EMAIL
"""

import sys
from getpass import getpass

from core.db import engine, migrate
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import User
from .passwords import hash_password
from .sessions import close_other_sessions


def main(email: str) -> None:
    migrate()
    with Session(engine) as db:
        user = db.scalars(
            select(User).where(User.email == email.strip().lower())
        ).first()
        if not user:
            sys.exit(f"Aucun compte pour {email}.")
        password = getpass(
            f"Nouveau mot de passe pour {user.name} (8 caractères minimum) : "
        )
        if len(password) < 8:
            sys.exit("Mot de passe trop court.")
        user.password_hash = hash_password(password)
        close_other_sessions(db, user, None)
        who = f"{user.name} ({user.role})"
        db.commit()
    print(f"Nouveau mot de passe enregistré pour {who} ; ses sessions sont fermées.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])

import argparse
import re
import warnings
from getpass import GetPassWarning, getpass

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.database import SessionLocal
from app.models import User
from app.security import USER_ROLES, password_hash


def main() -> None:
    parser = argparse.ArgumentParser(description="Créer un compte de la plateforme IoT.")
    parser.add_argument("email", help="Adresse e-mail du compte")
    parser.add_argument("--role", choices=USER_ROLES, default="user")
    args = parser.parse_args()

    email = args.email.strip()
    if len(email) > 255 or not re.fullmatch(r"[^@\s]+@[^@\s]+", email):
        parser.error("Saisissez une adresse e-mail valide de 255 caractères maximum.")

    with SessionLocal() as db:
        if db.scalar(select(User.id).where(User.email == email)) is not None:
            raise SystemExit("Un compte utilise déjà cette adresse e-mail.")

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", GetPassWarning)
            password = getpass("Mot de passe : ")
            if not 1 <= len(password) <= 1024:
                parser.error("Le mot de passe doit contenir entre 1 et 1 024 caractères.")
            confirmation = getpass("Confirmer le mot de passe : ")
    except (EOFError, GetPassWarning):
        raise SystemExit("Un terminal interactif est requis pour saisir le mot de passe.") from None

    if confirmation != password:
        raise SystemExit("Les mots de passe saisis ne correspondent pas.")

    with SessionLocal() as db:
        db.add(User(email=email, password_hash=password_hash.hash(password), role=args.role))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise SystemExit("Un compte utilise déjà cette adresse e-mail.") from None

    print(f"Compte {args.role} créé pour {email}.")


if __name__ == "__main__":
    main()

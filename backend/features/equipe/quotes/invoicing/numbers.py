"""The numbers shared by the team: the last one used for each kind and year, so the next one suggested follows it."""

import datetime as dt
import re
from zoneinfo import ZoneInfo

from core import store

# ---------- Numbers shared by the team: « FA-2026-014 » is the 14th invoice of 2026, « DE-… » a quote ----------

NUMBERS_KEY = "document_numbers"
PARIS = ZoneInfo("Europe/Paris")
# As in the team's « Facturation » workbook; numbers written before, without a prefix (« 2026-014 »), still count.
NUMBER = re.compile(r"^(?:(?:DE|FA|AV)-)?(\d{4})-(\d{1,6})$")
PREFIXES = {"devis": "DE", "facture": "FA", "avoir": "AV"}


def last_numbers() -> dict:
    return store.load_document(NUMBERS_KEY) or {}


def this_year() -> int:
    return dt.datetime.now(PARIS).year


def next_number(kind: str, year: int) -> str:
    following = last_numbers().get(f"{kind}-{year}", 0) + 1
    return f"{PREFIXES[kind]}-{year}-{following:03d}"


def record_number(kind: str, number: str) -> None:
    """Remembers a number that was used, so the next one suggested comes after it."""
    match = NUMBER.match(number.strip())
    if not match:
        return
    numbers = last_numbers()
    key = f"{kind}-{match[1]}"
    numbers[key] = max(numbers.get(key, 0), int(match[2]))
    store.save_document(NUMBERS_KEY, numbers)

"""How the Accounts list is arranged (ADR 2026-12-19-account-order-is-one-record-per-book).

Display only: it never touches an account row, a balance or a total. ``arrange`` is applied where
the account list is served, so the web, the phone and every picker show one order.
"""

from __future__ import annotations

import unicodedata

from backend.core.errors import ValidationError
from backend.db.account_arrangement_store import SORTS, AccountArrangementStore
from backend.db.account_store import AccountStore

_store = AccountArrangementStore()


def get_arrangement() -> dict:
    return _store.get()


def update_arrangement(
    *,
    sort: str | None = None,
    group_by_institution: bool | None = None,
    order: list[str] | None = None,
) -> dict:
    """Save the given fields and return the whole arrangement; an omitted field keeps its value.

    ``order`` may name only some accounts (a phone does not list the archived ones): the rest keep
    the relative order they had, after it. An id of no account is dropped rather than refused — a
    screen open since before a delete still holds it."""
    if sort is not None and sort not in SORTS:
        raise ValidationError(f"sort must be one of {', '.join(SORTS)}")
    known = {a["id"] for a in AccountStore().all()} if order is not None else set()

    def change(state: dict) -> dict:
        if sort is not None:
            state["sort"] = sort
        if group_by_institution is not None:
            state["group_by_institution"] = group_by_institution
        if order is not None:
            merged = dict.fromkeys([*order, *state["order"]])
            state["order"] = [i for i in merged if i in known]
        return state

    return _store.update(change)


def arrange(rows: list[dict]) -> list[dict]:
    """``rows`` in the order the owner chose. Stable, so an untouched book is returned as it came."""
    state = _store.get()
    if state["sort"] == "name":
        return sorted(rows, key=lambda a: _name_key(a.get("name")))
    if state["sort"] == "balance":
        # A debt counts by its size: the largest loan leads its group, as the largest account does.
        return sorted(rows, key=lambda a: -abs(a.get("balance_base") or 0.0))
    rank = {account_id: i for i, account_id in enumerate(state["order"])}
    return sorted(rows, key=lambda a: rank.get(a["id"], len(rank)))


def _name_key(name: str | None) -> str:
    decomposed = unicodedata.normalize("NFKD", (name or "").casefold())
    return "".join(c for c in decomposed if not unicodedata.combining(c))

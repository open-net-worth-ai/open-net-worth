"""How far a matched ledger entry sits from the statement row it would be linked to.

The review's "Off by" marker: a link that KEEPS the ledger entry's own figure (a skip that
leaves it standing, or a merge the kind gate stops from adopting the statement's) leaves the
two amounts apart. The review screens only draw this — the figure is worked out here, once, so
the web and the phone can never disagree. Mirrors ``linkedAmountDrift`` /
``mergeAdoptsStatementFacts`` in the web's ``importHelpers.ts``."""

from __future__ import annotations

_FLOAT_GUARD = 0.005


def merge_adopts_statement_facts(
    draft_kind: str | None, existing_kind: str | None, flag_type: str | None
) -> bool:
    """Does a merge ADOPT the statement's date and amount onto the existing entry? A transfer
    target (leg echo) keeps its legs whole; a transfer_pair or cross-kind merge only stamps
    cleared + reference; a same-kind expense/income merge adopts. Mirrors the kind gate of
    ``apply_import_merge`` (facts="statement")."""
    if flag_type == "transfer_leg_echo" or existing_kind == "transfer":
        return False
    if flag_type == "transfer_pair":
        return False
    if not existing_kind:
        return True
    return existing_kind == draft_kind and existing_kind in ("expense", "income")


def _anchor_leg(existing: dict, anchor_id: str | None, statement_amount: float) -> tuple:
    """The existing entry's figure and currency from the STATEMENT ACCOUNT's side. A transfer's
    summary amount is its from-leg magnitude (possibly the other currency), so the leg on the
    anchor account is read instead; a non-transfer passes through."""
    amount, currency = existing.get("amount"), existing.get("currency")
    if existing.get("kind") != "transfer" or amount is None:
        return amount, currency
    if anchor_id:
        if existing.get("to_account_id") == anchor_id and existing.get("to_amount") is not None:
            return abs(existing["to_amount"]), existing.get("to_currency") or currency
        if existing.get("account_id") == anchor_id and existing.get("from_amount") is not None:
            return -abs(existing["from_amount"]), existing.get("from_currency") or currency
    sign = -1 if statement_amount < 0 else 1
    return sign * abs(amount), currency


def linked_drift(
    draft: dict, existing: dict | None, flag_type: str | None, *, anchor_id: str | None
) -> dict | None:
    """``{"off_by": magnitude, "merge_keeps": bool}`` when linking ``draft`` to ``existing``
    would leave the two amounts apart, else None. ``off_by`` is in the draft's currency and is
    None-safe: no readable amount, another currency (a subtraction across currencies would
    fabricate a number), or a gap inside the float guard all mean no drift. ``merge_keeps`` says
    whether a MERGE keeps the entry's figure too — a skip always does; an adopting merge
    settles on the statement's, so it carries no drift."""
    if not existing:
        return None
    is_income = draft.get("kind") == "income"
    amount = draft.get("to_amount") if is_income else draft.get("from_amount")
    currency = draft.get("to_currency") if is_income else draft.get("from_currency")
    if amount is None:
        return None
    signed = amount if is_income else -amount
    kept, kept_currency = _anchor_leg(existing, anchor_id, signed)
    if kept is None or kept_currency != currency:
        return None
    gap = abs(kept - signed)
    if gap <= _FLOAT_GUARD:
        return None
    return {
        "off_by": round(gap, 2),
        "merge_keeps": not merge_adopts_statement_facts(
            draft.get("kind"), existing.get("kind"), flag_type
        ),
    }

"""``linked_drift``: the review's "Off by" figure, worked out on the server (the phone and the
web only draw it). Cases mirror the web's ``linkedAmountDrift`` in ``importHelpers.ts``."""

from __future__ import annotations

from backend.services.statements.drift import linked_drift, merge_adopts_statement_facts


def _draft(amount: float = 14.63, currency: str = "SGD", kind: str = "expense") -> dict:
    if kind == "income":
        return {"kind": kind, "to_amount": amount, "to_currency": currency}
    return {"kind": kind, "from_amount": amount, "from_currency": currency}


def _entry(amount: float | None, currency: str = "SGD", kind: str = "expense", **extra) -> dict:
    return {"amount": amount, "currency": currency, "kind": kind, **extra}


def test_same_kind_gap_is_off_by_and_a_merge_adopts_it() -> None:
    drift = linked_drift(_draft(), _entry(-14.20), "near_duplicate", anchor_id="acc")
    assert drift == {"off_by": 0.43, "merge_keeps": False}


def test_equal_figures_and_float_noise_carry_no_drift() -> None:
    assert linked_drift(_draft(), _entry(-14.63), "near_duplicate", anchor_id="acc") is None
    assert linked_drift(_draft(), _entry(-14.634), "near_duplicate", anchor_id="acc") is None


def test_no_readable_amount_or_another_currency_carries_no_drift() -> None:
    assert linked_drift(_draft(), _entry(None), "near_duplicate", anchor_id="acc") is None
    assert linked_drift(_draft(), _entry(-10.0, "USD"), "near_duplicate", anchor_id="acc") is None
    assert linked_drift(_draft(), None, "near_duplicate", anchor_id="acc") is None


def test_income_compares_the_positive_leg() -> None:
    drift = linked_drift(
        _draft(100, kind="income"), _entry(90, kind="income"), "near_duplicate", anchor_id="acc"
    )
    assert drift == {"off_by": 10.0, "merge_keeps": False}


def test_transfer_target_keeps_its_legs_and_is_read_on_the_anchor_side() -> None:
    entry = _entry(
        350000,
        "VND",
        kind="transfer",
        account_id="wise",
        to_account_id="bank",
        from_amount=20,
        from_currency="SGD",
        to_amount=350000,
        to_currency="VND",
    )
    draft = _draft(351000, "VND", kind="income")
    assert linked_drift(draft, entry, "transfer_leg_echo", anchor_id="bank") == {
        "off_by": 1000.0,
        "merge_keeps": True,
    }
    # The statement's own leg is the VND one: no false drift against the SGD from-leg.
    assert (
        linked_drift(_draft(351000, "VND", "income"), entry, "transfer_leg_echo", anchor_id=None)
        is not None
    )


def test_kind_gate() -> None:
    assert merge_adopts_statement_facts("expense", "expense", "near_duplicate")
    assert not merge_adopts_statement_facts("expense", "income", "near_duplicate")
    assert not merge_adopts_statement_facts("expense", "expense", "transfer_pair")
    assert not merge_adopts_statement_facts("expense", None, "transfer_leg_echo")
    assert merge_adopts_statement_facts("expense", None, None)

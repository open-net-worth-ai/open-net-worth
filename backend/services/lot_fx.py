"""The cost→base rate a lot is stamped with (issue #238).

A lot stamps ``fx_rate`` (cost currency → base) when it is written — the historical-rate lock,
ADR 2026-07-15. That stamp used to be the generic rates-table rate even when the ledger already
held the ACTUAL conversion that paid for the buy: a broker converts EUR → GBP the moment a
GBP-priced ETF is bought from a EUR account, the cash legs carry the broker's real rate, and
the lot's ``paid_base`` disagreed with the EUR that really left (−0.17 % on the reported book).

The order of authority for a lot's rate:

  1. an explicit ``fx_rate`` the user (or Lucius, from a statement) gave — validated here;
  2. the SAME-DAY conversion into the account that paid: Σ base sent ÷ Σ cost-currency received
     over that day's base → cost-currency transfers into it (several fills pooled, weighted);
  3. the rates table, as before.

Only a conversion whose FROM leg is in the base currency counts: its base value is then a
fact, not another market rate. A conversion the other way (selling the cost currency back)
paid for nothing and is ignored.
"""

from __future__ import annotations

import math
from typing import Iterable, Optional

from backend.core.errors import ValidationError
from backend.core.ui_text import ui_msg
from backend.db.transaction_store import TransactionStore

# A stated rate further than this from the market rate is almost certainly inverted (GBP/EUR
# typed for EUR/GBP) or a typo — refuse it rather than restate the book by 10x.
_MAX_DEVIATION = 10.0


def explicit_rate(value, cost_ccy: str, base: str, market: Optional[float]) -> float:
    """A caller-given cost→base rate, validated; raises ``ValidationError`` when unusable."""
    try:
        rate = float(value)
    except (TypeError, ValueError):
        raise ValidationError(
            "fx_rate must be a number (cost currency → base)",
            ui=ui_msg("investments.error.fxRateNumber"),
        ) from None
    if not math.isfinite(rate) or rate <= 0:
        raise ValidationError(
            "fx_rate must be a positive number (cost currency → base)",
            ui=ui_msg("investments.error.fxRatePositive"),
        )
    if cost_ccy.upper() == base.upper():
        if abs(rate - 1.0) > 1e-12:
            raise ValidationError(
                f"this lot is priced in {base}, the base currency, so its rate is always 1",
                ui=ui_msg("investments.error.fxRateBaseOne", base=base),
            )
        return 1.0
    if not plausible(rate, market):
        raise ValidationError(
            f"fx_rate {rate:g} doesn't fit today's {cost_ccy}→{base} rate ({market:.6g}) — it "
            f"must be how many {base} one {cost_ccy} cost (is it inverted?)",
            ui=ui_msg(
                "investments.error.fxRateImplausible",
                rate=f"{rate:g}",
                cost=cost_ccy,
                base=base,
                market=f"{market:.6g}",
            ),
        )
    return rate


def plausible(rate: float, market: Optional[float]) -> bool:
    """Within 10x of the market rate and not its inverse; anything goes with no market rate."""
    if not market:
        return True
    in_band = market / _MAX_DEVIATION <= rate <= market * _MAX_DEVIATION
    return in_band and not _looks_inverted(rate, market)


def _looks_inverted(rate: float, market: float) -> bool:
    """Its inverse sits on the market rate while it doesn't: base→cost typed for cost→base.
    A lot bought years ago may honestly be far from today's rate, so distance alone isn't."""
    return abs(rate / market - 1) > 0.10 and abs(1 / (rate * market) - 1) < 0.05


def conversion_rate(
    account_ids: Iterable[Optional[str]], day: str, cost_ccy: str, base: str
) -> Optional[float]:
    """The weighted cost→base rate of the base → ``cost_ccy`` conversions booked on ``day``
    into any of ``account_ids``; None when there are none."""
    accounts = {a for a in account_ids if a}
    cost_ccy, base = (cost_ccy or "").upper(), (base or "").upper()
    if not accounts or not day or not cost_ccy or cost_ccy == base:
        return None
    sent = received = 0.0
    for txn in TransactionStore().query_txns(kind="transfer", date_from=day[:10], date_to=day[:10]):
        if (
            txn.get("to_account_id") in accounts
            and (txn.get("to_currency") or "").upper() == cost_ccy
            and (txn.get("from_currency") or "").upper() == base
            and txn.get("from_amount")
            and txn.get("to_amount")
        ):
            sent += abs(float(txn["from_amount"]))
            received += abs(float(txn["to_amount"]))
    if sent <= 0 or received <= 0:
        return None
    return sent / received

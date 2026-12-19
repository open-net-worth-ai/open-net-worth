"""AccountArrangementStore — how the Accounts list is arranged, one row per book.

Shape: ``{"sort": "order"|"name"|"balance", "group_by_institution": bool, "order": [account_id]}``.
``order`` is the owner's own order across every type; it is kept whatever ``sort`` says, and an
account it does not name (a new one, a restored one) comes after those it does.

Undoable and portable, like the Dashboard layout it mirrors (``dashboard_layout_store``).
"""

from __future__ import annotations

from contextlib import contextmanager
from typing import Callable, Iterator

from sqlalchemy import Connection, Engine, select
from sqlalchemy import insert as sa_insert
from sqlalchemy import update as sa_update

from backend.core.io import fire_db_write_hook
from backend.db.engine import _lock_for_table
from backend.db.tables import DEFAULT_BOOK_ID, account_arrangements

SORTS = ("order", "name", "balance")


def normalized(raw: object) -> dict:
    """The stored state with every field present and well typed, whatever was imported."""
    doc = raw if isinstance(raw, dict) else {}
    order = doc.get("order")
    grouped = doc.get("group_by_institution")
    return {
        "sort": doc.get("sort") if doc.get("sort") in SORTS else "order",
        "group_by_institution": grouped if isinstance(grouped, bool) else True,
        "order": [i for i in order if isinstance(i, str)] if isinstance(order, list) else [],
    }


class AccountArrangementStore:
    def __init__(self, engine: Engine | None = None):
        self._table = account_arrangements
        self._engine = engine
        self._lock = _lock_for_table(account_arrangements.name)

    def _eng(self) -> Engine:
        # Resolved per call, never cached: a module-level store must follow an engine redirect.
        if self._engine is not None:
            return self._engine
        from backend.db.engine import get_engine

        return get_engine()

    @contextmanager
    def _use_conn(self) -> Iterator[Connection]:
        with self._lock, self._eng().begin() as conn:
            yield conn

    def _row(self, conn: Connection) -> dict | None:
        row = conn.execute(
            select(self._table).where(self._table.c.book_id == DEFAULT_BOOK_ID)
        ).first()
        return dict(row._mapping) if row else None

    def get(self) -> dict:
        with self._eng().connect() as conn:
            row = self._row(conn)
        return normalized(row["payload"] if row else None)

    def update(self, change: Callable[[dict], dict]) -> dict:
        """Read, change and write in ONE transaction, so two saves never lose each other's field."""
        with self._use_conn() as conn:
            before = self._row(conn)
            state = normalized(change(normalized(before["payload"] if before else None)))
            fire_db_write_hook(self._table.name, [(DEFAULT_BOOK_ID, before)], conn=conn)
            if before:
                conn.execute(
                    sa_update(self._table)
                    .where(self._table.c.book_id == DEFAULT_BOOK_ID)
                    .values(payload=state)
                )
            else:
                conn.execute(sa_insert(self._table).values(book_id=DEFAULT_BOOK_ID, payload=state))
        return state

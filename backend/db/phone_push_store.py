"""This server's iPhone push pairing: its own X25519 push key and each paired phone's
registration at the relay (ADR ``2026-12-09-iphone-push-goes-through-a-content-blind-relay-as-
end-to-end-encrypted-payloads``).

One namespace row, ``"phone_push"``, in the ``secret_config`` table: the server's private key
and every phone's ``send_token`` (the relay credential) are secrets, so they live where the API
token does — checkpoint-EXCLUDED, never in a downloaded backup, never restored, denied to
Lucius's SQL (``core.sensitive.SECRET_TABLES`` via ``secret_config``). A phone's public key and
name are not secret but are kept beside its token, since one is useless without the other.

Shape: ``{"server_sk": "<hex>", "devices": [{registration_id, device_pk, send_token, name,
added_at, seq}]}``.
"""

from __future__ import annotations

from typing import Callable, Optional

from backend.db.payload_store import NamespacedSettingsStore
from backend.db.tables import secret_config


class PhonePushStore(NamespacedSettingsStore):
    def __init__(self, engine: Optional[object] = None):
        super().__init__("phone_push", table=secret_config, engine=engine)

    def update(self, change: Callable[[dict], dict]) -> dict:
        """Read, change and write the row as one serialized step, so two pairings (or a send
        bumping a sequence number beside a pairing) never overwrite each other."""
        with self._use_serialized_namespace_conn(None) as conn:
            doc = change(dict(super().get(conn=conn)))
            self.save(doc, conn=conn)
            return doc

    def forget_devices(self) -> None:
        """Every phone unpaired; the server's own key stays (a phone pairs against it again)."""
        self.update(lambda doc: {**doc, "devices": []})

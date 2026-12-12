"""In-memory token buckets. Keys (registration ids, source IPs) never leave memory."""

from __future__ import annotations

import time
from typing import Callable


class TokenBuckets:
    """`rate_per_hour` tokens refill continuously up to `burst`; each allowed call costs one."""

    def __init__(
        self,
        rate_per_hour: int,
        burst: int,
        clock: Callable[[], float] = time.time,
        max_keys: int = 50_000,
    ) -> None:
        self._rate = rate_per_hour / 3600.0
        self._burst = float(burst)
        self._clock = clock
        self._max_keys = max_keys
        self._buckets: dict[str, tuple[float, float]] = {}

    def allow(self, key: str) -> bool:
        now = self._clock()
        tokens, stamp = self._buckets.get(key, (self._burst, now))
        tokens = min(self._burst, tokens + (now - stamp) * self._rate)
        allowed = tokens >= 1.0
        if allowed:
            tokens -= 1.0
        self._buckets[key] = (tokens, now)
        if len(self._buckets) > self._max_keys:
            self._prune(now)
        return allowed

    def _prune(self, now: float) -> None:
        # A bucket that has refilled to full is indistinguishable from an unseen key.
        full = [
            k
            for k, (t, s) in self._buckets.items()
            if min(self._burst, t + (now - s) * self._rate) >= self._burst
        ]
        for key in full:
            del self._buckets[key]
        if len(self._buckets) > self._max_keys:
            oldest = sorted(self._buckets, key=lambda k: self._buckets[k][1])
            for key in oldest[: len(self._buckets) - self._max_keys]:
                del self._buckets[key]

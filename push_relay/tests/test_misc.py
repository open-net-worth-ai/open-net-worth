from pathlib import Path

import pytest
from onw_relay.config import ConfigError, Settings
from onw_relay.ratelimit import TokenBuckets

ENV = {
    "RELAY_APNS_KEY_PATH": "/k.p8",
    "RELAY_APNS_KEY_ID": "KID",
    "RELAY_ATTEST_ROOT_CA_PATH": "/root.pem",
}


def test_settings_defaults():
    s = Settings.from_env(ENV)
    assert s.app_id == "5XC4J7HSAC.ai.opennetworth.ios"
    assert s.registration_rate_per_hour == 120 and s.registration_burst == 20
    assert s.db_path == Path("/data/relay.db")


def test_settings_overrides():
    s = Settings.from_env(
        {**ENV, "RELAY_TEAM_ID": "TEAM", "RELAY_BUNDLE_ID": "x.y", "RELAY_REGISTRATION_BURST": "3"}
    )
    assert s.app_id == "TEAM.x.y" and s.registration_burst == 3


@pytest.mark.parametrize(
    "env",
    [
        {},
        {**ENV, "RELAY_APNS_KEY_ID": " "},
        {**ENV, "RELAY_IP_PUSH_BURST": "many"},
        {**ENV, "RELAY_IP_PUSH_BURST": "-1"},
    ],
)
def test_settings_refuse_bad_config(env):
    with pytest.raises(ConfigError):
        Settings.from_env(env)


def test_bucket_burst_then_refill():
    now = [0.0]
    buckets = TokenBuckets(rate_per_hour=120, burst=3, clock=lambda: now[0])
    assert [buckets.allow("a") for _ in range(4)] == [True, True, True, False]
    assert buckets.allow("b")
    now[0] += 30
    assert buckets.allow("a") and not buckets.allow("a")
    now[0] += 10_000
    assert [buckets.allow("a") for _ in range(4)] == [True, True, True, False]


def test_bucket_memory_is_bounded():
    buckets = TokenBuckets(rate_per_hour=1, burst=1, clock=lambda: 0.0, max_keys=10)
    for i in range(100):
        buckets.allow(str(i))
    assert len(buckets._buckets) <= 10

"""MCP tool presentation: a human ``title`` and the four behaviour hints, for EVERY tool.

Client presentation only — never authorization (``adapter.tool_allowed`` decides who may call
what). Claude's connector directory needs a ``title`` and the applicable read-only/destructive
hint on every tool; ChatGPT's needs ``readOnlyHint``/``destructiveHint``/``openWorldHint`` as
explicit booleans. MCP reads an ABSENT ``destructiveHint`` as true and an absent
``openWorldHint`` as true, so leaving a hint out is a claim too: every hint is always sent.

Derived from each tool's registry tags, which are complete and test-enforced
(``tests/test_tool_domains.py``):

  * read-only — no ``mutates`` tag, not a no-domain side effect, not a REST send.
  * destructive — removes or overwrites data with no before-image (the verbs below, the named
    tools, a ``destructive=`` tag), or sends something out of this install / runs code
    (``external_effect``): OpenAI asks for ``destructiveHint`` on "irreversible sends".
  * open world — reaches a service outside this install: a ``connector=`` tag, an external
    effect, or one of the reviewed untagged tools in ``_OPEN_WORLD_TOOLS``.
"""

from __future__ import annotations

from backend.ai.tools.registry import (
    has_external_effect,
    is_destructive,
    is_rest_send,
    mutated_domains,
    tool_connector,
)

# Tools with a REAL side effect but no local data domain a view could refetch, so they carry
# no ``mutates`` tag: outbound mail, sandboxed execution, turn-ephemeral scope changes.
# Annotating them read-only would lie to the client. This MIRRORS the repo's own reviewed
# classification — ``NO_DOMAIN_WRITE_TOOLS`` in tests/test_tool_domains.py — and
# ``test_side_effect_set_matches_the_repo_classification`` pins the two together so this
# can't drift. (``web_search``/``fetch_page`` are reviewed READ_ONLY_TOOLS there and stay
# read-only here; ``telegram_send_message``/``webhook_send_message`` are tagged
# ``mutates=("notification_log",)`` and fall through to the write branch on their own.)
SIDE_EFFECT_NO_DOMAIN: frozenset[str] = frozenset(
    {
        "email_send_message",
        "find_tools",
        "activate_skill",
        "run_script",
        "run_code",
        "run_screen_command",
        # Writes a skill and its script file when no approval card can be shown (inbound MCP).
        "save_code_as_skill",
        # An Automation run's own task list — turn-ephemeral, like the scope changes above.
        "add_run_tasks",
        "update_run_task",
        # Starts or continues a Lucius conversation; Lucius may change what the owner allows.
        "talk_to_lucius",
    }
)

# Verbs that REMOVE or overwrite data — surfaced to the client as ``destructiveHint``.
DESTRUCTIVE_PREFIXES: tuple[str, ...] = (
    "delete_",
    "remove_",
    "cancel_",
    "discard_",
    "rollback_",
    "reset_",
    "bulk_delete_",
    "undo_",
    "forget_",
)
# Destructive without a destructive verb: a merge folds one row into another,
# correct_asset_value overwrites a stored value in place, restore_checkpoint rewinds the whole
# book, and talk_to_lucius can make any change the owner's permissions allow.
DESTRUCTIVE_TOOLS: frozenset[str] = frozenset(
    {
        "merge_transactions",
        "merge_payees",
        "merge_envelopes",
        "correct_asset_value",
        "restore_checkpoint",
        "talk_to_lucius",
    }
)

# Untagged tools that still reach the outside world: market data, web search, the intel scan,
# bank discovery, and a Lucius turn (which may search or send).
_OPEN_WORLD_TOOLS: frozenset[str] = frozenset(
    {
        "web_search",
        "fetch_page",
        "x_search",
        "get_live_prices",
        "get_asset_context",
        "get_asset_fundamentals",
        "get_asset_technicals",
        "resolve_instruments",
        "scan_intel",
        "search_institutions",
        "talk_to_lucius",
    }
)

# Provider prefixes, longest first so "lunch_money_" wins over a shorter overlap.
_BRANDS: tuple[tuple[str, str], ...] = (
    ("enable_banking_", "Enable Banking"),
    ("lunch_money_", "Lunch Money"),
    ("lunch_flow_", "Lunch Flow"),
    ("google_pse_", "Google PSE"),
    ("perplexity_", "Perplexity"),
    ("duckduckgo_", "DuckDuckGo"),
    ("gocardless_", "GoCardless"),
    ("coingecko_", "CoinGecko"),
    ("firecrawl_", "Firecrawl"),
    ("simplefin_", "SimpleFIN"),
    ("telegram_", "Telegram"),
    ("webhook_", "Webhook"),
    ("alpaca_", "Alpaca"),
    ("serper_", "Serper"),
    ("tavily_", "Tavily"),
    ("yodlee_", "Yodlee"),
    ("yahoo_", "Yahoo Finance"),
    ("email_", "Email"),
    ("plaid_", "Plaid"),
    ("ibkr_", "IBKR"),
    ("ynab_", "YNAB"),
)

_WORDS: dict[str, str] = {
    "8b": "Appendix 8B",
    "db": "database",
    "fire": "FIRE",
    "lucius": "Lucius",
    "mcp": "MCP",
    "pnl": "P&L",
    "sql": "SQL",
    "xray": "X-ray",
}


def _sentence(snake: str) -> str:
    words = [_WORDS.get(w, w) for w in snake.split("_") if w]
    if not words:
        return snake
    first = words[0]
    return " ".join([first[:1].upper() + first[1:], *words[1:]])


def tool_title(name: str) -> str:
    """A short human title derived from the tool's (final) name: ``get_net_worth`` → "Get net
    worth", ``plaid_list_accounts`` → "Plaid: list accounts", ``rest__acme_api__get_order`` →
    "Acme api: get order"."""
    if name.startswith("rest__"):
        _, slug, *tool_parts = name.split("__")
        tool = "_".join(tool_parts)
        return f"{_sentence(slug)}: {_sentence(tool).lower()}"
    for prefix, brand in _BRANDS:
        if name.startswith(prefix):
            rest = _sentence(name[len(prefix) :])
            return f"{brand}: {rest[:1].lower()}{rest[1:]}"
    return _sentence(name)


def annotations_for(name: str) -> dict:
    """The MCP ``annotations`` block for a tool: ``title`` plus every hint, always explicit."""
    read_only = (
        name not in SIDE_EFFECT_NO_DOMAIN and not is_rest_send(name) and not mutated_domains(name)
    )
    destructive = not read_only and (
        name.startswith(DESTRUCTIVE_PREFIXES)
        or name in DESTRUCTIVE_TOOLS
        or is_destructive(name)
        or has_external_effect(name)
    )
    open_world = (
        tool_connector(name) is not None or has_external_effect(name) or name in _OPEN_WORLD_TOOLS
    )
    return {
        "title": tool_title(name),
        "readOnlyHint": read_only,
        "destructiveHint": destructive,
        "idempotentHint": read_only,
        "openWorldHint": open_world,
    }

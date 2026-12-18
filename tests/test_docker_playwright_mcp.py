"""Regression guards for the Playwright MCP connector inside the Docker image.

The connector directory launches ``npx -y @playwright/mcp@latest``; its default browser on
Linux is Google Chrome, and with no display it goes headless by itself. The runtime image
used to copy only ``node`` (no ``npx``) and installed no browser, so the stock command could
not start in Docker. The image now installs Chrome as root before switching to ``onw``,
wraps Chrome to fall back to ``--no-sandbox`` on hosts that block user namespaces, and
leaves the ``~/.cache/ms-playwright-mcp`` browser-profile directory writable by that
non-root user. The behavioural smoke lives in ``.github/workflows/docker.yml``; these checks
pin the Dockerfile/compose contract.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCKERFILE = (ROOT / "Dockerfile").read_text(encoding="utf-8")
COMPOSE = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")


def _instructions(dockerfile: str) -> list[str]:
    """Dockerfile instructions with line continuations joined; comments stripped."""
    out: list[str] = []
    current = ""
    for raw in dockerfile.splitlines():
        line = raw.strip()
        if not current and (not line or line.startswith("#")):
            continue
        current += (" " if current else "") + line.rstrip("\\").strip()
        if not line.endswith("\\"):
            out.append(current)
            current = ""
    if current:
        out.append(current)
    return out


def _run_instructions(dockerfile: str) -> list[str]:
    return [i for i in _instructions(dockerfile) if i.startswith("RUN ")]


def test_runtime_image_exposes_npm_and_npx():
    links = "\n".join(_run_instructions(DOCKERFILE))
    assert "ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx" in links
    assert "ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm" in links


def test_chrome_is_installed_with_deps_as_root_before_switching_to_onw():
    instructions = _instructions(DOCKERFILE)
    install = next(
        (
            i
            for i in _run_instructions(DOCKERFILE)
            if "@playwright/mcp@latest install-browser --with-deps chrome" in i
        ),
        None,
    )
    assert install is not None, "Dockerfile no longer installs Chrome for Playwright MCP"
    assert instructions.index(install) < instructions.index("USER onw")


def test_chrome_wrapper_keeps_sandbox_unless_host_blocks_user_namespaces():
    instructions = _instructions(DOCKERFILE)
    wrapper = next(
        (
            i
            for i in _run_instructions(DOCKERFILE)
            if "/opt/google/chrome/chrome.real" in i and "os.unshare(os.CLONE_NEWUSER)" in i
        ),
        None,
    )
    assert wrapper is not None, "Dockerfile no longer wraps Chrome with the sandbox fallback"
    install = next(
        i
        for i in _run_instructions(DOCKERFILE)
        if "@playwright/mcp@latest install-browser --with-deps chrome" in i
    )
    assert instructions.index(install) < instructions.index(wrapper)
    assert instructions.index(wrapper) < instructions.index("USER onw")
    assert 'exec /opt/google/chrome/chrome.real "$@"' in wrapper
    assert 'exec /opt/google/chrome/chrome.real --no-sandbox "$@"' in wrapper


def test_browser_profile_cache_is_created_owned_by_onw():
    runs = _run_instructions(DOCKERFILE)
    assert any("mkdir -p" in run and "/home/onw/.cache/ms-playwright-mcp" in run for run in runs)
    assert any("chown -R onw:onw" in run and "/home/onw/.cache" in run for run in runs)


def test_compose_keeps_the_playwright_profile_in_a_named_volume():
    assert re.search(
        r"^\s*- onw-playwright:/home/onw/\.cache/ms-playwright-mcp\s*$", COMPOSE, re.MULTILINE
    )
    assert not re.search(
        r"^\s*- onw-playwright:/home/onw/\.cache/ms-playwright\s*$", COMPOSE, re.MULTILINE
    )
    assert re.search(
        r"^\s{2}onw-playwright:\n\s{4}name: open-net-worth-playwright\s*$", COMPOSE, re.MULTILINE
    )

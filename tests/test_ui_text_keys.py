"""Every interface-text key the backend sends (``ui_msg("area.x", …)``) exists in the
catalogs the frontend translates it from, in every language."""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOCALES = ROOT / "frontend" / "src" / "i18n" / "locales"
KEY = re.compile(r"""\bui_msg\(\s*["']([a-z][\w-]*(?:\.[\w-]+)+)["']""")


def _catalog(lang: str) -> dict[str, str]:
    merged: dict[str, str] = {}
    for f in sorted((LOCALES / lang).glob("*.json")):
        merged.update(json.loads(f.read_text(encoding="utf-8")))
    return merged


def _used_keys() -> dict[str, str]:
    used: dict[str, str] = {}
    for f in (ROOT / "backend").rglob("*.py"):
        for m in KEY.finditer(f.read_text(encoding="utf-8")):
            used.setdefault(m.group(1), str(f.relative_to(ROOT)))
    return used


def test_backend_ui_keys_exist_in_every_language():
    used = _used_keys()
    for lang in sorted(p.name for p in LOCALES.iterdir() if p.is_dir()):
        cat = _catalog(lang)
        missing = [f"{where}: {k}" for k, where in sorted(used.items()) if k not in cat]
        assert missing == [], f"{lang} lacks backend ui_msg keys"

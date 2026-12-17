"""The image's PID 1 is an init that reaps orphans, never the app itself.

Python as PID 1 never reaps a process it did not spawn, so every orphan re-parented to it (a CLI
provider's shell, a timed-out healthcheck curl) stayed a zombie until the container restarted.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

DOCKERFILE = Path(__file__).resolve().parents[1] / "Dockerfile"


def _runtime_stage() -> str:
    text = DOCKERFILE.read_text(encoding="utf-8")
    return text[text.rindex("\nFROM ") :]


def _instruction(stage: str, name: str) -> list[str]:
    lines = [line for line in stage.splitlines() if line.startswith(f"{name} ")]
    assert len(lines) == 1, f"expected exactly one {name} in the runtime stage, found {lines}"
    return json.loads(lines[0][len(name) + 1 :])


def test_runtime_image_installs_tini():
    assert re.search(r"apt-get install[^\n]*\btini\b", _runtime_stage())


def test_entrypoint_is_tini_as_subreaper_and_the_app_is_its_child():
    stage = _runtime_stage()
    entrypoint = _instruction(stage, "ENTRYPOINT")
    assert entrypoint[0].endswith("/tini")
    assert "-s" in entrypoint and entrypoint[-1] == "--"
    assert _instruction(stage, "CMD")[:3] == ["python3", "-m", "backend.main"]

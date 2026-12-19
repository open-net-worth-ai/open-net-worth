"""Markdown to plain text for a phone notification (flag ``notify_user``).

Telegram renders markdown; a phone shows text as it is, so a push carried ``**bold**`` and raw
``[Reuters](https://…)`` links. ``to_text`` removes the marks and keeps the words. It is careful
rather than complete: a mark is removed only where it plainly wraps text, so ``2 * 3`` and
``a_b_c`` reach the phone untouched.
"""

from __future__ import annotations

import re

_FENCE = re.compile(r"^\s*(```|~~~)")
_RULE = re.compile(r"^\s*([-*_])(\s*\1){2,}\s*$")
_HEADING = re.compile(r"^\s{0,3}#{1,6}\s+(.*?)(\s+#+)?\s*$")
_BULLET = re.compile(r"^(\s*)[-*+]\s+")
_QUOTE = re.compile(r"^\s{0,3}>\s?")
_TABLE_SEP = re.compile(r"^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$")

_CODE = re.compile(r"`([^`\n]+)`")
_IMAGE = re.compile(r"!\[([^\]\n]*)\]\([^)\s]*(?:\s+\"[^\"]*\")?\)")
_LINK = re.compile(r"\[([^\]\n]+)\]\([^)\s]*(?:\s+\"[^\"]*\")?\)")
_INLINE = (
    re.compile(r"\*\*(?=\S)(.+?)(?<=\S)\*\*"),
    re.compile(r"(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)"),
    re.compile(r"~~(?=\S)(.+?)(?<=\S)~~"),
    re.compile(r"(?<![\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])"),
    re.compile(r"(?<!\w)_(?=[^\s_])([^_\n]*?[^\s_])_(?!\w)"),
)
_HOLD = "\x00{}\x00"
_HELD = re.compile(r"\x00(\d+)\x00")


def _inline(line: str) -> str:
    held: list[str] = []

    def hold(match: re.Match) -> str:
        held.append(match.group(1))
        return _HOLD.format(len(held) - 1)

    line = _CODE.sub(hold, line)  # a code span's own text keeps every character
    line = _IMAGE.sub(r"\1", line)
    line = _LINK.sub(r"\1", line)
    for pattern in _INLINE:
        line = pattern.sub(r"\1", line)
    return _HELD.sub(lambda m: held[int(m.group(1))], line)


def _row(line: str) -> str:
    cells = line.strip().strip("|").split("|")
    return " — ".join(_inline(c.strip()) for c in cells if c.strip())


def _line(line: str) -> str | None:
    """One line of text, or ``None`` to drop it."""
    if _RULE.match(line) or _TABLE_SEP.match(line):
        return None
    if line.lstrip().startswith("|"):
        return _row(line)
    heading = _HEADING.match(line)
    if heading:
        return _inline(heading.group(1))
    line = _QUOTE.sub("", line)
    bullet = _BULLET.match(line)
    if bullet:
        return bullet.group(1) + "• " + _inline(line[bullet.end() :])
    return _inline(line)


def to_text(markdown: str) -> str:
    out: list[str] = []
    fenced = False
    # NUL is the hold marker for code spans (``_HOLD``); a NUL in the input would be read back
    # as one and lose the push, and a phone has no use for it anyway.
    for raw in (markdown or "").replace("\x00", "").splitlines():
        if _FENCE.match(raw):
            fenced = not fenced
            continue
        if fenced:
            out.append(raw)
            continue
        line = _line(raw)
        if line is not None:
            out.append(line.rstrip())
    text = "\n".join(out)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def _bare(text: str) -> str:
    """Only letters and digits, case folded — emoji, punctuation and marks ignored."""
    return "".join(ch for ch in text.casefold() if ch.isalnum())


def for_phone(message: str, title: str) -> str:
    """``to_text``, without a first line that only repeats the title."""
    text = to_text(message)
    lines = text.split("\n")
    if title and lines and _bare(lines[0]) and _bare(lines[0]) == _bare(title):
        rest = "\n".join(lines[1:]).strip()
        if rest:
            return rest
    return text

---
title: Models and cost control
description: Pick the AI model Lucius uses, per chat or per Automation, send background jobs to a cheaper one, set effort and time limits, and see what it costs.
category: lucius
order: 60
audience: [user]
status: stable
related: [getting-started/connecting-an-ai-provider, lucius/memory, lucius/automations]
keywords: [model, provider, cost, api key, effort, task models, preferred models, turn time limit, spend, subscription, claude code, codex]
---

# Models and cost control

Lucius isn't tied to one AI company. You connect your own provider — a Claude or ChatGPT
subscription you already pay for, an API key, or a model running on your own computer — and the
app talks to it directly. Open Net Worth adds no markup; you pay your provider, or nothing with
a local model.

## Set up a model

1. Open **Settings → AI**.
2. In **AI providers**, either:
   - under **Connect a subscription**, follow the steps for **Claude Code CLI** or **Codex CLI**
     (install it, then sign in from a terminal) — no API key needed; or
   - click **＋ Add provider**, choose the **Provider**, paste your **API key** (or a **Base
     URL** for a local or custom endpoint), pick a **Default model**, and click **Add
     provider**.
3. Under **Default model**, choose the model Lucius should use unless a chat or Automation picks
   another.
4. Check it works: ask Lucius *"what's my net worth?"* in a new conversation.

Step-by-step instructions for each provider, and where to get a key, are in [Connecting an AI
provider](../getting-started/connecting-an-ai-provider.md).

The providers you can add: **Anthropic**, **OpenAI**, **Google Gemini**, **xAI (Grok)**, **Zhipu
(GLM)**, **OpenRouter**, **Ollama (local)**, **LiteLLM Proxy (local)**, **Custom
(OpenAI-compatible)** for any other endpoint that speaks the OpenAI API, and the **Claude Code
CLI**, **Codex CLI** and **Antigravity CLI** programs if they're installed on this computer.

Each provider row shows whether it works: **Ready**, **Key rejected** or **Can't connect** (for
a CLI: **Installed** or **Not installed**). Click **Edit** on a row to change it, **Test
connection**, or **Remove** it. The switch on a row turns a provider off without deleting it.

Your API key is stored on this machine and never sent to Lucius or shown in a chat. The key field
hides it; you can reveal a saved key to check it.

## Choose a model for one chat or one Automation

- **A chat:** click the model name in the message box's toolbar (it shows **Default** until you
  change it) and pick another. That conversation keeps it.
- **An Automation:** in its editor, set **Model** under the instructions. Changing your default
  later doesn't change an Automation that has its own model.

**Preferred models** (in **Settings → AI**) is your shortlist: the models you pick there are
pinned to the top of every model picker.

## Effort

Effort is how hard the model thinks before answering — more effort is slower and costs more, less
is quicker and cheaper.

- **In a chat:** open the model picker and use its **Effort** tab. The choices depend on the
  model: **Low**, **Medium**, **High**, **Xhigh**, **Max**, plus **Off** on some OpenRouter
  models. A new chat starts on **Medium**. Models that don't support effort don't show it.
- **In an Automation:** **Low effort**, **Medium effort** or **High effort**, beside its
  **Model**.

## Send background jobs to a cheaper model

Some of Lucius's work happens in the background rather than as a reply. In **Settings → AI →
Task models** each job can use its own model; anything you leave on **Default** uses your default
model. Chat itself always uses your default (or the chat's own choice).

| Group | Tasks |
|---|---|
| **Assistant** | **Memory**, **Chat suggestions**, **Conversation titles**, **Image reading** (needs a model that can see images) |
| **Insights** | **Intel & watchlist**, **Daily briefing** (the morning note on the Dashboard), **News screening**, **Alert analysis**, **Price alerts** |
| **Statement import** | **Statement import** — reading statements end to end |

A good pattern: a strong model for chat and **Alert analysis**, a cheap fast one for
**Conversation titles**, **Chat suggestions** and **Memory**. **Reset** puts every task back on
your default. If a task that reads images is set to a text-only model, a warning tells you that
those runs will fail until you choose a model with vision.

You can also pick a different model and effort for one statement in the import screen (the
**Model** row). That choice applies to that import only; the **Statement
import** task model stays as it is.

The **Daily briefing** *Automation* is a different thing — it runs on that Automation's own
**Model**.

## How long a turn may run

**Settings → AI → Turn time limit → Stop a turn after** sets how long Lucius may work on one
reply or one Automation run before it's stopped: **20 minutes (default)**, **30 minutes**,
**1 hour**, **2 hours** or **No limit**.

A stopped turn says so — *"This turn hit its 20-minute time limit and was stopped."* — and
nothing is left half-applied. Most turns finish in seconds; one that keeps hitting the limit is
usually waiting on a slow model. Pick a faster model (for an Automation, set its own **Model**)
or raise the limit. With **No limit**, a turn runs until it finishes or you press Stop. A single
call to the Claude Code or Codex CLI is still stopped after 20 minutes, since a call that long
means the CLI has hung.

## Long conversations

A long conversation is compacted automatically: older messages are folded into a summary while
recent ones stay word for word, so it keeps working and doesn't get more expensive with every
message. There's nothing to set. This is separate from [Memory](memory.md), which carries facts
*between* conversations.

**Experimental — compact by size** (Settings → Developer → Experimental, **Compact Lucius
conversations by size, not message count**): Lucius keeps the whole conversation word for word
until it fills a large share of the model's context window (about half, at most ~160K tokens),
then summarizes the oldest part in one go. A long chat of short messages is no longer compacted
every few turns, and no earlier message is ever dropped without the summary covering it. The
last few exchanges are always kept word for word.

## See what it costs

- **Per reply:** under each reply, the tokens, price and model that answered. Turn it off with
  **Settings → Chat → Show cost per turn** — hiding it changes nothing about what's
  spent or recorded.
- **Per conversation:** the running total next to the model name in the message box.
- **Per Automation:** its **Cost & usage** section; sort the Automations list by **Cost this
  month**.
- **Everything:** **Settings → Cost & Performance**. Pick a **Period** (**Today**,
  **Yesterday**, **7 days**, **30 days**, **All time**) to see **AI spend** — total, turns,
  tokens and cache hits, broken down **By surface**, **By provider** and **By model**, a cost
  trend (for **Today**, up to the current hour), and a **Projected** monthly estimate at that
  period's rate. **permissions** is the Auto judge that rules on tools set to Ask; **intel**
  includes price-move notes, the watch reader, alert delivery and the Analysis tab's
  write-ups. Below it, **Search &
  fetch** shows estimated charges from web-search providers, and **Model performance** shows
  each model's speed and reliability.
- **Background AI tasks** (same page, at the bottom): the work the AI does on its own —
  Intel analysis, news screening, briefings and the rest. Each task shows **Working**,
  **Recovering** (it failed in the last 24 hours but has since succeeded) or **Failing**, how
  many of its calls failed in the last 24 hours, when it last succeeded, and the last problem
  in plain words — for example *The AI provider declined the request* or *The AI provider
  rate-limited the request*. A failing task skips its work until the AI answers again, so this
  is where to look when Intel takes or briefings stop updating. It counts from when the server
  last started; a restart clears it.

Prices are calculated from each provider's published rates. With the Claude Code CLI on a
Claude plan, the figure is what that usage would cost at list price — your plan covers it, and
its usage limits apply instead of a bill. Each reply counts only its own usage. Before
2026-11-18 a long Claude Code CLI conversation could show a figure several times too high,
because each reply also re-counted the earlier ones. Those older records are not corrected.

**Claude Code CLI keeps its cache when Lucius loads a tool.** Lucius starts a chat with its
most-used tools and loads others when it needs them. With the Claude Code CLI, the new tool is
introduced inside the conversation, so the CLI keeps its running process and prompt cache. In
testing, a reply that loaded a tool wrote about 2,000 tokens to cache instead of 40,000, which
saves roughly $0.15 at list price and a few seconds of wait. This is on by default. If Lucius
ever stops seeing a tool it just loaded, turn off **Settings → Developer → Experimental →
claude_cli_stable_tool_prompt**; each tool load then restarts the CLI with the full tool list,
as before.

**Claude Code CLI: tools as real tool calls (experimental).** By default Lucius describes its
tools to the Claude Code CLI in text and the model writes each call out as text, which a small
model such as Haiku sometimes writes half-finished, so a stray fragment (a cut-off name, a
`">`, a bare `Assistant`) can show up in a reply. Turn on **Settings → Developer → Experimental →
claude_cli_native_tools** and Lucius instead hands its tools to Claude Code as real tool calls,
so there is no half-written text to leak. Lucius still runs every tool itself: approvals,
permissions and Auto mode work exactly as before, and Claude Code gets none of its own tools
(no files, no shell, no web).

It costs about the same as the text version: in our testing, 35 chat turns cost the same with
Haiku and about 4% more with Sonnet than with the setting off, and Claude Code is restarted no
more often. Lucius
keeps one Claude Code process open while it works through a reply's tool calls, including while
an approval card waits for you, and tools it loads mid-chat are reached without a restart. If you
walk away from an approval card for a very long time, the reply simply restarts from the
conversation when you answer. Off: nothing changes.

To cut costs: leave **Follow-up suggestions** in **Settings → Chat** off (the default; on, it
adds a model call per reply), route background tasks to a cheaper model, and use **Low** effort for
simple chats.

## Troubleshooting

**Key rejected** — the API key is wrong or was revoked. **Edit** the provider and paste a new
one.

**Can't connect** — the endpoint isn't reachable. For a local model, check it's running and the
**Base URL** is right (Ollama's is `http://localhost:11434/v1`).

**The connection test failed** — the message under it says why. **Report this problem** opens
the problem report with that error filled in, for you to review before sending.

**"Choose a default model on another provider first"** — you can't switch off the provider your
default model uses. Pick a different **Default model**, then switch it off.

**"… can't read images"** — an image task (such as **Image reading**) is set to a text-only
model. Choose a model with vision for it in **Task models**.

## Related pages

- [Connecting an AI provider](../getting-started/connecting-an-ai-provider.md) — setup for each
  provider
- [Memory](memory.md) — has its own background model
- [Automations](automations.md) — each can use its own model

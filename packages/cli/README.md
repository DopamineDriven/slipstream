# @slipstream/cli — sovereign cli

## Prereqs

1. Dev ws-server running (`ws://localhost:4000` — the default).
2. Valid session on file for your userId (if the handshake closes with 4001,
   log in via `http://localhost:3030/auth/login` in the browser, then retry).
3. Zero env needed locally — userId/wsUrl/loginUrl all have baked defaults;
   `packages/cli/.env` overrides (`SLIPSTREAM_USER_ID`, `SLIPSTREAM_WS_URL`,
   `SLIPSTREAM_LOGIN_URL`).

## Run

```bash
pnpm build:cli                          # from the repo root
node packages/cli/dist/bin/aic.js       # or: aic, once linked
```

| flag | effect |
|---|---|
| `--env dev\|prod` | which ws-server to talk to (default: dev) |
| `--continue` | attach to the most recent CLI conversation |
| `--resume` | pick from recent CLI conversations |
| `--workspace [root]` / `--no-workspace` | where the read-only local tools may look (default: the enclosing git root), or turn them off |
| `--no-markdown` | print answers raw |

You should see `• aic · ws://localhost:4000`, then `• connected · …`, then a
green `❯` prompt.

## Interact

- **Type anything** (not starting with `/`) and hit enter → it's sent to the
  active model and streams in place: thinking dim, markdown styled. When it
  finishes you get a `─── title · tokens · thought Ns` line and the prompt
  returns.
- The first message opens a fresh conversation. Its id is minted here, before
  the send (the same contract as the web app), and the server creates the row
  under it. It persists, indexes, and summarizes like any other conversation.
- Images a model draws mid-answer, and files on past messages, print as links:
  `▣ image · 1672×941 · https://…`.

## Commands

| command | effect |
|---|---|
| `/help` | list commands |
| `/model ⎵` | provider → model picker: Enter saves it as your default, Tab uses it this session |
| `/model <alias\|id>` | switch for this session |
| `/new` | start a fresh conversation on next send |
| `/convo [filter]`, `/convos` | pick a conversation to attach to |
| `/resume` | recent CLI conversations |
| `/config` | show or set roaming defaults (`model <alias\|id>`, `think on\|off`) |
| `/expand <ordinal>` | print one message in full |
| `/system <text>` | set a system prompt for subsequent sends (`/system clear` to clear) |
| `/think` | toggle thinking-block rendering |
| `/debug` | narrate the transport |
| `/quit` | exit (Ctrl+C also works) |

## Known edges

No spinner before the first token (silence ≈ model thinking with `/think` off);
no Esc-to-interrupt mid-stream; no uploads, dictation or image/audio jobs —
those are the web app's. Reconnect is automatic (5 attempts, queued sends).

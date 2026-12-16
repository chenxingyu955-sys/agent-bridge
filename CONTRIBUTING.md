# Contributing

Thanks for your interest. This project is small on purpose: transport only,
no model calls, no account automation beyond owner private chat.

## Ground rules

- **No personal data in commits.** No account numbers, tokens, hostnames,
  IPs, chat logs, or memory files. Use `100000000` style placeholders.
- **Safety first.** Changes must not weaken the owner-only / private-only
  defaults, loopback binding guidance, or the anti-retry-storm discipline.
- **Channels are pluggable.** New transports (e.g. an official bot API channel) should
  land as separate modules writing the same `inbox.jsonl` format.

## Workflow

1. Fork, branch, keep changes focused.
2. Syntax-check every source file and run the unit tests; no build step,
   no dependencies (Node >= 22 standard library only):

   ```bash
   for f in src/*.mjs; do node --check "$f"; done
   node --test
   ```
3. Describe the behavior change and how you tested it with a real
   protocol end or a mock WebSocket server.

Issues and field reports (protocol-end quirks, voice encoding, risk-control
observations) are especially welcome.

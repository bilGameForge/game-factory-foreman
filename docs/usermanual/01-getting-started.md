# 1. Getting started

[Back to the project README](../../README.md) | [Manual index](README.md)

The foreman is a command-line tool plus a directory of JSON Lines. You need Node.js 20 or newer and git; nothing else.

```bash
git clone https://github.com/bilGameForge/game-factory-foreman.git
cd game-factory-foreman
node --version          # v20 or later
npm run verify          # expect: verify: ok ... and fail 0
alias foreman='node bin/foreman'
```

Write your first record into a scratch register so the shared one stays clean:

```bash
foreman record learning --title "Golden files keep audio stable" \
  --body "Render the cue sheet twice and diff the output." \
  --tags area:audio --author human:me --register scratch
foreman list --register scratch
```

The record is one line in `scratch/records/me.jsonl`. `foreman show <id>` prints it. For the real register, omit `--register` (the default is `register/` in the repository) or set `FOREMAN_REGISTER`.

Tip: always pass `--author kind:id[:persona]` (or set `FOREMAN_AUTHOR`). The author decides the writer file name, and the persona decides what status moves you may make.

Full walkthrough with expected output: [GETTING_STARTED](../GETTING_STARTED.md). Next: [chapter 2](02-personas-and-machinery.md).

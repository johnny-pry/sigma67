<p align="center"><img src="resources/sigma-icon.svg" width="96" alt="Sigma67"></p>

# Sigma67

A private, keyboard-first fork of [Signal Desktop](https://github.com/signalapp/Signal-Desktop)
(based on v8.38.0) with a column-based interface: sections, then the list, then the conversation.

**Unofficial.** Sigma is not affiliated with or endorsed by Signal Messenger, LLC. It uses
Signal's servers and protocol code unchanged; only the interface differs. Signal is a trademark
of its owner.

Licensed under AGPL-3.0, like upstream (see `LICENSE`). The original README is kept as
`README.signal.md`.

## Run

```
mise install                      # Node 24 + pnpm (see mise.toml)
pnpm install && pnpm run generate
NODE_ENV=production pnpm start --user-data-dir="$HOME/.config/Sigma"
```

## Status

Work in progress. See `ts/components/SigmaShell.dom.tsx` for the shell and keybindings.

#!/usr/bin/env bash
# Idempotent install of Rokit + project tools for Eggs After Dark.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v rokit >/dev/null 2>&1; then
  curl -sSf https://raw.githubusercontent.com/rojo-rbx/rokit/main/scripts/install.sh | bash
fi

# Login shells often miss ~/.rokit/bin — keep a stable link when we can.
if [[ -x "$HOME/.rokit/bin/rokit" ]]; then
  if [[ -w /usr/local/bin ]] || command -v sudo >/dev/null 2>&1; then
    sudo ln -sf "$HOME/.rokit/bin/rokit" /usr/local/bin/rokit 2>/dev/null || \
      ln -sf "$HOME/.rokit/bin/rokit" /usr/local/bin/rokit 2>/dev/null || true
  fi
  export PATH="$HOME/.rokit/bin:$PATH"
fi

rokit trust rojo-rbx/rojo >/dev/null 2>&1 || true
rokit install

# Link rojo for non-interactive agents
if [[ -x "$HOME/.rokit/bin/rojo" ]]; then
  sudo ln -sf "$HOME/.rokit/bin/rojo" /usr/local/bin/rojo 2>/dev/null || \
    ln -sf "$HOME/.rokit/bin/rojo" /usr/local/bin/rojo 2>/dev/null || true
fi

rojo --version
rojo build -o /tmp/EggsAfterDark-check.rbxl
echo "Rojo toolchain OK"

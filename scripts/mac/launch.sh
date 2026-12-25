#!/bin/bash
# Called by the Mac app. Starts scripts/start.mjs in the background, writes its
# output to ~/Library/Logs and prints its process id so the app can stop it.
set -u
cd "$(dirname "$0")/../.." || exit 2

# Apps opened from Finder get a bare PATH. Borrow the login shell's PATH so
# Node installed with Homebrew, nvm, fnm or Volta is found.
SHELL_PATH="$("${SHELL:-/bin/zsh}" -ilc 'printf "__SDF_PATH__%s" "$PATH"' </dev/null 2>/dev/null | sed -n 's/.*__SDF_PATH__//p')"
export PATH="${SHELL_PATH:+$SHELL_PATH:}/usr/local/bin:/opt/homebrew/bin:$PATH"

command -v node >/dev/null 2>&1 || exit 3

LOG="$HOME/Library/Logs/S3V7N Digital Frames.log"
mkdir -p "$(dirname "$LOG")"
printf '\n==== %s ====\n' "$(date)" >>"$LOG"
nohup node scripts/start.mjs >>"$LOG" 2>&1 &
echo $!

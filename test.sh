#!/bin/sh
# Runs every test: ./test.sh
# Arguments go to pytest, for example  ./test.sh -k export  or  ./test.sh --headed  (watch the browser)
# The first run makes .venv-test and downloads Chromium for Playwright (about 150 MB, once).
set -e
cd "$(dirname "$0")"
V=.venv-test
[ -x "$V/bin/python" ] || python3 -m venv "$V"
if [ ! -f "$V/.installed" ] || [ requirements.txt -nt "$V/.installed" ] || [ requirements-dev.txt -nt "$V/.installed" ]; then
  "$V/bin/python" -m pip install -q --upgrade pip
  "$V/bin/python" -m pip install -q -r requirements-dev.txt
  rm -f "$V/.browser"
  touch "$V/.installed"
fi
# PLAYWRIGHT_CHROMIUM_PATH: use a Chromium that is already installed instead of downloading one
if [ -z "$PLAYWRIGHT_CHROMIUM_PATH" ] && [ ! -f "$V/.browser" ]; then
  "$V/bin/python" -m playwright install chromium
  touch "$V/.browser"
fi
exec "$V/bin/python" -m pytest "$@"

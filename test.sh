#!/bin/sh
# Runs every test: ./test.sh
# Arguments go to pytest, for example  ./test.sh -k export  or  ./test.sh --headed  (watch the browser)
# The first run makes .venv-test and downloads Chromium for Playwright (about 150 MB, once).
set -e
cd "$(dirname "$0")"
V=.venv-test
# onnxruntime has wheels for Python 3.11 to 3.14 only, so a brand-new python3 may not work: take the newest that does.
OK="3.14 3.13 3.12 3.11"
if [ -x "$V/bin/python" ]; then
  have=$("$V/bin/python" -c 'import sys; print("%d.%d" % sys.version_info[:2])')
  case " $OK " in *" $have "*) ;; *) echo "Python $have in $V does not fit, making it again."; rm -rf "$V" ;; esac
fi
if [ ! -x "$V/bin/python" ]; then
  PY=""
  for v in $OK; do command -v "python$v" >/dev/null 2>&1 && { PY="python$v"; break; }; done
  if [ -z "$PY" ]; then
    echo "The tests need Python 3.11 to 3.14 (for onnxruntime). Install one, for example:  brew install python@3.14"
    exit 1
  fi
  echo "Making $V with $PY"
  "$PY" -m venv "$V"
fi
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

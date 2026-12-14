# Contributing

Changes come as pull requests against `main`. Every pull request runs the tests on GitHub, on Linux and on a Mac
(`.github/workflows/test.yml`); run them on your computer first.

## Tests

```sh
./test.sh                 # everything, about half a minute
./test.sh tests/e2e       # only the page
./test.sh -k export       # only tests with "export" in the name
./test.sh --headed        # watch the browser click through the page
```

The tests need Python 3.11 to 3.14 (onnxruntime has no wheels for newer ones yet); `test.sh` picks the newest of
these it finds. The first run makes its own environment in `.venv-test`, installs `requirements-dev.txt` and downloads Chromium for
Playwright (about 150 MB, once). Without the script: `python3 -m pip install -r requirements-dev.txt`,
`python3 -m playwright install chromium`, then `python3 -m pytest`.

| Folder            | What it checks                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| `tests/e2e/`      | The page with the demo data, in Chromium via [Playwright](https://playwright.dev/python/): views, shortlist, doors, cover, large view, keyboard, export dialog, saved picks, storage v2 and its migration, backup files, both languages. Any page error, console error, Content Security Policy report or network request fails the test. |
| `tests/pipeline/` | `export.py` on generated images (and the command from the export dialog, run as it is), and `process.py` → `build.py` on generated images (flags, a second source, a WhatsApp copy). The pipeline tests need the face models (`python download_models.py`) and are skipped without them. |
| `tests/unit/`     | `common.py`: paths, `EXTRA`, the photo folder guard, the network block.                              |

### Rules for tests

- **Only made-up data.** Tests use the sketches from `make_demo.py` and images they draw themselves. Never a real photo,
  a real `data.js`, `person_merge.json`, `prev/`, `thumbs/` or `faces/`.
- **Never the repository folder.** Every test copies the code into a temporary folder first (`copy_code` in
  `tests/conftest.py`), so a `data.js` from a real run next to `index.html` is never read or overwritten.
- **The page opens as `file://`**, as it does for the people who use it, so the real Content Security Policy applies.
- A bug fix comes with a test that fails without the fix.
- `REQUIRE_MODELS=1` turns the skipped pipeline tests into an error, as in CI.
- `PLAYWRIGHT_CHROMIUM_PATH` points the tests at a Chromium that is already installed, if the download is not possible.

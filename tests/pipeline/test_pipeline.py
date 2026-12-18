"""process.py -> build.py on made-up photos, then the page with the data.js that came out of it.
Needs the face models (python download_models.py); without them these tests are skipped."""
import json, os, subprocess, sys
import pytest
from tests.conftest import ROOT, copy_code
from tests.pipeline.photos import make_photo
from tests.e2e.conftest import Picker

MODELS = os.path.join(ROOT, "models")
HAVE = all(os.path.exists(os.path.join(MODELS, m)) for m in ("yunet.onnx", "sface.onnx"))
if not HAVE and os.environ.get("REQUIRE_MODELS"):
    raise RuntimeError("REQUIRE_MODELS is set, but models/yunet.onnx or models/sface.onnx is missing")
pytestmark = [pytest.mark.pipeline, pytest.mark.skipif(
    not HAVE, reason="face models missing: run  python download_models.py  (about 330 MB, once)")]


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    tmp = tmp_path_factory.mktemp("pipeline")
    code = copy_code(str(tmp / "picker"))
    os.symlink(MODELS, os.path.join(code, "models"))
    photos, partner = tmp / "photos", tmp / "partner"
    (photos / "trip").mkdir(parents=True)
    partner.mkdir()
    for k in range(6):
        make_photo(str(photos / f"IMG_{k:04d}.jpg"), f"2026:0{k + 1}:10 12:00:00", k)
    make_photo(str(photos / "trip" / "IMG_0100.jpg"), "2026:07:01 09:00:00", 100)            # subfolder
    make_photo(str(photos / "IMG_0200.jpg"), "2026:08:01 09:00:00", 200, blur=12)             # blurry
    make_photo(str(photos / "IMG_0300.jpg"), "2026:08:02 21:00:00", 300, dark=True)           # dark
    make_photo(str(photos / "IMG_0400.jpg"), "2024:01:01 09:00:00", 400)                      # before START
    # the partner's WhatsApp copy of one of my photos: no EXIF, resized to a WhatsApp size
    from PIL import Image
    Image.open(photos / "IMG_0002.jpg").resize((1600, 1200)).save(partner / "IMG-20260310-WA0001.jpg", quality=70)
    # Only what the scripts need: tuning variables from the shell (BLUR_SH, WA_T, FACE_T, ...) would change results
    env = {k: os.environ[k] for k in ("PATH", "HOME", "TMPDIR", "SYSTEMROOT", "LANG") if k in os.environ}
    env.update(PHOTOS=str(photos), START="2026-01-01", EXTRA=f"partner={partner}")
    for script in ("process.py", "build.py"):
        r = subprocess.run([sys.executable, script], cwd=code, env=env, capture_output=True, text=True,
                           stdin=subprocess.DEVNULL, timeout=600)
        assert r.returncode == 0, script + "\n" + r.stdout + r.stderr
    js = open(os.path.join(code, "data.js"), encoding="utf-8").read()
    return code, json.loads(js[js.index("=") + 1:js.rindex(";")])


def test_every_photo_from_start_on_is_in_data_js(built):
    _, data = built
    names = {p["f"] for p in data["photos"]}
    assert "IMG_0400.jpg" not in names                       # older than START
    assert {"IMG_0000.jpg", "trip/IMG_0100.jpg", "@partner/IMG-20260310-WA0001.jpg"} <= names
    assert len(names) == 10


def test_flags(built):
    _, data = built
    fl = {p["f"]: p["fl"] for p in data["photos"]}
    assert "unscharf" in fl["IMG_0200.jpg"]
    assert "dunkel" in fl["IMG_0300.jpg"]
    assert "vonmir" in fl["@partner/IMG-20260310-WA0001.jpg"]
    assert not {"unscharf", "dunkel"} & set(fl["IMG_0000.jpg"])


def test_previews_are_written_next_to_the_code_only(built):
    code, data = built
    for p in data["photos"]:
        assert os.path.exists(os.path.join(code, "thumbs", p["f"] + ".jpg"))
        assert os.path.exists(os.path.join(code, "prev", p["f"] + ".jpg"))


def test_page_shows_the_pipeline_output(built, page):
    code, data = built
    picker = Picker(page, code)          # same guard as the page tests: errors, CSP reports, requests
    picker.open()
    assert page.evaluate("() => P.length") == len(data["photos"])
    assert not picker.problems, picker.problems


def test_face_area_is_a_fraction_of_the_photo(built):
    _, data = built
    for p in data["photos"]:
        if "fb" in p:
            x0, y0, x1, y1 = p["fb"]
            assert 0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1
        else:
            assert p["nf"] == 0

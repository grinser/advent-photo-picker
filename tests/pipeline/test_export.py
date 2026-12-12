"""export.py: copies the doors and the cover as JPEG and writes crops.json. Needs no face models."""
import json, os, stat, subprocess, sys
import pytest
from tests.conftest import copy_code
from tests.pipeline.photos import make_photo


@pytest.fixture
def setup(tmp_path):
    code = copy_code(str(tmp_path / "picker"))
    photos = tmp_path / "photos"
    (photos / "2026").mkdir(parents=True)
    make_photo(str(photos / "2026" / "a.jpg"), "2026:05:01 10:00:00", 1, size=(1600, 1200))
    make_photo(str(photos / "b.jpg"), "2026:06:01 10:00:00", 2, size=(900, 1200))
    data = {"src": str(photos), "extra": {}, "photos": []}
    open(os.path.join(code, "data.js"), "w", encoding="utf-8").write("window.DATA=" + json.dumps(data) + ";")
    # export.py opens the folder at the end: a do-nothing "open" keeps Finder (or xdg-open) out of the test
    fake = tmp_path / "bin"
    fake.mkdir()
    for name in ("open", "xdg-open"):
        (fake / name).write_text("#!/bin/sh\nexit 0\n")
        (fake / name).chmod(stat.S_IRWXU)
    env = dict(os.environ, PATH=str(fake) + os.pathsep + os.environ["PATH"])
    return code, photos, env


def run(code, env, *args):
    return subprocess.run([sys.executable, "export.py", *args], cwd=code, env=env, capture_output=True, text=True)


def test_export_writes_photos_and_crops(setup):
    code, photos, env = setup
    before = sorted(os.listdir(photos)) + sorted(os.listdir(photos / "2026"))
    r = run(code, env, "00_cover_2026-05-01_a.jpg=2026/a.jpg", "01_2026-06-01_b.jpg=b.jpg",
            "--crop=01_2026-06-01_b.jpg=0.500,0.000")
    assert r.returncode == 0, r.stderr
    out = os.path.join(code, "calendar-photos")
    assert sorted(os.listdir(out)) == ["00_cover_2026-05-01_a.jpg", "01_2026-06-01_b.jpg", "crops.json"]
    crops = json.load(open(os.path.join(out, "crops.json")))
    assert crops["01_2026-06-01_b.jpg"] == {"left": 0.0, "top": 0.0, "width": 1.0, "height": 0.75}
    cov = crops["00_cover_2026-05-01_a.jpg"]
    assert cov["width"] == 1.0 and cov["top"] == round((1 - cov["height"]) / 2, 4)   # 4:3 is taller than the cover
    assert sorted(os.listdir(photos)) + sorted(os.listdir(photos / "2026")) == before   # photo folder untouched


def test_export_replaces_an_earlier_export(setup):
    code, _, env = setup
    assert run(code, env, "07_old.jpg=b.jpg").returncode == 0
    assert run(code, env, "01_new.jpg=b.jpg").returncode == 0
    assert sorted(os.listdir(os.path.join(code, "calendar-photos"))) == ["01_new.jpg", "crops.json"]


@pytest.mark.parametrize("args, message", [
    ((), "Nothing to export"),
    (("01_x.jpg=missing.jpg",), "Not found in"),
    (("01_x.jpg=b.jpg", "--crop=01_x.jpg=left"), "Can't read"),
])
def test_export_errors_change_nothing(setup, args, message):
    code, _, env = setup
    assert run(code, env, "01_earlier.jpg=b.jpg").returncode == 0
    out = os.path.join(code, "calendar-photos")
    before = {f: open(os.path.join(out, f), "rb").read() for f in os.listdir(out)}
    r = run(code, env, *args)
    assert r.returncode != 0 and message in r.stderr
    assert {f: open(os.path.join(out, f), "rb").read() for f in os.listdir(out)} == before


def test_export_turns_photos_upright(setup):
    """A phone photo stored sideways with an EXIF orientation comes out upright."""
    code, photos, env = setup
    from PIL import Image
    with Image.open(photos / "2026" / "a.jpg") as im:          # 1600 x 1200
        exif = im.getexif()
        exif[0x0112] = 6                                       # rotate 90° when shown
        im.save(photos / "sideways.jpg", exif=exif)
    assert run(code, env, "01_x.jpg=sideways.jpg").returncode == 0
    with Image.open(os.path.join(code, "calendar-photos", "01_x.jpg")) as out:
        assert out.size == (1200, 1600)


def test_export_refuses_to_write_into_the_photo_folder(tmp_path):
    photos = tmp_path / "photos"
    code = copy_code(str(photos / "picker"))   # picker copied INTO the photo folder
    make_photo(str(photos / "b.jpg"), None, 3)
    open(os.path.join(code, "data.js"), "w").write("window.DATA=" + json.dumps({"src": str(photos)}) + ";")
    r = subprocess.run([sys.executable, "export.py", "01_x.jpg=b.jpg"], cwd=code, capture_output=True, text=True)
    assert r.returncode != 0 and "inside your photo folder" in r.stderr

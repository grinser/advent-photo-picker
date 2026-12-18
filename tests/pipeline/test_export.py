"""export.py: copies the doors and the cover as JPEG and writes crops.json. Needs no face models."""
import json, os, stat, subprocess, sys
import pytest
from PIL import Image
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


# ---------- wall calendar ----------

def wall(code, env, *slots, year="2027"):
    return run(code, env, "--wall=" + year, "--page-mm=210,297", *slots)


def test_wall_export_cuts_each_photo_to_its_frame(setup):
    """a.jpg is 1600 x 1200 (landscape), b.jpg 900 x 1200 (portrait). The crop follows the page: cover, then x/y in
    percent of the rest, then zoom around that point."""
    code, photos, env = setup
    before = sorted(os.listdir(photos)) + sorted(os.listdir(photos / "2026"))
    full = ".038,.044,.924,.828"           # m1: 194 x 246 mm, portrait
    half = ".038,.044,.924,.4039"          # m2 top: 194 x 120 mm, landscape
    r = wall(code, env, "--slot=01.1=" + full + "=50,50,1=2026/a.jpg", "--slot=00.1=" + half + "=0,100,2=b.jpg",
             "--slot=01.2=" + half + "=50,50,1=b.jpg")
    assert r.returncode == 0, r.stderr
    out = os.path.join(code, "calendar-photos", "wall-2027")
    assert sorted(os.listdir(out)) == ["00_cover", "01_january", "originals", "pages.json"]
    assert sorted(os.listdir(os.path.join(out, "01_january"))) == ["1_a.jpg", "2_b.jpg"]
    assert sorted(os.listdir(os.path.join(out, "originals"))) == ["00_cover_1_b.jpg", "01_january_1_a.jpg", "01_january_2_b.jpg"]
    plan = json.load(open(os.path.join(out, "pages.json")))
    assert plan["year"] == 2027 and plan["page_mm"] == [210, 297] and [p["page"] for p in plan["pages"]] == [0, 1]
    cover, jan = plan["pages"][0]["frames"][0], plan["pages"][1]["frames"]
    assert jan[0]["mm"] == [8.0, 13.1, 194.0, 245.9]
    # landscape photo in a portrait frame: full height, width = frame ratio / photo ratio, centred
    ar = (.924 * 210) / (.828 * 297)                          # the page's unrounded frame shape
    w = ar / (1600 / 1200)
    assert jan[0]["crop"] == [round((1 - w) / 2, 4), 0.0, round(w, 4), 1.0]
    # portrait photo in a landscape frame, zoom 2, left/bottom: half the cover share, at the left and bottom edge
    h = (900 / 1200) / ((.924 * 210) / (.4039 * 297)) / 2
    assert cover["crop"] == [0.0, round(1 - h, 4), 0.5, round(h, 4)] and cover["zoom"] == 2
    with Image.open(os.path.join(out, "01_january", "1_a.jpg")) as im:
        assert abs(im.size[0] / im.size[1] - ar) < 0.01 and im.size[1] == 1200
    with Image.open(os.path.join(out, "originals", "01_january_1_a.jpg")) as im:
        assert im.size == (1600, 1200)
    # dpi of the cut: 1200 px over 245.9 mm
    assert jan[0]["dpi"] == round(1200 / (.828 * 297 / 25.4))
    assert "Check the resolution" in r.stdout                 # all three are far below 210 dpi
    assert sorted(os.listdir(photos)) + sorted(os.listdir(photos / "2026")) == before


def test_wall_export_replaces_its_earlier_export_only(setup):
    code, _, env = setup
    half = ".038,.044,.924,.4039"
    assert run(code, env, "01_door.jpg=b.jpg").returncode == 0           # an Advent export next to it stays
    assert wall(code, env, "--slot=03.1=" + half + "=50,50,1=b.jpg").returncode == 0
    mine = os.path.join(code, "calendar-photos", "wall-2027", "my-project.file")
    open(mine, "w").write("saved next to the pages")                    # a file of the person's own stays too
    assert wall(code, env, "--slot=04.2=" + half + "=50,50,1=b.jpg").returncode == 0
    out = os.path.join(code, "calendar-photos")
    assert sorted(os.listdir(out)) == ["01_door.jpg", "crops.json", "wall-2027"]
    assert sorted(os.listdir(os.path.join(out, "wall-2027"))) == ["04_april", "originals", "pages.json", "my-project.file"]


def test_wall_export_keeps_the_earlier_export_when_a_photo_fails(setup):
    code, photos, env = setup
    half = ".038,.044,.924,.4039"
    assert wall(code, env, "--slot=03.1=" + half + "=50,50,1=b.jpg").returncode == 0
    (photos / "broken.jpg").write_bytes(b"not a photo")
    r = wall(code, env, "--slot=04.1=" + half + "=50,50,1=b.jpg", "--slot=04.2=" + half + "=50,50,1=broken.jpg")
    assert r.returncode != 0
    out = os.path.join(code, "calendar-photos", "wall-2027")
    assert sorted(os.listdir(out)) == ["03_march", "originals", "pages.json"]
    assert json.load(open(os.path.join(out, "pages.json")))["pages"][0]["page"] == 3
    assert wall(code, env, "--slot=05.1=" + half + "=50,50,1=b.jpg").returncode == 0   # the next run cleans up
    assert sorted(os.listdir(os.path.join(code, "calendar-photos"))) == ["wall-2027"]


def test_wall_export_refuses_a_photo_folder_inside_its_folder(setup, tmp_path):
    code, photos, env = setup
    inner = os.path.join(code, "calendar-photos", "wall-2027", "mine")
    os.makedirs(inner)
    make_photo(os.path.join(inner, "c.jpg"), "2026:07:01 10:00:00", 3, size=(900, 1200))
    data = {"src": inner, "extra": {}, "photos": []}
    open(os.path.join(code, "data.js"), "w", encoding="utf-8").write("window.DATA=" + json.dumps(data) + ";")
    r = wall(code, env, "--slot=01.1=.1,.1,.5,.5=50,50,1=c.jpg")
    assert r.returncode != 0 and "is inside" in r.stderr and os.path.exists(os.path.join(inner, "c.jpg"))


@pytest.mark.parametrize("args, message", [
    (("--slot=01.1=.1,.1,.5,.5=50,50,1=b.jpg",), "misses --wall"),
    (("--wall=2027", "--page-mm=210,297"), "Nothing to export"),
    (("--wall=2027", "--page-mm=210,297", "--slot=01.1=.1,.1,.5=50,50,1=b.jpg"), "Can't read"),
    (("--wall=2027", "--page-mm=210,297", "--slot=13.1=.1,.1,.5,.5=50,50,1=b.jpg"), "Can't read"),
    (("--wall=2027", "--page-mm=210,297", "--slot=01.1=.1,.1,.5,.5=50,50,1=gone.jpg"), "Not found in"),
    (("--wall=2027", "--page-mm=210,297", "--slot=01.1=.1,.1,.5,.5=50,50,1=@nobody/a.jpg"), "Not found in"),
    (("--wall=２０２７", "--page-mm=210,297", "--slot=01.1=.1,.1,.5,.5=50,50,1=b.jpg"), "Can't read"),
    (("--wall=2027", "--page-mm=210,297", "--slot=01.1=.1,.1,inf,.5=50,50,1=b.jpg"), "Can't read"),
    (("--wall=2027", "--page-mm=210,297", "--slot=01.1=.1,.1,.5,.5=50,50,1=b.jpg",
      "--slot=01.1=.1,.1,.5,.5=50,50,1=2026/a.jpg"), "appears twice"),
])
def test_wall_export_errors_change_nothing(setup, args, message):
    code, _, env = setup
    assert wall(code, env, "--slot=02.1=.1,.1,.5,.5=50,50,1=b.jpg").returncode == 0
    out = os.path.join(code, "calendar-photos", "wall-2027")
    before = sorted(os.listdir(out))
    r = run(code, env, *args)
    assert r.returncode != 0 and message in r.stderr
    assert sorted(os.listdir(out)) == before

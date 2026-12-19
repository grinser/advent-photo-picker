"""contrib/fill_wall_project.py against a small made-up project file: never touches the template, never overwrites,
places the frames from pages.json and drops the template's own photos."""
import hashlib, json, os, re, sqlite3, subprocess, sys
import pytest
from PIL import Image
from tests.conftest import ROOT

PAD = 20000


def page(nr, text=""):
    return ('<page pagenr="%d" type="%s">\n    <bundlesize height="2970" width="2100"/>\n'
            '        <area areatype="imagearea">\n            <position height="1000" left="80" top="131" width="1940" zposition="5"/>\n'
            '            <image filename="safecontainer:/old%d.jpg"><cutout left="0" scale="1" top="0"/></image>\n        </area>\n'
            '        <area areatype="textarea">\n            <position height="180" left="100" top="2290" width="1900" zposition="9"/>\n'
            '            <text>%s</text>\n        </area>\n'
            '        <area areatype="calendariumarea">\n            <position height="380" left="0" top="2590" width="2100" zposition="10"/>\n'
            '        </area>\n</page>\n') % (nr, "fullcover" if nr == 0 else "normalpage", nr, text)


def make_template(path, cover_text=""):
    xml = ('<fotobook productname="test" startdatecalendarium="01.01.2026">\n'
           + "".join(page(n, cover_text if n == 0 else "") for n in range(13))
           + '<fotoRelationships>\n<foto id="file:///old/old0.jpg"><foto id="safecontainer:/old0.jpg"/></foto>\n'
           '</fotoRelationships>\n</fotobook>').encode()
    data = xml + b"\n\x00" + b"\xfb" * (PAD - len(xml) - 2)
    db = sqlite3.connect(path)
    db.execute("create table Files(Filename text, Data blob, LastModified integer)")
    rows = [("data.mcf", data), ("data.mcf~", data), ("folderid.xml", b"<x/>")] + [("old%d.jpg" % n, b"old") for n in range(13)]
    db.executemany("insert into Files values(?,?,0)", rows)
    db.commit(); db.close()


@pytest.fixture
def export(tmp_path):
    exp = tmp_path / "wall-2027"
    (exp / "originals").mkdir(parents=True)
    Image.new("RGB", (4000, 3000), "white").save(exp / "originals" / "01_january_1_a.jpg")
    Image.new("RGB", (3000, 4000), "white").save(exp / "originals" / "00_cover_1_b.jpg")
    plan = {"year": 2027, "page_mm": [210, 297], "pages": [
        {"page": 0, "frames": [{"frame": 1, "mm": [8.0, 13.1, 194.0, 237.6], "photo": "originals/00_cover_1_b.jpg",
                                "crop": [0, 0.05, 1, 0.9], "zoom": 1, "dpi": 300}]},
        {"page": 1, "frames": [{"frame": 1, "mm": [8.0, 13.1, 194.0, 120.0], "photo": "originals/01_january_1_a.jpg",
                                "crop": [0.2, 0.1, 0.4, 0.5], "zoom": 2, "dpi": 300}]}]}
    (exp / "pages.json").write_text(json.dumps(plan))
    return exp


def run(*args):
    return subprocess.run([sys.executable, os.path.join(ROOT, "contrib", "fill_wall_project.py"), *map(str, args)],
                          capture_output=True, text=True)


def xml_of(path):
    db = sqlite3.connect(path)
    files = dict(db.execute("select Filename, Data from Files"))
    db.close()
    return files, files["data.mcf"].split(b"\0", 1)[0].decode()


def test_fills_a_copy_and_never_overwrites(export, tmp_path):
    tpl = tmp_path / "empty.mcfx"
    make_template(tpl, cover_text="My title")
    before = hashlib.sha256(tpl.read_bytes()).hexdigest()
    r = run(export, tpl)
    assert r.returncode == 0, r.stderr
    assert hashlib.sha256(tpl.read_bytes()).hexdigest() == before
    out = export / "wall-calendar-2027.mcfx"
    files, xml = xml_of(out)
    assert len(files["data.mcf"]) == PAD and len(files["data.mcf~"]) == PAD
    assert not any(n.startswith("old") for n in files)                  # the template's photos are gone
    assert 'startdatecalendarium="01.01.2027"' in xml and "old0.jpg" not in xml
    jan = re.search(r'<page pagenr="1".*?</page>', xml, flags=re.S).group(0)
    pos = re.search(r'areatype="imagearea".*?<position height="([\d.]+)" left="([\d.]+)" rotation="0" top="([\d.]+)" '
                    r'width="([\d.]+)"', jan, flags=re.S).groups()
    assert [float(v) for v in pos] == [1200, 80, 131, 1940]
    sc = float(re.search(r'<cutout left="[-\d.]+" scale="([\d.]+)"', jan).group(1))
    assert abs(sc - max(1940.25 / (0.4 * 4000), 1200.25 / (0.5 * 3000))) < 1e-3
    cover = re.search(r'<page pagenr="0".*?</page>', xml, flags=re.S).group(0)
    assert 'top="2542"' in cover and "text field moved" in r.stdout   # the title went below the photo
    assert "now covers the calendar grid" in r.stdout                    # 254.2-272.2 mm reaches into the grid at 259
    feb = re.search(r'<page pagenr="2".*?</page>', xml, flags=re.S).group(0)
    assert "<image/>" in feb and "safecontainer" not in feb
    assert run(export, tpl).returncode == 0
    assert (export / "wall-calendar-2027-2.mcfx").exists()                # a second run never overwrites


def test_refuses_a_photo_outside_originals(export, tmp_path):
    tpl = tmp_path / "empty.mcfx"
    make_template(tpl)
    plan = json.loads((export / "pages.json").read_text())
    Image.new("RGB", (10, 10)).save(tmp_path / "elsewhere.jpg")
    plan["pages"][1]["frames"][0]["photo"] = "../elsewhere.jpg"
    (export / "pages.json").write_text(json.dumps(plan))
    r = run(export, tpl)
    assert r.returncode != 0 and "not in originals" in r.stderr
    assert not list(export.glob("*.mcfx"))

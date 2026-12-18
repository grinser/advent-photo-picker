"""The command from the export dialog, run as it is: the contract between app/export.js and export.py."""
import json, os, shlex, shutil, stat, subprocess, sys
from PIL import Image
from tests.conftest import ROOT


def photo_folder(picker, tmp_path):
    """The demo's previews stand in for the photo folder, and the demo folder is the picker folder."""
    photos = tmp_path / "photos"
    photos.mkdir()
    js = open(os.path.join(picker.demo, "data.js"), encoding="utf-8").read()
    head, rest = js.split("\n", 1)
    data = json.loads(head[len("window.DATA="):-1])
    for p in data["photos"]:
        shutil.copy2(os.path.join(picker.demo, "prev", p["f"] + ".jpg"), photos / p["f"])
    data.update(src=str(photos), out=picker.demo, py=sys.executable, sep=os.sep)
    open(os.path.join(picker.demo, "data.js"), "w", encoding="utf-8").write("window.DATA=" + json.dumps(data) + ";\n" + rest)
    for f in ("export.py", "export_wall.py", "common.py"):
        shutil.copy2(os.path.join(ROOT, f), picker.demo)
    return photos, data


def run_command(picker, tmp_path, data, cmd):
    # export.py reads data.js like after a real run: one line, without the demo's starting picks
    open(os.path.join(picker.demo, "data.js"), "w", encoding="utf-8").write("window.DATA=" + json.dumps(data) + ";")
    fake = tmp_path / "bin"   # export.py opens the folder at the end; keep Finder out of the test
    fake.mkdir()
    for name in ("open", "xdg-open"):
        (fake / name).write_text("#!/bin/sh\nexit 0\n")
        (fake / name).chmod(stat.S_IRWXU)
    env = dict(os.environ, PATH=str(fake) + os.pathsep + os.environ["PATH"])
    return subprocess.run(shlex.split(cmd), env=env, capture_output=True, text=True)


def test_command_from_the_page_runs_export_py(picker, tmp_path):
    photos, data = photo_folder(picker, tmp_path)
    picker.open()
    s = picker.state()
    first = picker.page.evaluate("() => [...door].find(([f, n]) => n === 1)[0]")
    s["cp"] = {first: {"d": [0, 0]}}
    picker.set_saved(s)
    picker.page.click("#bEx")
    cmd = picker.page.locator("#excmd").input_value()
    r = run_command(picker, tmp_path, data, cmd)
    assert r.returncode == 0, r.stderr

    out = os.path.join(picker.demo, "calendar-photos")
    files = sorted(os.listdir(out))
    assert len(files) == 14 and files[0].startswith("00_cover_") and files[-1] == "crops.json"
    assert [f[:2] for f in files[1:13]] == ["%02d" % n for n in range(1, 13)]
    crops = json.load(open(os.path.join(out, "crops.json")))
    door1 = next(f for f in files if f.startswith("01_"))
    assert crops[door1]["left"] == 0 and crops[door1]["top"] == 0
    with Image.open(os.path.join(out, door1)) as im, Image.open(photos / first) as src:
        assert im.size == src.size


def test_wall_command_from_the_page_runs_export_py(picker, tmp_path):
    """Placed photos with their frames and crops reach export.py; a photo below the layout stays behind."""
    photos, data = photo_folder(picker, tmp_path)
    picker.open()
    picker.page.evaluate("() => save()")
    picker.page.select_option("#sProj", "wall-2027")
    names = picker.page.evaluate("""() => { const w = wp(), f = P.filter(p => p.w && p.h).slice(0, 4).map(p => p.f);
      w.pages[0].lay = "c1"; w.pages[0].n = 1; w.pages[0].lh = true; w.pages[0].slots = [{f: f[0]}, null, null, null];
      w.pages[3].lay = "m2"; w.pages[3].n = 2; w.pages[3].lh = true;
      w.pages[3].slots = [{f: f[1], x: 0, y: 100, z: 2}, {f: f[2]}, {f: f[3]}, null];   // f[3] lies below the layout
      save(); return f; }""")
    picker.open()
    picker.page.click("#bEx")
    assert "2027: 3" in picker.text("#exh")
    assert picker.page.locator("#exgrid .t").count() == 3
    warn = picker.text("#exwarn")
    assert "Leere Rahmen" in warn and "Passt nicht ins Layout" in warn   # empty frames elsewhere, f[3] left out
    cmd = picker.page.locator("#excmd").input_value()
    args = shlex.split(cmd)
    assert args[2:4] == ["--wall=2027", "--page-mm=210,297"]
    assert [a.split("=")[0] for a in args[4:]] == ["--slot", "--slot", "--slot"]
    assert args[5].startswith("--slot=03.1=") and args[5].endswith("=0,100,2=" + names[1])
    r = run_command(picker, tmp_path, data, cmd)
    assert r.returncode == 0, r.stderr
    out = os.path.join(picker.demo, "calendar-photos", "wall-2027")
    assert sorted(os.listdir(out)) == ["00_cover", "03_march", "originals", "pages.json"]
    plan = json.load(open(os.path.join(out, "pages.json")))
    mar = plan["pages"][1]["frames"]
    assert [f["frame"] for f in mar] == [1, 2] and mar[0]["zoom"] == 2
    left, top, w, h = mar[0]["crop"]
    assert left == 0 and abs(top + h - 1) < 0.001                  # x 0 %, y 100 %: left and bottom edge
    with Image.open(os.path.join(out, mar[0]["cut"])) as im:
        assert abs(im.size[0] / im.size[1] - mar[0]["mm"][2] / mar[0]["mm"][3]) < 0.02
    assert not any(names[3].split("/")[-1].rsplit(".", 1)[0] in f for f in os.listdir(os.path.join(out, "originals")))


def test_shell_quoting_keeps_odd_names_whole(picker):
    """Single quotes on Mac and Linux: ! $ ` " and ' in a photo name reach export.py unchanged."""
    picker.open()
    name = "Party! $HOME `x` \"q\" it's.jpg"
    assert shlex.split(picker.page.evaluate("n => shq(n)", name)) == [name]

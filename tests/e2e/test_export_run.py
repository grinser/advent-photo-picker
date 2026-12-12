"""The command from the export dialog, run as it is: the contract between app/export.js and export.py."""
import json, os, shlex, shutil, stat, subprocess, sys
from PIL import Image
from tests.conftest import ROOT


def test_command_from_the_page_runs_export_py(picker, tmp_path):
    # The demo's previews stand in for the photo folder, and the demo folder is the picker folder.
    photos = tmp_path / "photos"
    photos.mkdir()
    js = open(os.path.join(picker.demo, "data.js"), encoding="utf-8").read()
    head, rest = js.split("\n", 1)
    data = json.loads(head[len("window.DATA="):-1])
    for p in data["photos"]:
        shutil.copy2(os.path.join(picker.demo, "prev", p["f"] + ".jpg"), photos / p["f"])
    data.update(src=str(photos), out=picker.demo, py=sys.executable, sep=os.sep)
    open(os.path.join(picker.demo, "data.js"), "w", encoding="utf-8").write("window.DATA=" + json.dumps(data) + ";\n" + rest)
    for f in ("export.py", "common.py"):
        shutil.copy2(os.path.join(ROOT, f), picker.demo)

    picker.open()
    s = picker.state()
    first = picker.page.evaluate("() => [...door].find(([f, n]) => n === 1)[0]")
    picker.page.evaluate("([s, f]) => localStorage.setItem('advent24-demo', JSON.stringify(Object.assign(s, {cp: {[f]: {d: [0, 0]}}})))", [s, first])
    picker.open()
    picker.page.click("#bEx")
    cmd = picker.page.locator("#excmd").input_value()
    # export.py reads data.js like after a real run: one line, without the demo's starting picks
    open(os.path.join(picker.demo, "data.js"), "w", encoding="utf-8").write("window.DATA=" + json.dumps(data) + ";")

    fake = tmp_path / "bin"   # export.py opens the folder at the end; keep Finder out of the test
    fake.mkdir()
    for name in ("open", "xdg-open"):
        (fake / name).write_text("#!/bin/sh\nexit 0\n")
        (fake / name).chmod(stat.S_IRWXU)
    env = dict(os.environ, PATH=str(fake) + os.pathsep + os.environ["PATH"])
    r = subprocess.run(shlex.split(cmd), env=env, capture_output=True, text=True)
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

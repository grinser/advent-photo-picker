"""process.py --sizes: updates only the pixel size of photos read by an older version, without models or faces."""
import json, os, subprocess, sys
from PIL import Image
from tests.conftest import copy_code


def test_sizes_updates_width_and_height_only(tmp_path):
    code = copy_code(str(tmp_path / "picker"))
    photos = tmp_path / "photos"
    photos.mkdir()
    Image.new("RGB", (3000, 2000), "white").save(photos / "a.jpg")
    ex = Image.Exif()
    ex[274] = 6                                                # stored landscape, shown portrait
    Image.new("RGB", (4000, 3000), "white").save(photos / "b.jpg", exif=ex)
    work = os.path.join(code, "work")
    os.makedirs(work)
    old = [{"f": "a.jpg", "t": 1, "w": 1600, "h": 1067, "fa": [{"c": 0.9}], "pe": [1]},
           {"f": "b.jpg", "t": 2, "w": 1200, "h": 1600, "fa": []},
           {"f": "gone.jpg", "err": "missing"}]
    open(os.path.join(work, "results.jsonl"), "w").write("".join(json.dumps(r) + "\n" for r in old))
    open(os.path.join(work, "photos.txt"), "w").write(str(photos))
    env = {**os.environ, "PHOTOS": str(photos), "START": "2000-01-01"}
    out = subprocess.run([sys.executable, "process.py", "--sizes"], cwd=code, env=env, capture_output=True, text=True, check=True).stdout
    assert "Updated the size of 2 of 3 photos" in out
    rows = [json.loads(l) for l in open(os.path.join(work, "results.jsonl"))]
    assert (rows[0]["w"], rows[0]["h"]) == (3000, 2000) and (rows[1]["w"], rows[1]["h"]) == (3000, 4000)
    assert rows[0]["fa"] == old[0]["fa"] and rows[0]["pe"] == [1] and rows[2] == old[2]   # nothing else changes

"""Storage v2 (app/store.js): one pool, one entry per project; v1 stays as a backup. Ported from the PR 7 scripts."""
import json, re
from playwright.sync_api import expect
from tests.e2e.conftest import DEMO_KEY, DEMO_KEY2


def star_one(picker):
    """Stars the first photo that is not on the shortlist, which saves."""
    sel = picker.state()["sel"]
    i = picker.page.evaluate("s => +[...document.querySelectorAll('#main .t')].find(t => !s.includes(P[+t.dataset.i].f)).dataset.i", sel)
    picker.page.locator(f"#main .t[data-i='{i}'] [data-star]").click()


def put(picker, key, value):
    picker.page.evaluate("([k, v]) => localStorage.setItem(k, v)", [key, value if isinstance(value, str) else json.dumps(value)])


def load_file(picker, tmp_path, content, name="sel.json"):
    f = tmp_path / name
    f.write_text(content if isinstance(content, str) else json.dumps(content))
    if picker.page.locator("#ex").is_hidden():
        picker.page.click("#bEx")
    picker.page.set_input_files("#exLoad", str(f))


def test_first_save_migrates_v1_and_leaves_it(picker):
    picker.open()
    v1 = picker.page.evaluate("k => localStorage.getItem(k)", DEMO_KEY)
    assert picker.raw() is None                       # nothing written before the first change
    star_one(picker)
    flat, v2 = picker.state(), picker.raw()
    assert picker.page.evaluate("k => localStorage.getItem(k)", DEMO_KEY) == v1
    assert v2["v"] == 2 and v2["active"] == "advent" and v2["projects"]["advent"]["type"] == "advent"
    assert v2["pool"]["sel"] == flat["sel"] and v2["projects"]["advent"]["fin"] == flat["fin"]
    assert v2["projects"]["advent"]["cover"] == flat["cover"]
    assert "sel" not in v2["projects"]["advent"] and "fin" not in v2["pool"]
    put(picker, DEMO_KEY, {"sel": []})                # v1 no longer matters once v2 exists
    picker.open()
    assert picker.state() == flat


def test_unknown_projects_and_fields_survive_a_save(picker):
    picker.open()
    star_one(picker)
    j = picker.raw()
    j["projects"]["wall-x"] = {"type": "wall", "pages": [{"month": 1, "layout": "l4", "slots": [{"f": "IMG_9.JPG", "crop": [.5, .5]}, None]}]}
    j["future"], j["pool"]["extra"], j["ui"]["zoom"] = {"a": 1}, 7, 3
    put(picker, DEMO_KEY2, j)
    picker.open()
    star_one(picker)
    j = picker.raw()
    assert j["projects"]["wall-x"]["pages"][0]["slots"][0]["f"] == "IMG_9.JPG"
    assert j["future"] == {"a": 1} and j["pool"]["extra"] == 7 and j["ui"]["zoom"] == 3


def test_backup_file_round_trip(picker, tmp_path):
    picker.open()
    star_one(picker)
    j = picker.raw()
    j["projects"]["wall-x"] = {"type": "wall"}
    put(picker, DEMO_KEY2, j)
    picker.open()
    picker.page.click("#bEx")
    with picker.page.expect_download() as d:
        picker.page.click("#exJson")
    backup = json.loads(open(d.value.path(), encoding="utf-8").read())
    assert backup["v"] == 2 and "wall-x" in backup["projects"] and "advent" in backup["projects"]
    flat = picker.state()
    picker.page.evaluate("([k1, k2]) => { localStorage.removeItem(k2); localStorage.setItem(k1, '{\"sel\":[\"IMG_1002.JPG\"]}'); }", [DEMO_KEY, DEMO_KEY2])
    picker.open()
    load_file(picker, tmp_path, backup)
    picker.page.wait_for_function("n => state().sel.length === n", arg=len(flat["sel"]))
    assert picker.state() == flat
    assert "wall-x" in picker.raw()["projects"]


def test_v1_file_still_loads_and_keeps_other_projects(picker, tmp_path):
    picker.open()
    star_one(picker)
    j = picker.raw()
    j["projects"]["wall-x"] = {"type": "wall"}
    put(picker, DEMO_KEY2, j)
    picker.open()
    v1 = {"sel": ["IMG_1001.JPG", "IMG_1004.JPG", "IMG_9999.JPG"], "fin": ["IMG_1001.JPG", "IMG_9999.JPG"],
          "cover": "IMG_1004.JPG", "pin": {"IMG_1001.JPG": 5}, "cp": {"IMG_1001.JPG": {"d": [0.2, 0.3]}}}
    load_file(picker, tmp_path, v1)
    picker.page.wait_for_function("k => JSON.parse(localStorage.getItem(k)).pool.sel.length === 3", arg=DEMO_KEY2)
    j = picker.raw()
    assert "IMG_9999.JPG" in j["pool"]["sel"] and len(j["projects"]["advent"]["fin"]) == 2
    assert j["projects"]["advent"]["cover"] == "IMG_1004.JPG" and j["projects"]["advent"]["pin"]["IMG_1001.JPG"] == 5
    assert "wall-x" in j["projects"]


def test_partial_v2_file_is_refused(picker, tmp_path):
    picker.open()
    star_one(picker)
    before = picker.raw()
    with picker.page.expect_event("dialog") as d:
        load_file(picker, tmp_path, {"v": 2})
    d.value.dismiss()
    assert picker.raw() == before


def test_advent_only_backup_keeps_the_wall_project(picker, tmp_path):
    picker.open()
    star_one(picker)
    j = picker.raw()
    j["projects"]["wall"] = {"type": "wall", "pages": [{"month": 1}]}
    put(picker, DEMO_KEY2, j)
    picker.open()
    backup = json.loads(json.dumps(j))
    del backup["projects"]["wall"]
    backup["pool"]["sel"] = backup["pool"]["sel"][:5]
    load_file(picker, tmp_path, backup)
    picker.page.wait_for_function("k => JSON.parse(localStorage.getItem(k)).pool.sel.length === 5", arg=DEMO_KEY2)
    assert picker.raw()["projects"]["wall"] == {"type": "wall", "pages": [{"month": 1}]}


def test_unreadable_entries_are_never_overwritten(picker):
    picker.open()
    star_one(picker)
    good = picker.page.evaluate("k => localStorage.getItem(k)", DEMO_KEY2)
    for raw in (json.dumps({"v": 3, "x": 1}), good[:50], json.dumps({"v": 2, "pool": {"sel": []}, "projects": {"wall": {}}})):
        put(picker, DEMO_KEY2, raw)
        picker.open()
        star_one(picker)
        expect(picker.page.locator("#toast")).to_have_text(re.compile("neueren Version|newer version"))
        assert picker.page.evaluate("k => localStorage.getItem(k)", DEMO_KEY2) == raw


def test_wrong_types_in_v2_load_without_errors(picker):
    picker.open()
    star_one(picker)
    j = picker.raw()
    j["places"], j["people"]["merge"], j["pool"]["seen"], j["pool"]["rej"], j["ui"]["plain"] = "x", None, 5, "a", "yes"
    put(picker, DEMO_KEY2, j)
    picker.open()
    star_one(picker)            # the picker fixture fails the test on any page error
    assert picker.raw()["v"] == 2

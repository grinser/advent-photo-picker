"""Saved picks: they must survive another photo set and a loaded selection file. Ported from the PR 5 scripts."""
import json, re


def test_picks_survive_another_photo_set(picker):
    """Open the page once with only part of the photos, click once, then load the full set again: nothing is lost."""
    picker.open()
    before = picker.state()
    data_js = picker.demo + "/data.js"
    full = open(data_js, encoding="utf-8").read()
    head, rest = full.split("\n", 1)                   # line 1: window.DATA=...; line 2: the demo's starting picks
    data = json.loads(head[len("window.DATA="):-1])
    data["photos"] = data["photos"][60:]               # "another photo set": only the last 48 photos
    data["gen"] = "other set"
    open(data_js, "w", encoding="utf-8").write("window.DATA=" + json.dumps(data) + ";\n" + rest)

    picker.page.reload()
    picker.page.wait_for_selector("#main .t")
    assert picker.page.locator("#toast").is_visible()  # tells the person that picks are missing here
    new = picker.page.evaluate("sel => [...document.querySelectorAll('#main .t')].map(t => P[+t.dataset.i].f)"
                               ".find(f => !sel.includes(f))", before["sel"])
    i = picker.page.evaluate("f => P.findIndex(p => p.f === f)", new)
    picker.page.locator(f"#main .t[data-i='{i}'] [data-star]").click()   # one change, which saves

    open(data_js, "w", encoding="utf-8").write(full)
    picker.page.reload()
    picker.page.wait_for_selector("#main .t")
    after = picker.state()
    assert sorted(after["sel"]) == sorted(before["sel"] + [new])
    for k in ("fin", "rej"):
        assert sorted(after[k]) == sorted(before[k]), k
    assert before["pin"].items() <= after["pin"].items()
    assert before["cover"] in [after["cover"]] + after.get("kcover", [])


def test_load_selection_file(picker, tmp_path):
    """"Load selection" takes a saved file, keeps unknown photos for later and drops values that do not fit."""
    picker.open()
    s = picker.saved()
    first = picker.page.evaluate("() => P[0].f")
    s["sel"].append("IMG_9999.JPG")
    s["cp"] = {first: {"d": [0.2, 0.3]}, "IMG_9999.JPG": {"d": [0.4, 0.4]}, "bad": 5}
    s["pin"] = {s["fin"][0]: 3}
    f = tmp_path / "selection.json"
    f.write_text(json.dumps(s))
    picker.page.on("dialog", lambda d: (picker.problems.append("dialog: " + d.message), d.dismiss()))
    picker.page.click("#bEx")
    picker.page.set_input_files("#exLoad", str(f))
    picker.page.wait_for_function("() => (JSON.parse(localStorage.getItem('advent24-demo')).cp || {}).bad === undefined"
                                  " && 'IMG_9999.JPG' in (JSON.parse(localStorage.getItem('advent24-demo')).cp || {})")
    r = picker.saved()
    assert "IMG_9999.JPG" in r["sel"]                  # kept for another photo set
    assert r["cp"][first] == {"d": [0.2, 0.3]}
    assert "bad" not in r["cp"]
    assert r["pin"] == {s["fin"][0]: 3}


def test_broken_selection_file_is_refused(picker, tmp_path):
    picker.open()
    before = picker.saved()
    f = tmp_path / "broken.json"
    f.write_text("{not json")
    picker.page.click("#bEx")
    with picker.page.expect_event("dialog") as d:
        picker.page.set_input_files("#exLoad", str(f))
    assert re.search("nicht lesbar|Can't read", d.value.message)
    d.value.dismiss()
    assert picker.saved() == before


def test_save_selection_downloads_json(picker):
    picker.open()
    picker.page.click("#bEx")
    with picker.page.expect_download() as d:
        picker.page.click("#exJson")
    saved = json.loads(open(d.value.path(), encoding="utf-8").read())
    assert saved["fin"] == picker.state()["fin"]

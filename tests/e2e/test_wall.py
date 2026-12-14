"""Wall calendar (app/wall.js): project switch, pages, placing, and that the Advent calendar never changes from it."""
import json, pathlib
from tests.e2e.conftest import DEMO_KEY2

WID = "wall-2027"  # demo photos end in 2026


def advent(picker):
    v = picker.raw()
    return json.dumps(v["projects"]["advent"], sort_keys=True) if v else None


def to_wall(picker):
    picker.open()
    picker.page.evaluate("() => save()")  # make sure storage v2 exists, so the Advent part can be compared
    before = advent(picker)
    picker.page.select_option("#sProj", WID)
    return before


def pages(picker):
    return picker.raw()["projects"][WID]["pages"]


def test_switch_shows_13_pages_and_survives_reload(picker):
    to_wall(picker)
    assert "Wandkalender 2027" in picker.text("#h1")
    picker.page.click("#bFin")
    assert picker.page.locator(".pg").count() == 13
    picker.page.reload()
    assert picker.raw()["active"] == WID and "Wandkalender" in picker.text("#h1")


def test_suggestion_drag_and_layout_keep_every_photo(picker):
    before = to_wall(picker)
    picker.page.click("#bFin")
    picker.page.locator('.pg[data-pg="4"] .sg').first.click()
    picker.page.locator('.pg[data-pg="4"] .sg').first.click()
    apr = [s["f"] for s in pages(picker)[4]["slots"] if s]
    assert len(apr) == 2
    picker.page.drag_and_drop('[data-slot="4:1"]', '[data-slot="4:0"]')
    assert [s["f"] for s in pages(picker)[4]["slots"][:2]] == apr[::-1]
    picker.page.select_option('.pg[data-pg="4"] select', "m1")
    assert pages(picker)[4]["slots"][0] and picker.page.locator('.pg[data-pg="4"] .over .slot').count() == 1
    picker.page.select_option('.pg[data-pg="3"] select', "m4b")
    assert advent(picker) == before


def test_layout_shrink_moves_photos_forward_before_listing_them(picker):
    to_wall(picker)
    picker.page.evaluate("""() => { const w = wp(); const f = [...sel][0]; w.pages[2].slots = [null, {f}, null, null]; save(); }""")
    picker.page.click("#bFin")
    picker.page.select_option('.pg[data-pg="2"] select', "m1")
    s = pages(picker)[2]["slots"]
    assert s[0] and not any(s[1:])


def test_advent_doors_crops_and_cover_never_change_from_the_wall(picker):
    before = to_wall(picker)
    door = picker.page.evaluate("() => [...fin][0]")
    i = picker.page.evaluate("f => byName.get(f).i", door)
    picker.page.click("#bAll")
    tile = picker.page.locator(f"#main .t[data-i='{i}']")
    tile.locator("[data-star]").click()                       # unstar: refused
    assert "Adventkalender" in picker.text("#toast")
    tile.click()                                              # large view
    assert picker.page.locator("#crop").is_hidden() and picker.page.locator("#lCrop").is_hidden()
    for k in ["x", " ", "z", "t", "f", "t"]:                  # reject, star, crop mode, cover page twice, own month
        picker.page.keyboard.press(k)
    picker.page.dispatch_event("#crop", "dblclick")
    picker.page.keyboard.press("Escape")
    assert advent(picker) == before
    assert door in picker.state()["sel"] and door in picker.state()["fin"]


def test_placed_photo_shows_its_page_and_needs_removing_first(picker):
    to_wall(picker)
    picker.page.click("#bAll")
    t = picker.page.locator("#main .t:not(.fin)").nth(2)
    i = t.get_attribute("data-i")
    t.locator("[data-door]").click()
    m = picker.page.evaluate("i => wallWhere(P[i].f).m", int(i))
    assert picker.page.locator(f"#main .t[data-i='{i}'] .door").text_content() == picker.page.evaluate("m => pageShort(m)", m)
    picker.page.select_option("#sProj", "advent")
    picker.page.locator(f"#main .t[data-i='{i}'] [data-star]").click()   # unstar in Advent: refused, it is on a page
    assert "Wandkalender" in picker.text("#toast")
    assert picker.page.evaluate("i => sel.has(P[i].f)", int(i))


def test_newer_photos_keep_the_existing_wall_project(picker):
    to_wall(picker)
    picker.page.click("#bFin")
    picker.page.locator('.pg[data-pg="4"] .sg').first.click()
    # a photo from a later year arrives: the project id must not change
    dj = pathlib.Path(picker.demo, "data.js")
    data = dj.read_text()
    assert '"t":1795353000' in data
    dj.write_text(data.replace('"t":1795353000', '"t":1830000000', 1))
    picker.page.reload()
    assert picker.page.evaluate("() => WID") == WID
    assert picker.raw()["active"] == WID and any(pages(picker)[4]["slots"])


def test_recommended_order_puts_blurry_last(picker):
    picker.open()
    picker.page.select_option("#sSort", "r") if picker.page.locator("#sSort").is_visible() else picker.page.evaluate("() => { F.sort = 'r'; render(); }")
    sc = picker.page.evaluate("() => vis.map(p => [rankScore(p), p.s])")
    assert all(a[0] >= b[0] for a, b in zip(sc, sc[1:]))
    blurry = [k for k, (_, s) in enumerate(sc) if s < 30]
    sharp = [k for k, (_, s) in enumerate(sc) if s >= 30]
    assert not blurry or not sharp or min(blurry) > max(sharp)


def test_advent_photos_are_never_suggested_but_can_be_placed(picker):
    to_wall(picker)
    picker.page.click("#bFin")
    adv = set(picker.page.evaluate("() => [...fin, cover].filter(Boolean)"))
    assert adv, "demo needs Advent doors"
    sugg = picker.page.evaluate("() => [...document.querySelectorAll('.sg')].map(b => P[+b.dataset.sug].f)")
    assert sugg and not adv & set(sugg)
    f = sorted(adv)[0]
    picker.page.evaluate("f => wallPlace(byName.get(f), photoMonth(byName.get(f)))", f)
    assert any(s and s["f"] == f for pg in pages(picker) for s in pg["slots"])


def test_month_headers_count_the_page_not_doors(picker):
    to_wall(picker)
    picker.page.click("#bAll")
    hs = picker.page.locator("[data-hs]").all_text_contents()
    assert hs and all("auf der Seite" in h and "Türchen" not in h for h in hs)


def test_a4_layouts_frames_and_print_quality(picker):
    to_wall(picker)
    # an old entry without a layout id gets one that matches its photo count
    picker.page.evaluate("() => { const w = V2.projects[WID]; w.pages[5] = {m: 5, n: 3, slots: [null, null, null, null]}; wallOk = false; save(); }")
    picker.page.click("#bFin")
    assert picker.page.evaluate("() => wp().pages[5].lay") == "m3"
    picker.page.select_option('.pg[data-pg="4"] select', "m4b")
    assert pages(picker)[4]["lay"] == "m4b" and pages(picker)[4]["n"] == 4
    picker.page.locator('.pg[data-pg="4"] .sg').first.click()
    slot = picker.page.locator('.pg[data-pg="4"] [data-slot="4:0"]')
    assert slot.locator(".qb").count() == 1
    box, sheet = slot.bounding_box(), picker.page.locator('.pg[data-pg="4"] .sheet').bounding_box()
    assert abs(box["width"] / sheet["width"] - 0.92) < 0.02          # the big frame spans the page width
    assert abs(sheet["height"] / sheet["width"] - 297 / 210) < 0.02   # A4 portrait
    # dpi: a 4032 px wide photo in a 19.3 cm wide frame is good, a 1024 px one is low
    assert picker.page.evaluate("() => [dpiLevel(slotDpi({w: 4032, h: 3024}, LAYOUTS.m4b.r[0])), dpiLevel(slotDpi({w: 1024, h: 768}, LAYOUTS.m4b.r[0]))]") == [2, 0]

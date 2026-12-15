"""Page editor of the wall calendar (app/wallpage.js): suggestions, keys, drag and drop, crop in the frame."""
from tests.e2e.test_wall import WID, advent, frame, go_page, pages, to_wall


def slots(picker, m):
    return [s and s["f"] for s in pages(picker)[m]["slots"]]


def test_empty_frames_are_prefilled_and_accepted_as_a_page(picker):
    before = to_wall(picker)
    go_page(picker, 4)
    n = picker.page.evaluate("() => wp().pages[4].n")
    ghosts = picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4]).slice(0, wp().pages[4].n)")
    assert picker.page.locator(".sheet.big .fr.ghost").count() == sum(1 for g in ghosts if g) > 0
    assert len(set(g for g in ghosts if g)) == sum(1 for g in ghosts if g)   # no photo twice on a page
    assert not any(slots(picker, 4))                                            # suggestions are not saved
    picker.page.click("[data-wacc]")
    assert slots(picker, 4)[:n] == ghosts
    assert advent(picker) == before


def test_keys_walk_the_grid_and_the_suggestion_follows(picker):
    to_wall(picker)
    go_page(picker, 4)
    picker.page.evaluate("() => wSetK(0)")
    first = picker.page.evaluate("() => vis[WE.alt].f")
    picker.page.keyboard.press("ArrowRight")
    second = picker.page.evaluate("() => vis[WE.alt].f")
    assert second != first and picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4])[0]") == second
    picker.page.keyboard.press("Enter")                       # accept: frame 1 gets it, the next empty frame is chosen
    assert slots(picker, 4)[0] == second and picker.page.evaluate("() => WE.k") == 1
    picker.page.keyboard.press("2")
    assert picker.page.evaluate("() => WE.k") == 1
    picker.page.keyboard.press("PageDown")
    assert picker.page.evaluate("() => WE.m") == 5
    picker.page.keyboard.press("]")
    assert picker.page.evaluate("() => WE.m") == 6
    picker.page.keyboard.press("Escape")
    assert picker.page.locator(".wovp").count() == 13
    picker.page.locator('.wovp[data-wpg="4"]').click()
    assert picker.page.evaluate("() => WE.m") == 4
    picker.page.keyboard.press("1")
    picker.page.keyboard.press("Delete")
    assert slots(picker, 4)[0] is None


def test_drag_a_photo_into_a_frame_and_swap_with_the_grip(picker):
    to_wall(picker)
    go_page(picker, 4)
    f = picker.page.evaluate("() => vis[2].f")
    picker.page.drag_and_drop(".wgrid .wc >> nth=2", '.sheet.big .fr[data-k="1"]')
    assert slots(picker, 4)[1] == f
    picker.page.evaluate("() => wSetK(1)")
    assert frame(picker, 1).get_attribute("class").split().count("crop") == 1
    g0 = picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4])[0]")
    picker.page.drag_and_drop('.sheet.big .fr[data-k="1"] .gr', '.sheet.big .fr[data-k="0"]')
    s = slots(picker, 4)
    assert s[0] == f and s[1] is None
    assert picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4])[1]") == g0   # the suggestion moved over


def test_crop_in_the_frame_pans_zooms_warns_and_survives_reload(picker):
    to_wall(picker)
    go_page(picker, 4)
    picker.page.select_option("select[data-lay]", "m1")       # one big frame: low resolution shows quickly
    picker.page.evaluate("() => wSetK(0)")
    low = picker.page.evaluate("() => vis.reduce((a, p) => slotDpi(p, LAYOUTS.m1.r[0]) < slotDpi(a, LAYOUTS.m1.r[0]) ? p : a).f")
    picker.page.evaluate("f => wallPut(byName.get(f), 4, 0)", low)
    fr = frame(picker, 0)
    assert "crop" in fr.get_attribute("class") and picker.page.locator(".ftb").count() == 1
    b = fr.bounding_box()
    picker.page.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    picker.page.mouse.down()
    picker.page.mouse.move(b["x"] + b["width"] / 2 - 40, b["y"] + b["height"] / 2 - 30, steps=4)
    picker.page.mouse.up()
    s = pages(picker)[4]["slots"][0]
    assert s["x"] > 50 and s["y"] > 50 and s.get("z", 1) == 1
    picker.page.mouse.wheel(0, -200)
    picker.page.wait_for_timeout(400)
    assert pages(picker)[4]["slots"][0]["z"] > 1.2
    for _ in range(20):
        picker.page.click('.ftb [data-wz="1"]')
    s = pages(picker)[4]["slots"][0]
    assert s["z"] == 3
    lv = picker.page.evaluate("() => { const s = wp().pages[4].slots[0]; return dpiLevel(effDpi(byName.get(s.f), LAYOUTS.m1.r[0], s)); }")
    assert lv < 2 and frame(picker, 0).locator(f".qbar.q{lv}").count() == 1
    assert frame(picker, 0).locator(".warn").count() == (1 if lv == 0 else 0)
    picker.page.reload()
    assert pages(picker)[4]["slots"][0] == s
    go_page(picker, 4)
    picker.page.evaluate("() => wSetK(0)")
    picker.page.click('.ftb [data-wz="0"]')
    assert pages(picker)[4]["slots"][0] == {"f": low}
    picker.page.click(".ftb [data-unslot]")
    assert slots(picker, 4)[0] is None


def test_varied_layouts_never_repeat_and_keep_pages_with_photos(picker):
    to_wall(picker)
    go_page(picker, 3)
    picker.page.locator(".wc").first.click()
    lay3 = pages(picker)[3]["lay"]
    picker.page.keyboard.press("Escape")
    picker.page.click("[data-wlays]")
    lays = [p["lay"] for p in pages(picker)]
    assert lays[3] == lay3
    assert all(lays[m] != lays[m + 1] for m in range(1, 12)), lays
    assert len(set(lays[1:])) >= 4
    assert picker.raw()["active"] == WID

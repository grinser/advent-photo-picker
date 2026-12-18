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


def go_page(picker, m):
    """Page editor of page m (0 = cover)."""
    if not picker.page.locator(".wed, .wov").count():
        picker.page.click("#bFin")
    picker.page.evaluate("m => wGo(m)", m)


def frame(picker, k):
    return picker.page.locator(f'.sheet.big .fr[data-k="{k}"]')


def test_switch_shows_13_pages_and_survives_reload(picker):
    to_wall(picker)
    assert "Wandkalender 2027" in picker.text("#h1")
    picker.page.click("#bFin")
    assert picker.page.locator(".wed .sheet.big").count() == 1
    picker.page.keyboard.press("Escape")                      # all pages
    assert picker.page.locator(".wovp").count() == 13
    picker.page.reload()
    assert picker.raw()["active"] == WID and "Wandkalender" in picker.text("#h1")


def test_suggestion_drag_and_layout_keep_every_photo(picker):
    before = to_wall(picker)
    go_page(picker, 4)
    picker.page.locator(".wc").first.click()
    picker.page.locator(".wc").first.click()
    apr = [s["f"] for s in pages(picker)[4]["slots"] if s]
    assert len(apr) == 2
    picker.page.drag_and_drop('.sheet.big .fr[data-k="1"]', '.sheet.big .fr[data-k="0"]')
    assert [s["f"] for s in pages(picker)[4]["slots"][:2]] == apr[::-1]
    picker.page.select_option("select[data-lay]", "m1")
    assert pages(picker)[4]["slots"][0] and picker.page.locator(".over .ovs").count() == 1
    go_page(picker, 3)
    picker.page.select_option("select[data-lay]", "m4b")
    assert advent(picker) == before


def test_layout_shrink_moves_photos_forward_before_listing_them(picker):
    to_wall(picker)
    picker.page.evaluate("""() => { const w = wp(); const f = [...sel][0]; w.pages[2].slots = [null, {f}, null, null]; save(); }""")
    go_page(picker, 2)
    picker.page.select_option("select[data-lay]", "m1")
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
    go_page(picker, 4)
    picker.page.locator(".wc").first.click()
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


def test_advent_photos_are_listed_but_never_suggested_in_a_frame(picker):
    to_wall(picker)
    picker.page.click("#bFin")
    adv = set(picker.page.evaluate("() => [...fin, cover].filter(Boolean)"))
    assert adv, "demo needs Advent doors"
    listed, ghosts = picker.page.evaluate("""() => { const w = wp(), l = [], g = [];
      w.pages.forEach(pg => { for (let k = 0; k < pg.n; k++) wCands(w, pg, k).forEach(p => l.push(p.f)); ghostsOf(w, pg).forEach(f => f && g.push(f)); });
      return [l, g]; }""")
    assert adv & set(listed), "Advent photos stand in the list, sorted in with the others"
    assert ghosts and not adv & set(ghosts), "but never as a suggestion in a frame"
    go_page(picker, 4)
    badges = picker.page.locator("#main .wc .adv")
    if badges.count():
        assert badges.first.inner_text().startswith("Advent")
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
    # (the rule that varies empty pages' layouts is off here, so the repaired value is what the page shows)
    picker.page.evaluate("() => { S.rules = {layouts: {an: false}}; const w = V2.projects[WID]; w.pages[5] = {m: 5, n: 3, slots: [null, null, null, null]}; wallOk = false; save(); }")
    picker.page.click("#bFin")
    assert picker.page.evaluate("() => wp().pages[5].lay") == "m3"
    go_page(picker, 4)
    picker.page.select_option("select[data-lay]", "m4b")
    assert pages(picker)[4]["lay"] == "m4b" and pages(picker)[4]["n"] == 4
    picker.page.evaluate("() => wSetK(0)")
    picker.page.locator(".wc").first.click()
    slot = frame(picker, 0)
    box, sheet = slot.bounding_box(), picker.page.locator(".sheet.big").bounding_box()
    assert abs(box["width"] / sheet["width"] - 0.92) < 0.02          # the big frame spans the page width
    assert abs(sheet["height"] / sheet["width"] - 297 / 210) < 0.02   # A4 portrait
    lv = picker.page.evaluate("() => { const p = byName.get(wp().pages[4].slots[0].f); return dpiLevel(slotDpi(p, LAYOUTS.m4b.r[0])); }")
    assert slot.locator(f".qbar.q{lv}").count() == (1 if lv < 2 else 0)
    # dpi on a full-page frame (19.4 × 24.6 cm): 12 MP is good, 3024 × 4032 portrait is good, 1024 × 768 is low
    assert picker.page.evaluate("() => [{w: 4032, h: 3024}, {w: 3024, h: 4032}, {w: 1024, h: 768}].map(p => dpiLevel(slotDpi(p, LAYOUTS.m1.r[0])))") == [2, 2, 0]


def test_layout_geometry_stays_on_the_page(picker):
    picker.open()
    bad = picker.page.evaluate("""() => {
      const out = [];
      for (const [id, L0] of Object.entries(LAYOUTS)) {
        const r = L0.r;
        r.forEach((a, i) => {
          if (a[0] < 0 || a[1] < 0 || a[0] + a[2] > 1.0001 || a[1] + a[3] > (L0.k === "c" ? 1 : CAL_TOP + 0.0001)) out.push(id + " out " + i);
          r.forEach((b, j) => { if (j > i && a[0] < b[0] + b[2] - 1e-4 && b[0] < a[0] + a[2] - 1e-4 && a[1] < b[1] + b[3] - 1e-4 && b[1] < a[1] + a[3] - 1e-4) out.push(id + " overlap " + i + "/" + j); });
        });
      }
      return out; }""")
    assert bad == []


def test_old_and_broken_layout_entries_are_repaired_without_losing_photos(picker):
    to_wall(picker)
    f = picker.page.evaluate("() => [...sel].slice(0, 3)")
    picker.page.evaluate("""f => { const w = V2.projects[WID];
      w.pages[0] = {m: 0, n: 3, slots: [{f: f[0]}, {f: f[1]}, {f: f[2]}, null]};
      w.pages[6] = {m: 6, n: 4, lay: "constructor", slots: [null, null, null, null]};
      w.pages[7] = {m: 7, n: 1, lay: "c2", slots: [null, null, null, null]};
      S.rules = {layouts: {an: false}}; wallOk = false; save(); }""", f)
    picker.page.click("#bFin")
    got = picker.page.evaluate("() => wp().pages.map(p => p.lay)")
    assert got[0] == "m3" and got[6] == "m4" and got[7] == "m1"
    assert [s["f"] for s in picker.page.evaluate("() => wp().pages[0].slots") if s] == f
    go_page(picker, 0)
    assert picker.page.locator("select[data-lay]").input_value() == "m3"


def test_neighbour_months_are_suggested_after_the_page_month(picker):
    to_wall(picker)
    res = []
    for m in range(1, 13):
        go_page(picker, m)
        res.append(picker.page.evaluate("""m => ({m, ms: [...document.querySelectorAll('.wc')].map(b => photoMonth(P[+b.dataset.wc])),
          badges: document.querySelectorAll('.wc .nbm').length})""", m))
    for r in res:
        m = r["m"]
        assert all((x - m) % 12 in (0, 1, 11) for x in r["ms"])
        assert r["badges"] == sum(1 for x in r["ms"] if x != m)
    assert any(r["badges"] for r in res), "demo should have at least one neighbour suggestion"


def test_gallery_filters_advent_only_or_without_advent(picker):
    to_wall(picker)
    picker.page.click("#bAll")
    adv = set(picker.page.evaluate("() => [...fin, cover].filter(Boolean)"))
    shown = lambda: set(picker.page.evaluate("() => vis.map(p => p.f)"))
    picker.page.click("#bFilter")
    picker.page.click("#bOnlyAdv")
    assert shown() and shown() <= adv
    picker.page.click("#bNoAdv")                                   # the two exclude each other
    assert picker.page.evaluate("() => [F.noadv, F.onlyadv]") == [True, False]
    assert shown() and not shown() & adv


def test_page_editor_advent_filter(picker):
    to_wall(picker)
    go_page(picker, 1)
    adv = set(picker.page.evaluate("() => [...fin, cover].filter(Boolean)"))
    listed = lambda: set(picker.page.evaluate("() => vis.map(p => p.f)"))
    assert listed() & adv and listed() - adv
    picker.page.click(".wrh [data-wadv='only']")
    assert listed() and listed() <= adv
    picker.page.click(".wrh [data-wadv='no']")
    assert listed() and not listed() & adv
    picker.page.click(".wrh [data-wadv='']")
    assert listed() & adv

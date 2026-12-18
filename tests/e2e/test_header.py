"""Header and sidebar: the doors as a calendar bar at the top, "Who is in it?" below it, and on the left the views,
months and places. On a phone the views become a bar at the bottom and the months a strip."""


def box(picker, sel):
    return picker.page.locator(sel).bounding_box()


def test_calendar_bar_shows_the_doors_and_opens_them(picker):
    picker.open()
    page = picker.page
    n = page.evaluate("() => fin.size")
    assert page.locator("#cal .slot.full").count() == n
    assert page.locator("#cal .slot").count() == 24
    assert picker.text("#cal .calnum").startswith(str(n))
    assert page.locator("#cal .cover:not(.none) img").count() == (1 if page.evaluate("() => !!cover") else 0)
    page.click("#cal .calnum")
    assert page.evaluate("() => F.fin")
    assert picker.tiles() == n + (1 if page.evaluate("() => !!cover") else 0)  # the cover stands on top, also when it is a door
    page.click("#cal .calnum")
    assert page.evaluate("() => F.fin")  # no toggling back and forth
    f = page.get_attribute("#cal .slot.full >> nth=2", "data-lbf")
    page.click("#cal .slot.full >> nth=2")  # a door picture opens that photo
    assert page.locator("#lb").is_visible() and page.evaluate("() => cur.f") == f


def test_export_button_says_what_is_missing(picker):
    picker.open()
    page = picker.page
    missing = page.evaluate("() => MAX - fin.size")
    assert page.locator("#bEx.wait").count() == 1
    assert f"noch {missing} Türchen" in picker.text("#bEx")
    page.evaluate("() => { P.filter(p => !isOut(p)).slice(0, 40).forEach(p => { if (fin.size < MAX) { sel.add(p.f); fin.add(p.f); } }); cover = cover || [...fin][0]; save(); render(); }")
    assert page.locator("#bEx.pri").count() == 1 and picker.text("#bEx") == "Export …"
    page.click("#bEx")
    assert page.locator("#ex").is_visible()


def test_sidebar_months_filter_and_show_their_doors(picker):
    picker.open()
    page = picker.page
    k = page.evaluate("() => ym(byName.get([...fin][0]))")
    doors = page.evaluate("k => [...fin].filter(f => ym(byName.get(f)) === k).length", k)
    assert page.locator(f'#months .mo[data-m="{k}"] .dts img').count() == (doors if doors <= 3 else 2)
    if doors > 3:
        assert picker.text(f'#months .mo[data-m="{k}"] .dts i') == f"+{doors - 2}"
    page.click(f'#months .mo[data-m="{k}"]')
    assert page.evaluate("() => F.month") == k
    assert page.locator('#months .mo.all:not(.on)').is_visible()  # way back to all months
    b = box(picker, f'#months .mo[data-m="{k}"]')
    page.mouse.click(b["x"] + 20, b["y"] + 8)  # a second click on the same spot clears it: nothing moved
    assert page.evaluate("() => F.month") == "" and page.locator('#months .mo.all.on').count() == 1
    empty = page.evaluate("() => months.filter(k => ![...sel].some(f => ym(byName.get(f)) === k))")
    assert page.locator("#months .mo.dim").count() == len(empty)


def test_sidebar_places_and_views(picker):
    picker.open()
    page = picker.page
    page.locator("#places .pl:not(.all)").first.click()
    assert page.evaluate("() => F.place") != ""
    page.click("#places .pl.all")
    assert page.evaluate("() => F.place") == ""
    page.click("#bOnly")
    assert page.evaluate("() => F.only") and page.locator("#bOnly.on").count() == 1
    assert picker.tiles() == page.evaluate("() => sel.size")


def test_sidebar_stays_below_the_header(picker):
    picker.open()
    page = picker.page
    page.evaluate("() => scrollTo(0, 2000)")
    page.wait_for_timeout(100)
    assert abs(box(picker, "#side")["y"] - box(picker, "#hd")["height"]) <= 1
    assert box(picker, "#side .tabs")["y"] > 0


def test_phone_layout(picker):
    page = picker.page
    page.set_viewport_size({"width": 390, "height": 844})
    picker.open()
    assert not page.locator("#side h2").first.is_visible() and not page.locator("#bEx").is_visible()
    bar = box(picker, "#tabs1")
    assert abs(bar["y"] + bar["height"] - 844) <= 1  # the views sit at the bottom
    assert not page.locator("#foot").is_visible()  # no status bar: tile size is in ⚙ and under two fingers
    for sel in ["#bFilter", "#bGear"]:  # nothing in the header runs off the screen
        b = box(picker, sel)
        assert b["x"] + b["width"] <= 390
    assert page.locator("#cal .bar").is_visible()
    page.click("#tabs1 .exm")
    assert page.locator("#ex").is_visible()


def test_header_fits_between_phone_and_desktop(picker):
    page = picker.page
    for w in [820, 960, 1100]:
        page.set_viewport_size({"width": w, "height": 800})
        picker.open()
        cal, ex = box(picker, "#cal"), box(picker, "#bEx")
        assert cal["x"] + cal["width"] <= ex["x"], w


def test_phone_calendar_bar_uses_the_row(picker):
    page = picker.page
    page.set_viewport_size({"width": 390, "height": 844})
    picker.open()
    assert box(picker, "#cal")["width"] > 200


def test_keyboard_keeps_focus_on_a_month(picker):
    picker.open()
    page = picker.page
    page.focus('#months .mo[data-m]:not([data-m=""])')
    k = page.evaluate("() => document.activeElement.dataset.m")
    page.keyboard.press("Enter")
    assert page.evaluate("() => F.month") == k
    assert page.evaluate("() => document.activeElement.dataset.m") == k


def test_more_than_24_doors(picker):
    picker.open()
    page = picker.page
    page.evaluate("() => { P.filter(p => !isOut(p)).slice(0, 40).forEach(p => { sel.add(p.f); fin.add(p.f); }); save(); render(); }")
    over = page.evaluate("() => fin.size - MAX")
    assert over > 0 and page.locator("#cal .slot.full").count() == 24
    assert page.locator("#cal .calnum.over").count() == 1 and f"{over} zu viel" in picker.text("#cal .calnum")
    assert page.locator("#bEx.wait").count() == 1 and f"{over} Türchen zu viel" in picker.text("#bEx")


def test_english_header(picker):
    picker.open(lang="en")
    assert "Who is in it?" in picker.text("#persons")
    assert "of 24 doors" in picker.text("#cal") and "doors to go" in picker.text("#bEx")
    assert "All photos" in picker.text("#bAll")


PINCH = """([a, b]) => {  // two fingers on the gallery, from a px apart to b px apart
  const m = document.getElementById('main'), y = 400;
  const tl = d => [new Touch({identifier: 1, target: m, clientX: 195 - d / 2, clientY: y}), new Touch({identifier: 2, target: m, clientX: 195 + d / 2, clientY: y})];
  const fire = (type, ts) => m.dispatchEvent(new TouchEvent(type, {touches: ts, targetTouches: ts, changedTouches: ts, bubbles: true}));
  fire('touchstart', tl(a)); fire('touchmove', tl((a + b) / 2)); fire('touchmove', tl(b)); fire('touchend', []);
  return getComputedStyle(document.querySelector('#main .grid')).gridTemplateColumns.split(' ').length;
}"""


def test_phone_tile_size_by_pinch_and_in_settings(picker):
    page = picker.page
    page.set_viewport_size({"width": 390, "height": 844})
    picker.open()
    page.evaluate("() => setTileStep(0)")
    assert page.evaluate(PINCH, [100, 200]) == 2  # fingers apart: larger tiles
    assert page.evaluate(PINCH, [200, 100]) == 3  # together: smaller tiles again
    page.click("#bGear")
    assert page.locator("#gp #tszR").is_visible() and page.locator("#gp #stat").is_visible()
    page.set_viewport_size({"width": 1280, "height": 900})  # back on a wide window the status bar returns
    page.wait_for_timeout(100)
    assert page.locator("#foot #tszR").is_visible()


def test_sidebar_does_not_jump_when_doors_change(picker):
    """Every month row has the same height, so a new door or a door count of 0 or 9 moves nothing below it."""
    picker.open()
    page = picker.page
    tops = "() => [...document.querySelectorAll('#months .mo')].map(e => [Math.round(e.getBoundingClientRect().top), Math.round(e.getBoundingClientRect().height)])"
    before = page.evaluate(tops)
    assert len({h for _, h in before}) == 1
    side = page.evaluate("() => document.getElementById('side').getBoundingClientRect().top")
    page.evaluate("() => { P.filter(p => !isOut(p)).forEach(p => { if (fin.size < MAX) { sel.add(p.f); fin.add(p.f); } }); cover = cover || [...fin][0]; save(); render(); }")
    assert page.locator("#bEx.pri").count() == 1
    assert page.evaluate(tops) == before
    assert page.evaluate("() => document.getElementById('side').getBoundingClientRect().top") == side
    page.evaluate("() => { fin.clear(); cover = null; save(); render(); }")
    assert page.evaluate(tops) == before


def test_page_editor_keeps_sidebar_and_people_row(picker):
    """Wall calendar: opening a page changes neither the sidebar width nor the height of the rows."""
    picker.open()
    page = picker.page
    page.select_option("#sProj", "wall-2027")
    box = lambda: page.evaluate("() => [document.getElementById('side').getBoundingClientRect().width, document.getElementById('frow').offsetHeight, document.getElementById('months').offsetHeight > 0]")
    gallery = box()
    page.click('#cal [data-page="5"]')
    assert page.evaluate("() => document.body.classList.contains('wpage')")
    assert box() == gallery


def test_page_editor_lists_pages_and_folds_away(picker):
    """Wall calendar page editor: the sidebar lists the 13 pages, a click opens one, ☰ folds the sidebar and the choice is kept."""
    picker.open()
    page = picker.page
    page.select_option("#sProj", "wall-2027")
    page.click('#cal [data-page="5"]')
    assert page.locator("#months [data-wpgs]").count() == 13
    assert page.locator('#months [data-wpgs="5"].on').count() == 1
    assert not page.locator("#persons").is_visible() and not page.locator("#plsec").is_visible()
    assert not page.locator("#bFilter").is_visible() and page.locator("#bGear").is_visible()  # no filters here, settings stay
    page.click('#months [data-wpgs="7"]')
    assert page.evaluate("() => WE.m") == 7
    width = page.evaluate("() => document.getElementById('col').getBoundingClientRect().width")
    page.click("#main [data-wside]")
    assert not page.locator("#side").is_visible()
    assert page.evaluate("() => document.getElementById('col').getBoundingClientRect().width") > width + 150
    page.reload()
    assert page.evaluate("() => document.body.classList.contains('sideoff')")
    page.click("#main [data-wside]")
    assert page.locator("#side").is_visible()
    page.click("#bAll")  # the gallery keeps its sidebar and month list
    assert page.locator("#side").is_visible() and page.locator("#months [data-m]").count() > 1

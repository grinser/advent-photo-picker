"""The address (#…) keeps where you are: gallery filters, the large view and the wall calendar's editor page,
overview and flip-through. Reloading or editing the address by hand brings you back there."""


def test_wall_editor_page_survives_reload(picker):
    picker.open()
    page = picker.page
    page.select_option("#sProj", "wall-2027")
    page.click('#cal [data-page="5"]')
    page.click('#months [data-wpgs="7"]')
    assert "seite=7" in page.evaluate("() => location.hash")
    page.reload()
    assert page.evaluate("() => [ACTIVE, F.fin, WE.m, WE.ov]") == ["wall-2027", True, 7, False]


def test_wall_overview_and_flip_through_survive_reload(picker):
    picker.open()
    page = picker.page
    page.select_option("#sProj", "wall-2027")
    page.click('#cal [data-page="5"]')
    page.click("#main [data-wov]")
    assert "seite=alle" in page.evaluate("() => location.hash")
    page.reload()
    assert page.evaluate("() => WE.ov") is True
    page.click("#main [data-wshow]")
    page.keyboard.press("ArrowRight")
    page.keyboard.press("ArrowRight")
    assert "blatt=2" in page.evaluate("() => location.hash")
    page.reload()
    assert page.evaluate("() => [WS.on, WS.m]") == [True, 2]
    page.keyboard.press("Escape")
    assert "blatt" not in page.evaluate("() => location.hash")


def test_address_edited_by_hand_is_applied(picker):
    picker.open()
    page = picker.page
    page.evaluate("() => { location.hash = '#fin=1&pj=wall-2027&seite=9' }")
    page.wait_for_function("() => WE.m === 9")
    assert page.evaluate("() => [ACTIVE, F.fin, WE.ov]") == ["wall-2027", True, False]
    page.evaluate("() => { location.hash = '#fin=1&pj=wall-2027&seite=3&blatt=4' }")
    page.wait_for_function("() => WS.on && WS.m === 4")
    page.evaluate("() => { location.hash = '#pj=advent&only=1' }")
    page.wait_for_function("() => ACTIVE === 'advent' && F.only && !F.fin && !WS.on")

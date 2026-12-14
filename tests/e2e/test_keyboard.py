"""Keyboard and screen reader: one tab stop for the gallery, focus follows the marker, dialogs take and return focus."""
import re

from playwright.sync_api import expect


def focused(picker):
    return picker.page.evaluate("() => { const a = document.activeElement; return a.id || (a.classList.contains('t') ? 'tile:' + a.dataset.i : a.tagName); }")


def test_skip_button_and_roving_focus(picker):
    picker.open()
    page = picker.page
    page.keyboard.press("Tab")
    assert focused(picker) == "skip"
    page.keyboard.press("Enter")
    first = focused(picker)
    assert first.startswith("tile:")
    assert page.locator('#main .t[tabindex="0"]').count() == 1  # the gallery is one tab stop
    page.keyboard.press("ArrowRight")
    second = focused(picker)
    assert second.startswith("tile:") and second != first
    assert page.locator("#main .t.kc").get_attribute("data-i") == second[5:]
    page.keyboard.press("Tab")  # out of the gallery, not into the next tile
    assert not focused(picker).startswith("tile:")


def test_star_and_door_are_buttons_with_state(picker):
    picker.open()
    page = picker.page
    page.evaluate("() => { gc = vis.find(p => !sel.has(p.f) && !rej.has(p.f)); markGc(true); }")
    i = page.evaluate("() => gc.i")
    star = page.locator(f'#main .t[data-i="{i}"] button.star')
    expect(star).to_have_attribute("aria-pressed", "false")
    page.keyboard.press(".")
    expect(star).to_have_attribute("aria-pressed", "true")
    expect(page.locator(f'#main .t[data-i="{i}"]')).to_have_attribute("aria-label", re.compile("Vorauswahl|shortlist"))
    page.keyboard.press("f")
    expect(page.locator(f'#main .t[data-i="{i}"] button.door')).to_have_attribute("aria-pressed", "true")


def test_large_view_takes_and_returns_focus(picker):
    picker.open()
    page = picker.page
    page.evaluate("() => { gc = vis[3]; markGc(true); }")
    tile = focused(picker)
    page.keyboard.press("Enter")
    expect(page.locator("#lb")).to_be_visible()
    assert page.evaluate("() => document.getElementById('lb').contains(document.activeElement)")
    for _ in range(40):  # Tab stays inside the dialog
        page.keyboard.press("Tab")
        assert page.evaluate("() => document.getElementById('lb').contains(document.activeElement)"), focused(picker)
    page.focus("#lCrop")
    page.keyboard.press("Escape")  # also from a select
    expect(page.locator("#lb")).to_be_hidden()
    assert focused(picker) == tile


def test_export_dialog_returns_focus_to_its_button(picker):
    picker.open()
    page = picker.page
    page.focus("#bEx")
    page.keyboard.press("Enter")
    expect(page.locator("#ex")).to_be_visible()
    assert page.locator("#ex").get_attribute("role") == "dialog"
    page.keyboard.press("Escape")
    expect(page.locator("#ex")).to_be_hidden()
    assert focused(picker) == "bEx"


def test_number_keys_switch_views(picker):
    picker.open()
    page = picker.page
    page.keyboard.press("3")
    assert page.evaluate("() => F.fin")
    expect(page.locator("#bFin")).to_have_attribute("aria-pressed", "true")
    page.keyboard.press("2")
    assert page.evaluate("() => F.only && !F.fin")
    page.keyboard.press("1")
    assert page.evaluate("() => !F.only && !F.fin")


def test_menus_and_toast_are_announced(picker):
    picker.open()
    page = picker.page
    expect(page.locator("#bFilter")).to_have_attribute("aria-expanded", "false")
    page.click("#bFilter")
    expect(page.locator("#bFilter")).to_have_attribute("aria-expanded", "true")
    page.keyboard.press("Escape")
    expect(page.locator("#bFilter")).to_have_attribute("aria-expanded", "false")
    page.evaluate("() => toast('Hallo')")
    expect(page.locator("#live")).to_have_text("Hallo")  # a live region that stays in the page
    expect(page.locator("#live")).to_have_attribute("aria-live", "polite")
    expect(page.locator("#bGear")).to_have_attribute("aria-label", re.compile("."))


def test_focus_moves_on_when_its_tile_goes(picker):
    picker.open()
    page = picker.page
    page.keyboard.press("3")  # doors view
    page.evaluate("() => { gc = vis.find(p => fin.has(p.f) && p.f !== cover); markGc(true); }")
    gone = focused(picker)
    page.keyboard.press("s")  # off the shortlist, so it leaves the doors view
    now = focused(picker)
    assert now.startswith("tile:") and now != gone


def test_arrows_do_not_take_focus_from_the_header(picker):
    picker.open()
    page = picker.page
    page.focus("#bOnly")
    page.keyboard.press("ArrowDown")
    assert focused(picker) == "bOnly"


def test_people_cards_can_be_marked_by_keyboard(picker):
    picker.open()
    page = picker.page
    page.focus("#pvBtn")
    page.keyboard.press("Enter")
    expect(page.locator("#pv")).to_be_visible()
    mark = page.locator("#pvlist button[aria-pressed]").first
    mark.focus()
    page.keyboard.press("Enter")
    expect(page.locator("#pvlist button[aria-pressed]").first).to_have_attribute("aria-pressed", "true")
    assert page.evaluate("() => document.activeElement.getAttribute('aria-pressed')") == "true"  # focus stays on the button
    page.keyboard.press("Escape")
    assert focused(picker) == "pvBtn"


def test_large_view_tabs_report_their_state(picker):
    picker.open()
    page = picker.page
    page.evaluate("() => openLb(vis[0])")
    expect(page.locator('#tabs [data-tab="n"]')).to_have_attribute("aria-pressed", "true")
    page.keyboard.press("2")
    expect(page.locator('#tabs [data-tab="m"]')).to_have_attribute("aria-pressed", "true")
    expect(page.locator('#tabs [data-tab="n"]')).to_have_attribute("aria-pressed", "false")


def test_space_and_enter_open_only_dot_and_s_star(picker):
    """Enter opens like in Explorer, Space opens and closes like Quick Look; only . and S touch the shortlist."""
    picker.open()
    page = picker.page
    page.evaluate("() => { gc = vis.find(p => !sel.has(p.f) && !rej.has(p.f)); markGc(true); }")
    f = page.evaluate("() => gc.f")
    page.keyboard.press(" ")
    expect(page.locator("#lb")).to_be_visible()
    page.keyboard.press("Enter")
    page.keyboard.press(" ")
    expect(page.locator("#lb")).to_be_hidden()
    assert not page.evaluate("f => sel.has(f)", f)
    page.keyboard.press("Enter")
    expect(page.locator("#lb")).to_be_visible()
    page.keyboard.press("s")
    assert page.evaluate("f => sel.has(f)", f)
    page.keyboard.press(".")
    assert not page.evaluate("f => sel.has(f)", f)

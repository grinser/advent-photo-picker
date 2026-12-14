"""Tile size: the slider in the bar at the bottom, the keys + / − / 0, and the bar itself."""
import pytest
from playwright.sync_api import expect

TILE_KEY = "advent24-tile"


def cols(picker):
    return picker.page.evaluate("() => getComputedStyle(document.querySelector('#main .grid')).gridTemplateColumns.split(' ').length")


def step(picker):
    return picker.page.evaluate("() => tileStep")


def bar_at_bottom(picker):
    return picker.page.evaluate("() => Math.round(document.getElementById('foot').getBoundingClientRect().bottom) === innerHeight")


def test_bar_stays_at_the_bottom_with_few_photos(picker):
    picker.open()
    assert bar_at_bottom(picker)
    picker.page.evaluate("() => { F.month = ym(P[0]); render(); }")  # one month: only a few tiles
    assert picker.tiles() < 10 and bar_at_bottom(picker)
    picker.page.evaluate("() => { F.month = '2099-01'; render(); }")  # nothing shown
    assert picker.tiles() == 0 and bar_at_bottom(picker)


def test_bar_does_not_cover_the_last_row(picker):
    picker.open()
    picker.page.evaluate("() => scrollTo(0, document.body.scrollHeight)")
    last_bottom = picker.page.evaluate("() => [...document.querySelectorAll('#main .t')].pop().getBoundingClientRect().bottom")
    bar_top = picker.page.evaluate("() => document.getElementById('foot').getBoundingClientRect().top")
    assert last_bottom <= bar_top


def test_status_is_short_and_reset_still_works(picker):
    picker.open("de")
    stat = picker.text("#stat")
    assert "angezeigt" in stat and "Kandidaten" not in stat  # the other numbers are in the tooltip
    assert "Kandidaten" in picker.page.get_attribute("#stat", "title")
    picker.page.click("#stat .st")  # a tap shows all numbers
    expect(picker.page.locator("#stat .sx")).to_be_visible()
    if picker.page.locator("#stat u").count():
        picker.page.click("#stat u")
        assert picker.state()["seen"] == []


def test_keys_change_the_size_and_zero_resets(picker):
    picker.open()
    assert step(picker) == 2
    before = cols(picker)
    picker.page.keyboard.press("+")
    assert step(picker) == 3 and cols(picker) < before
    picker.page.keyboard.press("-")
    picker.page.keyboard.press("-")
    assert step(picker) == 1 and cols(picker) > before
    picker.page.keyboard.press("0")
    assert step(picker) == 2 and cols(picker) == before


def test_slider_and_buttons_change_the_size_and_it_is_remembered(picker):
    picker.open()
    picker.page.locator("#tszR").fill("4")
    assert step(picker) == 4
    expect(picker.page.locator("#tszUp")).to_have_attribute("aria-disabled", "true")
    picker.page.click("#tszDn")
    assert step(picker) == 3
    assert picker.page.evaluate("k => localStorage.getItem(k)", TILE_KEY) == "3"
    picker.page.reload()
    picker.page.wait_for_selector("#main .t")
    assert step(picker) == 3 and picker.page.input_value("#tszR") == "3"


def test_size_change_keeps_the_marked_photo_in_place(picker):
    picker.open()
    picker.page.evaluate("() => scrollTo(0, 1500)")
    for _ in range(3):
        picker.page.keyboard.press("ArrowRight")  # marks a visible tile
    y0 = picker.page.evaluate("() => document.querySelector('#main .t.kc').getBoundingClientRect().top")
    picker.page.keyboard.press("+")
    picker.page.keyboard.press("+")
    y1 = picker.page.evaluate("() => document.querySelector('#main .t.kc').getBoundingClientRect().top")
    assert abs(y1 - y0) < 2


def test_large_tiles_load_the_preview(picker):
    picker.open()
    picker.page.keyboard.press("+")
    picker.page.keyboard.press("+")
    img = picker.page.locator("#main .t img").first
    assert "prev/" in img.get_attribute("srcset") and "thumbs/" in img.get_attribute("srcset")
    assert img.get_attribute("sizes") == str(picker.page.evaluate("() => document.querySelector('#main .t').clientWidth")) + "px"
    # the strip in the large view keeps the plain thumbnail
    picker.page.locator("#main .t img").first.click()
    assert picker.page.locator("#strip img[srcset]").count() == 0


@pytest.mark.parametrize("width", [390])
def test_phone_steps_stop_where_nothing_changes(picker, width):
    picker.page.set_viewport_size({"width": width, "height": 800})
    picker.open()
    assert step(picker) == 0  # phones start with the smallest tiles
    mx = int(picker.page.get_attribute("#tszR", "max"))
    assert mx < 4
    for _ in range(6):
        picker.page.keyboard.press("+")
    assert step(picker) == mx and cols(picker) == 2

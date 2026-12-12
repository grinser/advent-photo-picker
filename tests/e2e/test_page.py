"""The main path through the page with the demo data: views, shortlist, doors, cover, large view, export, reload.
Ported from the smoke script used while building PR 5 and 6."""
import pytest

LANGS = {"de": {"doors": "Türchen", "lang_button": "English"}, "en": {"doors": "Doors", "lang_button": "Deutsch"}}


@pytest.mark.parametrize("lang", LANGS)
def test_opens_in_both_languages(picker, lang):
    picker.open(lang)
    assert picker.page.evaluate("document.documentElement.lang") == lang
    assert LANGS[lang]["doors"] in picker.text("#bFin")
    assert picker.text("#bLang") == LANGS[lang]["lang_button"]
    assert picker.page.locator("#noapp").is_hidden()
    assert picker.tiles() > 0


def test_language_button_switches_and_remembers(picker):
    picker.open("de")
    picker.page.click("#bGear")
    picker.page.click("#bLang")
    picker.page.wait_for_selector("#main .t")
    assert picker.page.evaluate("document.documentElement.lang") == "en"
    picker.page.reload()
    assert picker.page.evaluate("document.documentElement.lang") == "en"


def test_demo_starts_with_its_selection(picker):
    picker.open()
    s = picker.state()
    assert len(s["fin"]) == 12 and s["cover"] and len(s["rej"]) == 1
    assert set(s["fin"]) <= set(s["sel"])
    assert picker.text("#nFin").startswith("12/24")


def test_views_show_shortlist_doors_and_all(picker):
    picker.open()
    s = picker.state()
    everything = picker.tiles()
    picker.page.click("#bOnly")
    assert picker.tiles() == len(s["sel"])
    picker.page.click("#bFin")
    assert picker.tiles() == len(s["fin"]) + 1          # the doors and the cover
    picker.page.click("#bAll")
    assert picker.tiles() == everything


def test_sorted_out_photos_can_be_shown(picker):
    picker.open()
    before = picker.tiles()
    picker.page.click("#bGear")
    picker.page.click("#bOut")
    assert picker.tiles() > before


def test_star_and_door_by_click(picker):
    picker.open()
    sel = set(picker.state()["sel"])
    tile = picker.page.locator("#main .t").filter(has_not=picker.page.locator(".door:text('✓')"))
    # the first photo that is not on the shortlist yet
    i = picker.page.evaluate("s => [...document.querySelectorAll('#main .t')].findIndex(t => !s.includes(P[+t.dataset.i].f))", list(sel))
    assert i >= 0
    t = picker.page.locator("#main .t").nth(i)
    f = picker.page.evaluate("i => P[i].f", int(t.get_attribute("data-i")))
    t.locator("[data-star]").click()
    assert f in picker.state()["sel"]
    t = picker.page.locator(f"#main .t[data-i='{t.get_attribute('data-i')}']")
    t.locator("[data-door]").click()
    assert f in picker.state()["fin"]
    assert f in picker.saved()["fin"]          # saved right away


def test_keyboard_in_gallery_and_large_view(picker):
    picker.open()
    page = picker.page
    page.keyboard.press("ArrowRight")
    page.keyboard.press("Enter")
    assert page.locator("#lb").is_visible()
    shown = page.evaluate("() => cur && cur.f")
    assert shown
    page.keyboard.press("t")                     # cover
    assert picker.state()["cover"] == shown
    page.keyboard.press("Escape")
    assert page.locator("#lb").is_hidden()
    assert shown in picker.state()["seen"]


def test_reject_with_x(picker):
    picker.open()
    page = picker.page
    page.keyboard.press("ArrowRight")
    f = page.evaluate("() => P[+document.querySelector('#main .t.kc').dataset.i].f")
    page.keyboard.press("x")
    s = picker.state()
    assert f in s["rej"] and f not in s["sel"]


def test_export_dialog_shows_the_command(picker):
    picker.open("en")
    picker.page.click("#bEx")
    assert picker.page.locator("#ex").is_visible()
    assert "12 of 24 doors" in picker.text("#exh")
    assert "demo" in picker.text("#exwarn")
    cmd = picker.page.locator("#excmd").input_value()
    assert "export.py" in cmd and "00_cover_" in cmd and cmd.count("=") >= 13
    assert picker.page.locator("#exgrid .t").count() == 13
    picker.page.click("#exClose")
    assert picker.page.locator("#ex").is_hidden()


def test_everything_survives_a_reload(picker):
    picker.open()
    picker.page.keyboard.press("ArrowRight")
    picker.page.keyboard.press(" ")
    before = picker.state()
    picker.page.reload()
    picker.page.wait_for_selector("#main .t")
    after = picker.state()
    for k in ("sel", "rej", "fin", "cover", "pin", "cp"):
        assert after[k] == before[k], k


def test_theme_toggle(picker):
    picker.open()
    picker.page.click("#bGear")
    festive = picker.page.evaluate("document.body.classList.contains('festive')")
    picker.page.click("#bTheme")
    assert picker.page.evaluate("document.body.classList.contains('festive')") != festive

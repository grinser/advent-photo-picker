"""The main path through the page with the demo data: views, shortlist, doors, cover, large view, export, reload.
Ported from the smoke script used while building PR 5 and 6."""
import pathlib, re, shlex
import pytest
from playwright.sync_api import expect
from tests.conftest import ROOT

LANGS = {"de": {"doors": "Türchen", "lang_button": "English"}, "en": {"doors": "Doors", "lang_button": "Deutsch"}}
# The privacy promise of the page. Change it here only together with index.html, on purpose.
CSP = ("default-src 'none'; script-src file:; style-src file: 'unsafe-inline'; img-src file: data: blob:; "
       "connect-src 'none'; form-action 'none'; base-uri 'none'")


def open_photo(picker, f):
    """Opens photo f in the large view by clicking its tile."""
    i = picker.page.evaluate("f => P.findIndex(p => p.f === f)", f)
    picker.page.locator(f"#main .t[data-i='{i}'] img").click()
    expect(picker.page.locator("#lb")).to_be_visible()


def test_csp_is_in_place(picker):
    assert CSP in pathlib.Path(ROOT, "index.html").read_text(encoding="utf-8")
    picker.open()
    meta = picker.page.locator("meta[http-equiv='Content-Security-Policy']")
    assert meta.get_attribute("content") == CSP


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
    expect(picker.page.locator("html")).to_have_attribute("lang", "en")
    expect(picker.page.locator("#bLang")).to_have_text("Deutsch")
    picker.page.reload()
    expect(picker.page.locator("html")).to_have_attribute("lang", "en")


def test_demo_starts_with_its_selection(picker):
    picker.open()
    s = picker.state()
    assert len(s["fin"]) == 12 and s["cover"] and len(s["rej"]) == 1
    assert set(s["fin"]) <= set(s["sel"])
    assert picker.text("#nFin").startswith("12/24")


def test_doors_are_numbered_by_date(picker):
    picker.open()
    doors = picker.page.evaluate("() => [...door].map(([f, n]) => [n, P.find(p => p.f === f).t])")
    assert sorted(n for n, _ in doors) == list(range(1, 13))
    assert [t for _, t in sorted(doors)] == sorted(t for _, t in doors)


def test_pin_a_door_number_in_the_large_view(picker):
    picker.open()
    latest = picker.page.evaluate("() => [...door].sort((a, b) => b[1] - a[1])[0][0]")
    first = picker.page.evaluate("() => [...door].find(([f, n]) => n === 1)[0]")
    open_photo(picker, latest)
    picker.page.select_option("#lDoor", "1")
    assert picker.page.evaluate("f => door.get(f)", latest) == 1
    assert picker.state()["pin"] == {latest: 1}
    assert picker.page.evaluate("f => door.get(f)", first) != 1     # the others move up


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


def test_month_filter(picker):
    picker.open()
    everything = picker.tiles()
    month = picker.page.locator("#months [data-m]:not([data-m=''])").nth(2)
    k = month.get_attribute("data-m")
    month.click()
    months = picker.page.evaluate("() => [...document.querySelectorAll('#main .t')].map(t => ym(P[+t.dataset.i]))")
    assert months and set(months) == {k} and len(months) < everything
    picker.page.click("#months [data-m='']")
    assert picker.tiles() == everything


def test_sorted_out_photos_can_be_shown(picker):
    picker.open()
    before = picker.tiles()
    picker.page.click("#bGear")
    picker.page.click("#bOut")
    assert picker.tiles() > before


def test_star_and_door_by_click(picker):
    picker.open()
    sel = picker.state()["sel"]
    i = picker.page.evaluate("s => [...document.querySelectorAll('#main .t')].findIndex(t => !s.includes(P[+t.dataset.i].f))", sel)
    assert i >= 0
    di = picker.page.locator("#main .t").nth(i).get_attribute("data-i")
    f = picker.page.evaluate("i => P[i].f", int(di))
    picker.page.locator(f"#main .t[data-i='{di}'] [data-star]").click()
    assert f in picker.state()["sel"]
    picker.page.locator(f"#main .t[data-i='{di}'] [data-door]").click()
    assert f in picker.state()["fin"]
    assert f in picker.saved()["fin"]          # saved right away


def test_opening_a_photo_marks_it_seen(picker):
    picker.open()
    s = picker.state()
    f = picker.page.evaluate("seen => [...document.querySelectorAll('#main .t')].map(t => P[+t.dataset.i].f).find(f => !seen.includes(f))", s["seen"])
    open_photo(picker, f)
    picker.page.keyboard.press("Escape")
    expect(picker.page.locator("#lb")).to_be_hidden()
    after = picker.saved()
    assert f in after["seen"] and after["last"] == f and len(after["seen"]) == len(s["seen"]) + 1


def test_keyboard_in_gallery_and_large_view(picker):
    picker.open()
    page = picker.page
    page.keyboard.press("ArrowRight")
    page.keyboard.press("Enter")
    expect(page.locator("#lb")).to_be_visible()
    shown = page.evaluate("() => cur && cur.f")
    page.keyboard.press("t")                     # cover
    assert picker.state()["cover"] == shown
    page.keyboard.press("Escape")
    expect(page.locator("#lb")).to_be_hidden()


def test_rejecting_a_door_removes_it_everywhere(picker):
    picker.open()
    f = picker.page.evaluate("() => [...door].find(([f, n]) => n === 5)[0]")
    open_photo(picker, f)
    picker.page.select_option("#lDoor", "5")     # pinned as well
    picker.page.keyboard.press("x")
    s, saved = picker.state(), picker.saved()
    for st in (s, saved):
        assert f in st["rej"] and f not in st["sel"] and f not in st["fin"] and f not in st["pin"]


def test_export_command_lists_doors_in_order_with_crops(picker):
    picker.open()
    s = picker.saved()
    first = picker.page.evaluate("() => [...door].find(([f, n]) => n === 1)[0]")
    s["cp"] = {first: {"d": [0.2, 0.3]}}
    picker.page.evaluate("s => localStorage.setItem('advent24-demo', JSON.stringify(s))", s)
    picker.open("en")
    picker.page.click("#bEx")
    expect(picker.page.locator("#ex")).to_be_visible()
    assert "12 of 24 doors" in picker.text("#exh")
    assert "demo" in picker.text("#exwarn")
    args = shlex.split(picker.page.locator("#excmd").input_value())
    assert args[1].endswith("export.py")
    pairs = [a for a in args[2:] if not a.startswith("--crop=")]
    crops = [a for a in args[2:] if a.startswith("--crop=")]
    assert len(pairs) == 13
    names = [p.split("=", 1) for p in pairs]
    assert all(re.fullmatch(r"\d\d_(cover_)?\d{4}-\d\d-\d\d_[\w-]+\.jpg", t) for t, _ in names), names
    assert names[0][0].startswith("00_cover_") and names[0][1] == s["cover"]
    assert [t[:2] for t, _ in names[1:]] == ["%02d" % n for n in range(1, 13)]
    assert names[1][1] == first
    assert crops == ["--crop=" + names[1][0] + "=0.200,0.300"]
    assert picker.page.locator("#exgrid .t").count() == 13
    picker.page.click("#exClose")
    expect(picker.page.locator("#ex")).to_be_hidden()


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

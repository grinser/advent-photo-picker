"""One colour, one meaning: a gold frame marks a door only, red marks door numbers and errors only."""
import pytest

GOLD = {"festive": "rgb(242, 193, 78)", "plain": "rgb(232, 173, 60)"}


def border(picker, sel):
    return picker.page.evaluate("s => getComputedStyle(document.querySelector(s)).borderTopColor", sel)


@pytest.mark.parametrize("theme", ["festive", "plain"])
def test_gold_frame_is_for_doors_only(picker, theme):
    picker.open()
    picker.page.evaluate("t => document.body.classList.toggle('festive', t === 'festive')", theme)
    assert border(picker, "#main .t.fin") == GOLD[theme]
    assert border(picker, "#main .t.sel:not(.fin)") != GOLD[theme]  # the filled star marks the shortlist
    assert border(picker, "#main .t:not(.sel)") != GOLD[theme]


def test_active_controls_are_not_gold(picker):
    picker.open()
    bg = picker.page.evaluate("() => getComputedStyle(document.querySelector('#bAll')).backgroundColor")
    assert bg != GOLD["festive"]


def test_rejected_badge_is_not_the_door_badge(picker):
    picker.open()
    page = picker.page
    page.evaluate("() => { const d = P.find(p => fin.has(p.f)); openLb(d); }")
    door_bg = page.evaluate("() => getComputedStyle(document.getElementById('lbbadge')).backgroundColor")
    page.evaluate("() => { closeLb(); const p = P.find(p => !sel.has(p.f) && !rej.has(p.f) && !isOut(p)); openLb(p); toggleRej(p); }")
    rej_bg = page.evaluate("() => getComputedStyle(document.getElementById('lbbadge')).backgroundColor")
    assert page.locator("#lbbadge.no").is_visible()
    assert rej_bg != door_bg


def test_hints_are_neutral_and_errors_red(picker):
    picker.open()
    page = picker.page
    page.evaluate("() => toast('x')")
    neutral = page.evaluate("() => getComputedStyle(document.getElementById('toast')).backgroundColor")
    page.evaluate("() => toast('x', 2000, 'bad')")
    bad = page.evaluate("() => getComputedStyle(document.getElementById('toast')).backgroundColor")
    assert neutral != bad and bad == "rgb(196, 48, 43)"

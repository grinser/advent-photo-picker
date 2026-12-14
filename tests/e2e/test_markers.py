"""One colour, one meaning: a gold frame marks a door only, red marks door numbers and errors only."""
import pytest

THEMES = ["festive", "plain"]


def use(picker, theme):
    picker.open()
    picker.page.evaluate("t => document.body.classList.toggle('festive', t === 'festive')", theme)


def css(picker, sel, prop):
    return picker.page.evaluate("([s, p]) => getComputedStyle(document.querySelector(s))[p]", [sel, prop])


def var(picker, name):
    """A colour token as the browser resolves it, for example 'rgb(242, 193, 78)'."""
    return picker.page.evaluate("n => { const e = document.createElement('i'); e.style.color = 'var(' + n + ')'; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; }", name)


@pytest.mark.parametrize("theme", THEMES)
def test_gold_frame_is_for_doors_only(picker, theme):
    use(picker, theme)
    gold = var(picker, "--ac")
    assert css(picker, "#main .t.fin", "borderTopColor") == gold
    for sel in ["#main .t.sel:not(.fin)", "#main .t:not(.sel)"]:  # the filled star marks the shortlist
        assert css(picker, sel, "borderTopColor") != gold
        assert gold not in css(picker, sel, "boxShadow")


@pytest.mark.parametrize("theme", THEMES)
def test_active_controls_use_the_light_colour(picker, theme):
    use(picker, theme)
    page = picker.page
    page.click('#months .mo[data-m]:not([data-m=""])')
    page.click("#persons .chip[data-p]")
    on = var(picker, "--on")
    for sel in ["#bAll", "#months .mo.on", "#persons .chip.on"]:
        assert css(picker, sel, "backgroundColor") == on, sel


@pytest.mark.parametrize("theme", THEMES)
def test_large_view_badges(picker, theme):
    use(picker, theme)
    page, gold = picker.page, var(picker, "--ac")
    page.evaluate("() => openLb(P.find(p => fin.has(p.f)))")
    door_bg = css(picker, "#lbbadge", "backgroundColor")
    assert door_bg == var(picker, "--door") and gold in css(picker, "#lbimg", "outlineColor")
    page.evaluate("() => { closeLb(); openLb(P.find(p => sel.has(p.f) && !fin.has(p.f))); }")
    assert css(picker, "#lbimg", "outlineStyle") == "none"  # no gold frame for the shortlist
    page.evaluate("() => { closeLb(); const p = P.find(p => !sel.has(p.f) && !rej.has(p.f) && !isOut(p)); openLb(p); toggleRej(p); }")
    assert page.locator("#lbbadge.no").is_visible()
    rej_bg = css(picker, "#lbbadge", "backgroundColor")
    assert rej_bg != door_bg and rej_bg != gold


@pytest.mark.parametrize("theme", THEMES)
def test_hints_are_neutral_and_errors_red(picker, theme):
    use(picker, theme)
    page = picker.page
    page.evaluate("() => toast('x', 2000, 'bad')")
    assert css(picker, "#toast", "backgroundColor") == var(picker, "--door")
    page.evaluate("() => toast('x')")  # the next hint is neutral again
    assert css(picker, "#toast", "backgroundColor") == var(picker, "--pn")

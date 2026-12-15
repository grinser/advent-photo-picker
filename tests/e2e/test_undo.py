"""Undo and redo: every saved change can be taken back with Ctrl+Z (Cmd+Z on a Mac) and redone with Ctrl+Shift+Z
or Ctrl+Y. Only what you picked counts, not what you looked at."""
from playwright.sync_api import expect


def first_free(picker):
    return picker.page.evaluate("() => vis.find(p => !sel.has(p.f) && !rej.has(p.f) && !isOut(p)).f")


def test_undo_and_redo_a_star(picker):
    picker.open()
    page = picker.page
    f = first_free(picker)
    expect(page.locator("#bUndo")).to_be_disabled()
    page.evaluate("f => toggleSel(byName.get(f))", f)
    page.keyboard.press("Control+z")
    assert not page.evaluate("f => sel.has(f)", f)
    expect(page.locator("#toast")).to_contain_text("Rückgängig: Vorauswahl")
    assert f not in picker.saved()["sel"]  # the undone state is saved too
    page.keyboard.press("Control+Shift+z")
    assert page.evaluate("f => sel.has(f)", f)
    page.keyboard.press("Control+z")
    page.keyboard.press("Control+y")
    assert page.evaluate("f => sel.has(f)", f)


def test_undo_steps_back_through_doors_cover_and_reject(picker):
    picker.open()
    page = picker.page
    before = picker.state()
    f = first_free(picker)
    page.evaluate("f => { const p = byName.get(f); toggleFin(p); toggleCover(p); }", f)
    g = first_free(picker)
    page.evaluate("g => toggleRej(byName.get(g))", g)
    for _ in range(3):
        page.click("#bUndo")
    after = picker.state()
    for k in ("sel", "rej", "fin", "cover"):
        assert sorted(after[k]) == sorted(before[k]) if isinstance(before[k], list) else after[k] == before[k], k
    expect(page.locator("#bUndo")).to_be_disabled()
    expect(page.locator("#bRedo")).to_be_enabled()
    page.evaluate("() => toggleSel(vis.find(p => !sel.has(p.f) && !isOut(p)))")  # a new change drops the redo steps
    expect(page.locator("#bRedo")).to_be_disabled()


def test_seen_and_view_are_not_undone(picker):
    picker.open()
    page = picker.page
    f = first_free(picker)
    page.evaluate("f => toggleSel(byName.get(f))", f)
    page.evaluate("f => { openLb(byName.get(f)); closeLb(); }", f)  # marks it seen
    page.click("#bTheme") if page.locator("#bTheme").is_visible() else page.evaluate("() => $('bTheme').click()")
    page.keyboard.press("Control+z")
    assert not page.evaluate("f => sel.has(f)", f)  # the star went, not the theme or "seen"
    assert page.evaluate("f => seen.has(f)", f)


def test_text_fields_keep_their_own_undo(picker):
    picker.open()
    page = picker.page
    f = first_free(picker)
    page.evaluate("f => toggleSel(byName.get(f))", f)
    page.click("#bGear")
    page.evaluate("() => { document.querySelector('[data-pv]').click(); }")
    box = page.locator("#pvlist input[type=text]").first
    box.fill("Oma")
    box.press("Control+z")
    assert page.evaluate("f => sel.has(f)", f)  # the star stays

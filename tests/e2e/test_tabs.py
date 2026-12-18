"""Several tabs: only one tab edits. When another tab saves, the older tab covers itself and stops saving, so nothing
is overwritten unless someone chooses "Keep this state"."""
from playwright.sync_api import expect
from tests.e2e.conftest import DEMO_KEY2, Picker
from tests.e2e.test_storage_v2 import star_one


def second_tab(picker):
    other = Picker(picker.page.context.new_page(), picker.demo).open()
    return other


def test_older_tab_stops_saving_after_another_tab_saved(picker):
    picker.open()
    star_one(picker)                      # tab A saves once
    b = second_tab(picker)
    star_one(b)                           # tab B saves: A is now behind
    after_b = picker.page.evaluate("k => localStorage.getItem(k)", DEMO_KEY2)
    expect(picker.page.locator("#stale")).to_be_visible()   # storage event reached tab A
    expect(picker.page.locator("#stale button").first).to_be_focused()
    picker.page.keyboard.press("s")       # keys do not reach the app while covered
    picker.page.evaluate("() => save()")  # and a save from code is refused
    assert picker.page.evaluate("k => localStorage.getItem(k)", DEMO_KEY2) == after_b
    assert not b.problems, "\n".join(b.problems)


def test_continue_here_loads_the_latest_state(picker):
    picker.open()
    b = second_tab(picker)
    star_one(b)
    want = b.state()["sel"]
    expect(picker.page.locator("#stale")).to_be_visible()
    picker.page.click("[data-stale='load']")
    picker.page.wait_for_selector("#main .t")
    expect(picker.page.locator("#stale")).to_have_count(0)
    assert sorted(picker.state()["sel"]) == sorted(want)
    star_one(picker)                      # now A edits again, and B is the one behind
    expect(b.page.locator("#stale")).to_be_visible()


def test_keep_this_state_overwrites_only_on_purpose(picker):
    picker.open()
    mine = picker.state()["sel"]
    b = second_tab(picker)
    star_one(b)
    expect(picker.page.locator("#stale")).to_be_visible()
    picker.page.click("[data-stale='keep']")
    expect(picker.page.locator("#stale")).to_have_count(0)
    assert sorted(picker.saved()["sel"]) == sorted(mine)
    expect(b.page.locator("#stale")).to_be_visible()


def test_a_write_without_storage_event_is_caught_on_save(picker):
    """Some browsers send no storage event for file:// pages; the check in save() still holds."""
    picker.open()
    picker.page.evaluate("k => { const v = JSON.parse(localStorage.getItem(k) || 'null') || toV2(state(), null); v.x = 1;"
                         " localStorage.setItem(k, JSON.stringify(v)); }", DEMO_KEY2)  # same tab: no event
    before = picker.page.evaluate("k => localStorage.getItem(k)", DEMO_KEY2)
    star_one(picker)
    expect(picker.page.locator("#stale")).to_be_visible()
    assert picker.page.evaluate("k => localStorage.getItem(k)", DEMO_KEY2) == before


def test_keys_stay_in_the_cover_and_never_reach_the_app(picker):
    picker.open()
    b = second_tab(picker)
    star_one(b)
    expect(picker.page.locator("#stale")).to_be_visible()
    sel = sorted(picker.state()["sel"])
    for _ in range(4):
        picker.page.keyboard.press("Tab")
        assert picker.page.evaluate("() => $('stale').contains(document.activeElement)")
    picker.page.keyboard.press("Shift+Tab")
    assert picker.page.evaluate("() => $('stale').contains(document.activeElement)")
    picker.page.keyboard.press("s")
    assert sorted(picker.state()["sel"]) == sel

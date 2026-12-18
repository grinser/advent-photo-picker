"""Page editor of the wall calendar (app/wallpage.js): suggestions, keys, drag and drop, crop in the frame."""
from tests.e2e.conftest import DEMO_KEY2
from tests.e2e.test_wall import WID, advent, frame, go_page, pages, to_wall


def slots(picker, m):
    return [s and s["f"] for s in pages(picker)[m]["slots"]]


def test_empty_frames_are_prefilled_and_accepted_as_a_page(picker):
    before = to_wall(picker)
    go_page(picker, 4)
    n = picker.page.evaluate("() => wp().pages[4].n")
    ghosts = picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4]).slice(0, wp().pages[4].n)")
    assert picker.page.locator(".sheet.big .fr.ghost").count() == sum(1 for g in ghosts if g) > 0
    assert len(set(g for g in ghosts if g)) == sum(1 for g in ghosts if g)   # no photo twice on a page
    assert not any(slots(picker, 4))                                            # suggestions are not saved
    picker.page.click("[data-wacc]")
    assert slots(picker, 4)[:n] == ghosts
    assert advent(picker) == before


def test_keys_walk_the_grid_and_the_suggestion_follows(picker):
    before = to_wall(picker)
    go_page(picker, 4)
    picker.page.evaluate("() => wSetK(0)")
    first = picker.page.evaluate("() => vis[WE.alt].f")
    picker.page.keyboard.press("ArrowRight")
    second = picker.page.evaluate("() => vis[WE.alt].f")
    assert second != first and picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4])[0]") == second
    picker.page.keyboard.press("Enter")                       # accept: frame 1 gets it, the next empty frame is chosen
    assert slots(picker, 4)[0] == second and picker.page.evaluate("() => WE.k") == 1
    picker.page.keyboard.press("3")
    assert picker.page.evaluate("() => WE.k") == 2
    picker.page.keyboard.press("PageDown")
    assert picker.page.evaluate("() => WE.m") == 5
    picker.page.keyboard.press("]")
    assert picker.page.evaluate("() => WE.m") == 6
    picker.page.keyboard.press("Escape")
    assert picker.page.locator(".wovp").count() == 13
    picker.page.locator('.wovp[data-wpg="4"]').click()
    assert picker.page.evaluate("() => WE.m") == 4
    picker.page.keyboard.press("1")
    picker.page.keyboard.press("Delete")
    assert slots(picker, 4)[0] is None
    picker.page.focus("#bAll")                                 # focus in the header: Delete and A do nothing here
    picker.page.keyboard.press("a")
    picker.page.keyboard.press("Delete")
    assert slots(picker, 4)[1] == second or slots(picker, 4)[1] is None
    assert advent(picker) == before


def test_enter_never_replaces_a_placed_photo_by_itself(picker):
    to_wall(picker)
    go_page(picker, 4)
    n = picker.page.evaluate("() => wp().pages[4].n")
    picker.page.click("[data-wacc]")
    full = slots(picker, 4)[:n]
    assert all(full)
    for _ in range(3):
        picker.page.keyboard.press("Enter")
    assert slots(picker, 4)[:n] == full
    picker.page.keyboard.press("ArrowRight")                   # moving the mark first makes Enter replace
    picker.page.keyboard.press("Enter")
    assert slots(picker, 4)[:n] != full and sum(1 for f in slots(picker, 4)[:n] if f) == n


def test_click_a_suggestion_frame_to_take_it_and_f_in_the_large_view(picker):
    before = to_wall(picker)
    go_page(picker, 4)
    g1 = picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4])[1]")
    frame(picker, 1).click()                                   # choose the frame
    frame(picker, 1).click()                                   # take its suggestion
    assert slots(picker, 4)[1] == g1
    picker.page.evaluate("() => wSetK(2)")
    f = picker.page.evaluate("() => vis[3].f")
    picker.page.evaluate("() => { WE.alt = 3; WE.moved = true; }")
    picker.page.keyboard.press(" ")                            # large view of the marked photo
    assert picker.page.evaluate("() => cur && cur.f") == f
    picker.page.keyboard.press("f")                            # F puts it into the chosen frame, not on its own month
    assert slots(picker, 4)[2] == f
    picker.page.keyboard.press("Escape")
    assert advent(picker) == before


def test_drag_a_photo_into_a_frame_and_swap_with_the_grip(picker):
    to_wall(picker)
    go_page(picker, 4)
    f = picker.page.evaluate("() => vis[2].f")
    picker.page.drag_and_drop(".wgrid .wc >> nth=2", '.sheet.big .fr[data-k="1"]')
    assert slots(picker, 4)[1] == f
    picker.page.evaluate("() => wSetK(1)")
    assert frame(picker, 1).get_attribute("class").split().count("crop") == 1
    g0 = picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4])[0]")
    picker.page.drag_and_drop('.sheet.big .fr[data-k="1"] .gr', '.sheet.big .fr[data-k="0"]')
    s = slots(picker, 4)
    assert s[0] == f and s[1] is None
    assert picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4])[1]") == g0   # the suggestion moved over


def test_crop_in_the_frame_pans_zooms_warns_and_survives_reload(picker):
    to_wall(picker)
    go_page(picker, 4)
    picker.page.select_option("select[data-lay]", "m1")       # one big frame: low resolution shows quickly
    picker.page.evaluate("() => wSetK(0)")
    low = picker.page.evaluate("() => vis.reduce((a, p) => slotDpi(p, LAYOUTS.m1.r[0]) < slotDpi(a, LAYOUTS.m1.r[0]) ? p : a).f")
    picker.page.evaluate("f => wallPut(byName.get(f), 4, 0)", low)
    fr = frame(picker, 0)
    assert "crop" in fr.get_attribute("class") and picker.page.locator(".ftb").count() == 1
    b = fr.bounding_box()
    picker.page.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    picker.page.mouse.down()
    picker.page.mouse.move(b["x"] + b["width"] / 2 + 2 * b["width"], b["y"] + b["height"] / 2 - 30, steps=6)
    picker.page.mouse.up()
    s = pages(picker)[4]["slots"][0]
    assert s["x"] == 0 and s["y"] > 50 and s.get("z", 1) == 1     # dragged to the right: the left edge shows
    assert "object-position:0% " in frame(picker, 0).locator("img").get_attribute("style")
    picker.page.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    picker.page.mouse.wheel(0, -200)
    picker.page.wait_for_function("k => JSON.parse(localStorage.getItem(k)).projects['wall-2027'].pages[4].slots[0].z > 1.2", arg=DEMO_KEY2)
    for _ in range(20):
        picker.page.click('.ftb [data-wz="1"]')
    s = pages(picker)[4]["slots"][0]
    assert s["z"] == 3
    lv = picker.page.evaluate("() => { const s = wp().pages[4].slots[0]; return dpiLevel(effDpi(byName.get(s.f), LAYOUTS.m1.r[0], s)); }")
    assert lv < 2 and frame(picker, 0).locator(f".qbar.q{lv}").count() == 1
    assert frame(picker, 0).locator(".warn").count() == (1 if lv == 0 else 0)
    picker.page.reload()
    assert pages(picker)[4]["slots"][0] == s
    go_page(picker, 4)
    picker.page.evaluate("() => wSetK(0)")
    picker.page.click('.ftb [data-wz="0"]')                  # reset: back to the faces (or the middle), zoom 1
    fp = picker.page.evaluate("f => facePos(byName.get(f), LAYOUTS.m1.r[0])", low)
    assert pages(picker)[4]["slots"][0] == {"f": low, **(fp or {})}
    picker.page.click(".ftb [data-unslot]")
    assert slots(picker, 4)[0] is None


def test_wheel_scrolls_the_page_until_the_frame_is_clicked(picker):
    to_wall(picker)
    go_page(picker, 4)
    picker.page.click("[data-wacc]")
    picker.page.evaluate("() => wSetK(0)")
    fr = frame(picker, 0)
    b = fr.bounding_box()
    picker.page.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    picker.page.mouse.wheel(0, -200)
    picker.page.wait_for_timeout(300)
    assert "z" not in pages(picker)[4]["slots"][0]
    before = pages(picker)[4]["slots"][0]
    fr.click()                                                 # a click without moving stores no crop
    assert pages(picker)[4]["slots"][0] == before
    picker.page.mouse.wheel(0, -200)
    picker.page.wait_for_function("() => wp().pages[4].slots[0].z > 1.2")


def test_varied_layouts_never_repeat_and_keep_pages_with_photos(picker):
    to_wall(picker)
    go_page(picker, 3)
    picker.page.locator(".wc").first.click()
    lay3 = pages(picker)[3]["lay"]
    picker.page.keyboard.press("Escape")
    picker.page.click("[data-wlays]")
    lays = [p["lay"] for p in pages(picker)]
    assert lays[3] == lay3
    assert all(lays[m] != lays[m + 1] for m in range(1, 12)), lays
    assert len(set(lays[1:])) >= 4
    assert picker.raw()["active"] == WID


def test_wide_group_photos_rank_lower_for_narrow_frames_and_sit_on_the_faces(picker):
    to_wall(picker)
    go_page(picker, 0)                                        # cover: one tall frame
    r = picker.page.evaluate("() => LAYOUTS[wp().pages[0].lay].r[0]")
    f = picker.page.evaluate("r => vis.find(p => p.w > p.h && facesFit(p, r)).f", r)
    i0 = picker.page.evaluate("f => vis.findIndex(p => p.f === f)", f)
    # the same photo with faces across almost the whole width: they can't all fit the tall frame
    picker.page.evaluate("f => { byName.get(f).fb = [0.05, 0.3, 0.95, 0.6]; WE.alt = 0; render(); }", f)
    i1 = picker.page.evaluate("f => vis.findIndex(p => p.f === f)", f)
    assert i1 > i0
    # behind every sharp photo whose faces fit the frame
    assert picker.page.evaluate("r => { const v = vis.filter(p => sel.has(p.f)); return v.findIndex(p => !facesFit(p, r)) > v.findLastIndex(p => facesFit(p, r) && p.s >= SHARP_MIN); }", r)
    assert picker.page.locator(f'.wc[data-wc="{picker.page.evaluate("f => byName.get(f).i", f)}"] .cut').count() == 1
    # faces on the left edge: the crop starts at the left when the photo is placed
    picker.page.evaluate("f => { byName.get(f).fb = [0.0, 0.3, 0.2, 0.5]; wallPut(byName.get(f), 0, 0); }", f)
    s = pages(picker)[0]["slots"][0]
    assert s["f"] == f and s["x"] == 0


def test_roles_are_set_in_the_people_dialog_and_saved(picker):
    picker.open()
    ids = picker.page.evaluate("() => EP.map(e => e.id)")
    picker.page.click("[data-pv]")
    picker.page.select_option(f'[data-prole="{ids[0]}"]', "kind")
    picker.page.select_option(f'[data-prole="{ids[1]}"]', "kind")
    picker.page.select_option(f'[data-prole="{ids[2]}"]', "eltern")
    picker.page.select_option(f'[data-prole="{ids[2]}"]', "")        # back to no role
    picker.page.click("#pvClose")
    want = {str(ids[0]): "kind", str(ids[1]): "kind"}
    assert picker.raw()["people"]["roles"] == want
    picker.open()
    assert picker.page.evaluate("() => S.roles") == want
    picker.page.evaluate("() => { V2.people.pver = 'other'; localStorage.setItem(KEY2, JSON.stringify(V2)); }")
    picker.open()                                                     # people computed again: roles go with the names
    assert picker.page.evaluate("() => S.roles") == {}


def test_rules_panel_switches_weights_and_defaults(picker):
    to_wall(picker)
    go_page(picker, 4)
    picker.page.click('[data-wrules="1"]')
    assert picker.page.locator(".wrules .wr").count() == picker.page.evaluate("() => RULES.length")
    assert picker.page.locator(".wrules").get_by_text("mindestens zwei Personen").count() == 2   # no roles yet
    picker.page.uncheck('[data-rule-on="nachbarmonat"]')
    picker.page.locator('[data-rule-w="eine_szene"]').fill("4.5")
    picker.page.fill('[data-rule-min="eine_szene"]', "90")
    picker.page.press('[data-rule-min="eine_szene"]', "Enter")
    want = {"nachbarmonat": {"an": False}, "eine_szene": {"gewicht": 4.5, "minuten": 90}}
    assert picker.raw()["ui"]["rules"] == want
    titles = picker.page.eval_on_selector_all("#main .wc", "els => els.map(e => e.title).join(' ')")
    assert "Grundwert" in titles and "Monat der Seite" not in titles   # switched off: no longer in any tooltip
    alt = picker.page.evaluate("() => WE.alt")
    picker.page.keyboard.press("ArrowRight")                         # a key in the number field does not move the mark
    assert picker.page.evaluate("() => WE.alt") == alt
    picker.page.fill('[data-rule-min="eine_szene"]', "0")
    picker.page.press('[data-rule-min="eine_szene"]', "Enter")
    assert picker.page.input_value('[data-rule-min="eine_szene"]') == "90"    # invalid: the field shows the rule's value again
    picker.page.check('[data-rule-on="nachbarmonat"]')               # focus on a switch: arrows walk the grid again
    picker.page.keyboard.press("ArrowRight")
    assert picker.page.evaluate("() => WE.alt") != alt
    picker.page.uncheck('[data-rule-on="nachbarmonat"]')
    picker.page.reload()
    go_page(picker, 4)
    assert picker.page.evaluate("() => [ruleOn(RULE('nachbarmonat')), ruleW(RULE('eine_szene')), ruleMin(RULE('eine_szene'))]") == [False, 4.5, 90]
    picker.page.click('[data-wrules="1"]')
    picker.page.click("[data-rule-reset]")
    assert picker.raw()["ui"]["rules"] == {}
    picker.page.evaluate("() => { S.rules = {druck: {gewicht: -3}, form: {gewicht: 99}, eine_szene: {minuten: 'x'}}; }")
    assert picker.page.evaluate("() => [ruleW(RULE('druck')), ruleW(RULE('form')), ruleMin(RULE('eine_szene'))]") == [1, 3, 30]


def test_rules_balance_children_parents_and_scenes(picker):
    to_wall(picker)
    go_page(picker, 4)
    r = picker.page.evaluate("""() => {
      const kid = (pe, cnt) => balance({pe}, [0, 1], cnt);
      const P0 = P.find(p => p.pe.length === 0) || P[0], r = LAYOUTS.m1.r[0], pg = wp().pages[4];
      const a = Object.assign({}, P0, {f: 'a', pe: [0], g: -5, t: 1000}), b = Object.assign({}, a, {f: 'b', pe: [1], t: 1000 + 40 * 60});
      S.roles = {0: 'kind', 1: 'kind', 2: 'eltern', 3: 'eltern'};
      const c = {page: [a], cnt: {0: 1}, cal: {2: 5}, kids: [0, 1], parents: [2, 3]};
      const near = Object.assign({}, b, {t: 1000 + 10 * 60}), dad = Object.assign({}, b, {pe: [2]}), mum = Object.assign({}, b, {pe: [3]});
      const why = (p, c) => Object.fromEntries(wScore(p, pg, r, c).why);
      gsz[-5] = 2; const burst = why(Object.assign({}, b, {g: -5, t: 1000 + 99 * 60}), c); delete gsz[-5];
      return {burst, more: kid([0], {0: 1}), less: kid([1], {0: 1}), none: kid([], {0: 1}), one: balance({pe: [0]}, [0], {}),
              b: why(b, c), a2: why(Object.assign({}, a, {f: 'a2'}), c), near: why(near, c), dad: why(dad, c), mum: why(mum, c)};
    }""")
    assert r["more"] == -0.5 and r["less"] == 0.5 and r["none"] == 0 and r["one"] == 0
    assert r["b"]["kinder_seite"] == 0.5 and "eine_szene" not in r["b"]          # 40 min later: another scene
    assert r["a2"]["kinder_seite"] == -0.5
    assert r["near"]["eine_szene"] == -3                                         # 10 min: same scene
    assert r["burst"]["eine_szene"] == -3                                        # same burst, however far apart
    assert r["dad"]["eltern_kalender"] == -0.5 and r["mum"]["eltern_kalender"] == 0.5   # weight 0.5, capped at 1


def test_rule_context_counts_the_page_and_placed_photos_only(picker):
    to_wall(picker)
    go_page(picker, 4)
    picker.page.click("[data-wacc]")
    go_page(picker, 5)
    c = picker.page.evaluate("""() => { const w = wp(), pg = w.pages[5], g = ghostsOf(w, pg), c = ruleCtx(w, pg, 0);
      const placed = w.pages[4].slots.filter(Boolean).map(s => byName.get(s.f)), cal = {}; placed.forEach(p => p.pe.forEach(id => cal[id] = (cal[id] || 0) + 1));
      return {page: c.page.map(p => p.f), want: g.slice(1, pg.n).filter(Boolean), cal: c.cal, wantCal: cal}; }""")
    assert c["page"] == c["want"] and c["cal"] == c["wantCal"]    # own frame left out, other ghosts in; calendar: placed only


def test_suggestions_freeze_once_a_page_has_a_photo(picker):
    to_wall(picker)
    go_page(picker, 4)
    r = picker.page.evaluate("""() => { const w = wp(), pg = w.pages[4], g = ghostsOf(w, pg).slice(0, pg.n);
      const p = vis.find(x => !g.includes(x.f)); wallPut(p, 4, 0); return {before: g, p: p.f}; }""")
    sug = pages(picker)[4]["sug"]
    assert sug[1:len(r["before"])] == r["before"][1:]                       # stored with the page
    picker.page.evaluate("() => { S.rules = {kinder_seite: {gewicht: 3}}; wFresh(); render(); }")   # rules change: frozen page stays
    assert picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4]).slice(1, wp().pages[4].n)") == r["before"][1:]
    picker.page.reload()
    go_page(picker, 4)
    assert picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4]).slice(1, wp().pages[4].n)") == r["before"][1:]   # and after a reload
    picker.page.click("[data-wre]")                                         # "Suggest again" unfreezes on purpose
    assert pages(picker)[4]["slots"][0]["f"] == r["p"]


def test_faces_that_do_not_fit_stay_last_whatever_the_weights(picker):
    to_wall(picker)
    go_page(picker, 0)
    r = picker.page.evaluate("() => LAYOUTS[wp().pages[0].lay].r[0]")
    picker.page.evaluate("r => { const p = vis.find(p => p.w > p.h && facesFit(p, r)); p.fb = [0.05, 0.3, 0.95, 0.6];"
                         " RULES.forEach(q => { if (!q.hart) S.rules[q.id] = {gewicht: q.max}; }); wFresh(); render(); }", r)
    assert picker.page.evaluate("r => vis.some(p => !facesFit(p, r))", r)
    assert picker.page.evaluate("r => { const v = vis.filter(p => sel.has(p.f)); return v.findIndex(p => !facesFit(p, r)) > v.findLastIndex(p => facesFit(p, r)); }", r)   # among the starred; unstarred ones never include such photos
    picker.page.evaluate("() => { S.rules.gesichter = {an: false}; wFresh(); render(); }")
    assert "nicht alle Gesichter" not in picker.page.eval_on_selector_all("#main .wc", "els => els.map(e => e.title).join(' ')")


def test_a_role_change_puts_the_mark_back_on_the_suggestion(picker):
    to_wall(picker)
    go_page(picker, 4)
    picker.page.evaluate("() => wSetK(0)")
    picker.page.keyboard.press("ArrowRight")
    picker.page.keyboard.press("ArrowRight")
    picker.page.click('[data-wrules="1"]')
    picker.page.click(".wrules [data-pv]")
    pid = picker.page.evaluate("() => EP[0].id")
    picker.page.select_option(f'[data-prole="{pid}"]', "kind")
    picker.page.click("#pvClose")
    assert picker.page.evaluate("() => vis[WE.alt].f === ghostsOf(wp(), wp().pages[4])[0]")


def test_rules_overlay_closes_with_esc_the_x_and_a_click_beside_it(picker):
    to_wall(picker)
    go_page(picker, 4)
    rules = picker.page.locator(".wrules")
    picker.page.click('[data-wrules="1"]')
    assert rules.is_visible() and picker.page.evaluate("() => document.activeElement.dataset.ruleOn") == "kinder_seite"
    picker.page.keyboard.press("Escape")                          # closes the overlay, not the page
    assert rules.count() == 0 and picker.page.evaluate("() => WE.ov") is False
    picker.page.click('[data-wrules="1"]')
    picker.page.click(".wrules .x")
    assert rules.count() == 0
    picker.page.click('[data-wrules="1"]')
    before = slots(picker, 4)
    picker.page.locator(".sheet.big .fr").nth(1).click()         # a click beside it only closes it
    assert rules.count() == 0 and slots(picker, 4) == before


def test_empty_pages_get_varied_layouts_by_themselves(picker):
    to_wall(picker)
    go_page(picker, 4)
    lays = [p["lay"] for p in pages(picker)[1:]]
    assert all(a != b for a, b in zip(lays, lays[1:]))              # never the same layout twice in a row
    picker.page.select_option('select[data-lay="4"]', lays[4])      # by hand: page 4 gets page 5's layout
    p = pages(picker)
    assert p[4]["lay"] == lays[4] and p[4]["lh"] is True             # a layout chosen by hand stays
    assert p[5]["lay"] != lays[4] and p[3]["lay"] != lays[4]         # the empty neighbours move away from it
    picker.page.evaluate("() => { S.rules = {layouts: {an: false}}; save(); }")
    go_page(picker, 3)
    picker.page.select_option('select[data-lay="3"]', p[4]["lay"])
    assert pages(picker)[3]["lay"] == pages(picker)[4]["lay"]       # rule off: nothing moves


def test_well_rated_photos_without_a_star_come_after_the_starred_ones(picker):
    to_wall(picker)
    go_page(picker, 4)
    r = picker.page.evaluate("() => ({stars: vis.map(p => sel.has(p.f)), extra: vis.filter(p => NOSTAR.has(p.f)).map(p => p.f)})")
    assert r["extra"] and len(r["extra"]) <= 12
    first = r["stars"].index(False)
    assert all(r["stars"][:first]) and not any(r["stars"][first:])          # only below, never in between
    assert picker.page.locator("#main .wsep").count() == 1
    assert picker.page.locator("#main .wc.ex .nost").count() == len(r["extra"])
    f = r["extra"][0]
    picker.page.evaluate("f => wSetK(0)", f)
    picker.page.locator(f'#main .wc[data-wc="{picker.page.evaluate("f => byName.get(f).i", f)}"]').click()
    assert slots(picker, 4)[0] == f and picker.page.evaluate("f => sel.has(f)", f)   # on the page: it gets a star
    # a month whose starred photos are all used: an empty frame gets a suggestion without a star, marked as such
    picker.page.evaluate("() => { const w = wp(), pg = w.pages[4]; wCands(w, pg, 1).filter(p => sel.has(p.f)).forEach(p => { sel.delete(p.f); }); wFresh(); render(); }")
    g = picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4])[1]")
    assert g and not picker.page.evaluate("f => sel.has(f)", g)
    assert "ohne Stern" in picker.page.locator('.sheet.big .fr[data-k="1"] .gl').inner_text()
    picker.page.evaluate("() => { S.rules = {ohne_stern: {an: false}}; wFresh(); render(); }")
    assert picker.page.locator("#main .wc.ex").count() == 0 and picker.page.locator("#main .wsep").count() == 0


def test_other_suggestions_on_the_page_stay_when_a_photo_is_placed(picker):
    to_wall(picker)
    go_page(picker, 4)
    r = picker.page.evaluate("""() => { const w = wp(), pg = w.pages[4], g = ghostsOf(w, pg).slice(0, pg.n);
      const p = vis.find(x => !g.includes(x.f) && !g.some(f => sameScene(x, byName.get(f), 30)));
      wallPut(p, 4, 0); render(); return {before: g, after: ghostsOf(w, pg).slice(0, pg.n)}; }""")
    assert r["after"][1:] == r["before"][1:] and r["after"][0] is None     # the rest stays as it was
    picker.page.evaluate("() => wallRemove(4, 0)")
    assert picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4]).slice(1, wp().pages[4].n)") == r["before"][1:]


def test_names_and_roles_survive_a_new_build_with_renumbered_people(picker):
    picker.open()
    picker.page.evaluate("() => { S.names = {0: 'A'}; save(); }")
    assert picker.raw()["people"]["sig"]["0"]                       # sample photos are saved with the names
    # an older store from before a new build.py run: other ids, other pver, sample photos of today's people 0 and 1
    picker.page.evaluate("""() => { const files = id => P.filter(p => p.pe0.includes(id)).map(p => p.f).slice(0, 20);
      V2.people = Object.assign({}, V2.people, {pver: 'old', rpver: 'old', names: {10: 'A', 12: 'Gone'}, roles: {10: 'kind'}, merge: {11: 10}, hide: [12],
        sig: {10: files(0), 11: files(1), 12: ['nope1.jpg', 'nope2.jpg', 'nope3.jpg']}});
      localStorage.setItem(KEY2, JSON.stringify(V2)); }""")
    picker.open()
    st = picker.page.evaluate("() => ({names: S.names, roles: S.roles, merge: S.merge, hide: S.hide, pver: S.pver === D.pver})")
    assert st == {"names": {"0": "A"}, "roles": {"0": "kind"}, "merge": {"1": 0}, "hide": [], "pver": True}
    assert picker.raw()["people"]["pver"] == picker.page.evaluate("() => D.pver")    # saved right away
    assert "übernommen" in picker.page.locator("#toast").inner_text()
    assert picker.raw()["people"]["old"]["names"] == {"10": "A", "12": "Gone"}   # the old state stays for a later fix


def test_merges_alone_are_carried_over_too(picker):
    picker.open()
    # merges and roles but no names: the samples are saved on start as well
    picker.page.evaluate("() => save()")
    picker.page.evaluate("() => { V2.people = Object.assign({}, V2.people, {names: {}, merge: {1: 0}, roles: {0: 'kind'}, rpver: D.pver}); delete V2.people.sig; localStorage.setItem(KEY2, JSON.stringify(V2)); }")
    picker.open()
    sig = picker.raw()["people"]["sig"]
    assert sig["0"] and sig["1"]
    picker.page.evaluate("() => { V2 = JSON.parse(localStorage.getItem(KEY2)); V2.people.pver = 'old'; V2.people.rpver = 'old'; localStorage.setItem(KEY2, JSON.stringify(V2)); }")
    picker.open()
    assert picker.page.evaluate("() => [S.merge, S.roles]") == [{"1": 0}, {"0": "kind"}]
    assert picker.raw()["people"]["old"]["merge"] == {"1": 0}


def test_a_role_on_a_merged_member_moves_to_its_group(picker):
    picker.open()
    picker.page.evaluate("() => save()")
    picker.page.evaluate("() => { V2.people = Object.assign({}, V2.people, {merge: {1: 0}, roles: {1: 'kind'}, rpver: D.pver}); localStorage.setItem(KEY2, JSON.stringify(V2)); }")
    picker.open()
    assert picker.page.evaluate("() => [S.roles, withRole('kind')]") == [{"0": "kind"}, [0]]


def test_photos_from_another_year_show_the_year(picker):
    to_wall(picker)
    go_page(picker, 4)
    r = picker.page.evaluate("""() => { const p = vis[0], q = vis[1]; p.t0 = p.t; p.t -= 365 * 86400;
      wFresh(); render(); const y = new Date(p.t * 1000).getUTCFullYear();
      NEWEST[photoMonth(p)] = Math.max(NEWEST[photoMonth(p)], y + 1); render();
      const c = document.querySelector('#main .wc[data-wc="' + p.i + '"] .nbm.yr'), d = document.querySelector('#main .wc[data-wc="' + q.i + '"] .yr');
      return {y, c: c && c.textContent, d: !!d, wy: WALL_YEAR}; }""")
    assert str(r["y"]) in r["c"] and not r["d"]     # only the older year of a month is marked
    picker.page.evaluate("() => { F.fin = false; render(); }")
    assert picker.page.locator("#main .t .bd .yr").count() >= 1


def test_flip_through_shows_only_placed_photos_and_changes_nothing(picker):
    before = to_wall(picker)
    go_page(picker, 4)
    picker.page.click("[data-wacc]")                          # page 4 placed, page 5 only suggested
    saved = pages(picker)
    picker.page.click(".wpt [data-wshow]")
    show = picker.page.locator("#wshow")
    assert show.is_visible() and "4 / 13" not in show.inner_text() and "5 / 13" in show.inner_text()
    placed = [f for f in slots(picker, 4) if f]
    assert show.locator(".fr img").count() == len(placed)    # what is placed, nothing suggested
    picker.page.keyboard.press("ArrowRight")
    assert picker.page.evaluate("() => WS.m") == 5
    assert show.locator(".fr img").count() == 0 and show.locator(".fr.empty").count() > 0
    picker.page.keyboard.press("s")                           # keys of the app do not act behind it
    picker.page.keyboard.press("Enter")
    picker.page.keyboard.press("End")
    assert picker.page.evaluate("() => WS.m") == 12 and "13 / 13" in show.inner_text()
    picker.page.keyboard.press("Escape")
    assert show.is_hidden() and picker.page.evaluate("() => WE.m") == 12
    assert pages(picker) == saved and advent(picker) == before


def test_flip_through_starts_at_the_cover_from_the_overview(picker):
    to_wall(picker)
    go_page(picker, 3)
    picker.page.keyboard.press("Escape")                      # overview of all pages
    picker.page.click(".wacts [data-wshow]")
    assert picker.page.evaluate("() => WS.m") == 0 and "1 / 13" in picker.page.locator("#wshow").inner_text()
    picker.page.click("#wshow [data-ws='close']")
    assert picker.page.locator("#wshow").is_hidden() and picker.page.locator(".wovp").count() == 13


def test_choosing_a_placed_frame_marks_its_photo_on_the_right(picker):
    to_wall(picker)
    picker.page.set_viewport_size({"width": 1280, "height": 600})
    go_page(picker, 4)
    picker.page.evaluate("() => wSetK(1)")
    last = picker.page.evaluate("() => vis[vis.length - 1].f")
    picker.page.locator("#main .wc").last.click()               # far down the list into frame 2
    assert slots(picker, 4)[1] == last
    picker.page.click(".sheet.big .fr[data-k='0']")
    picker.page.click(".sheet.big .fr[data-k='1']")
    cur = picker.page.locator("#main .wc.cur")
    assert picker.page.evaluate("() => P[+document.querySelector('#main .wc.cur').dataset.wc].f") == last
    assert "im Rahmen" in cur.inner_text()
    box = cur.bounding_box()
    assert box and 0 <= box["y"] and box["y"] + box["height"] <= 600 + 1   # scrolled into view
    picker.page.keyboard.press("Enter")                          # the photo already in the frame: nothing changes
    cur.click()
    assert slots(picker, 4)[1] == last


def test_frozen_suggestion_of_a_missing_photo_is_replaced(picker):
    to_wall(picker)
    go_page(picker, 4)
    picker.page.evaluate("() => { wallPut(vis[0], 4, 0); render(); }")
    picker.page.evaluate("() => { const v = JSON.parse(localStorage.getItem(KEY2)); v.projects[WID].pages[4].sug[1] = 'GONE.JPG'; localStorage.setItem(KEY2, JSON.stringify(v)); }")
    picker.open()
    picker.page.click("#bFin")
    go_page(picker, 4)                                           # the picker fixture fails the test on any page error
    g = picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4])")
    assert "GONE.JPG" not in g and g[1]


def test_frozen_suggestions_are_not_reused_by_other_pages_after_a_reload(picker):
    to_wall(picker)
    go_page(picker, 4)
    picker.page.evaluate("() => { wallPut(vis[0], 4, 0); render(); }")
    frozen = set(f for f in pages(picker)[4]["sug"] if f)
    assert frozen
    picker.open()
    picker.page.click("#bFin")
    for m in (3, 5):
        go_page(picker, m)
        assert not frozen & set(f for f in picker.page.evaluate(f"() => ghostsOf(wp(), wp().pages[{m}])") if f)
    go_page(picker, 4)
    assert set(f for f in picker.page.evaluate("() => ghostsOf(wp(), wp().pages[4])") if f) == frozen


def test_layouts_chosen_before_the_layout_rule_are_kept(picker):
    to_wall(picker)
    picker.page.evaluate("""() => { const v = JSON.parse(localStorage.getItem(KEY2)), w = v.projects[WID]; delete w.lv;
      w.pages.forEach(pg => { if (pg.m) { pg.lay = pg.m % 2 ? 'm2' : 'm1'; pg.n = pg.m % 2 ? 2 : 1; delete pg.lh; pg.slots = [null, null, null, null]; } });
      localStorage.setItem(KEY2, JSON.stringify(v)); }""")
    picker.open()
    picker.page.click("#bFin")
    assert [pg["lay"] for pg in pages(picker)[1:]] == ["m2" if m % 2 else "m1" for m in range(1, 13)]


def test_carried_merges_never_form_a_cycle(picker):
    picker.open()
    picker.page.evaluate("() => save()")
    picker.page.evaluate("""() => { const files = id => P.filter(p => p.pe0.includes(id)).map(p => p.f).slice(0, 20);
      V2.people = Object.assign({}, V2.people, {pver: 'old', names: {10: 'A', 11: 'B'}, merge: {10: 11, 12: 13},
        sig: {10: files(0), 13: files(0), 11: files(1), 12: files(1)}});
      localStorage.setItem(KEY2, JSON.stringify(V2)); }""")
    picker.open()
    m = picker.page.evaluate("() => S.merge")
    assert not ("0" in m and "1" in m), m

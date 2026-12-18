"use strict";
/* Seiten-Editor des Wandkalenders (Ansicht "Seiten"). Links eine Seite groß, rechts die Vorauswahl für den gewählten
   Rahmen. Leere Rahmen sind mit dem besten freien Vorschlag vorgefüllt (blass); übernehmen, tauschen oder ein anderes
   Foto aus dem Raster wählen. Den Ausschnitt stellt man direkt im gewählten Rahmen ein: Foto ziehen verschiebt,
   Mausrad oder zwei Finger zoomen, dazu die Leiste unter dem Rahmen.
   Vorschläge (ghost) gelten nur für diese Sitzung; gespeichert werden nur gelegte Fotos, mit Ausschnitt x, y (Prozent
   wie object-position) und z (Zoom 1–3) im Platz. */
/* moved: Markierung im Raster seit der Wahl des Rahmens bewegt (erst dann ersetzt Enter ein gelegtes Foto);
   armed: der Rahmen wurde angeklickt, erst dann zoomt das Mausrad (sonst scrollt es die Seite) */
const WE = {ov: false, m: null, k: 0, alt: 0, only: false, adv: "", ghost: {}, moved: false, armed: false, rules: false, laid: false};
const Z_MAX = 3;
const isQuerR = r => rectAR(r) > 1.1, isHochR = r => rectAR(r) < 0.9;
const shapeName = r => isQuerR(r) ? L("quer", "landscape") : isHochR(r) ? L("hoch", "portrait") : L("quadratisch", "square");
const cmTxt = r => Math.round(r[2] * PAGE_MM[0] / 10) + " × " + Math.round(r[3] * PAGE_MM[1] / 10) + " cm";
const hasSize = p => p.w > 0 && p.h > 0;
/* Abstand des Aufnahmemonats zur Seite: 0 gleich, 1 ein Monat danach, 11 einer davor */
const nbOf = (p, m) => m === 0 ? 0 : (photoMonth(p) - m + 12) % 12;
const slotZ = s => s && s.z >= 1 ? Math.min(s.z, Z_MAX) : 1;
const effDpi = (p, r, s) => hasSize(p) ? Math.round(slotDpi(p, r) / slotZ(s)) : 0;
const shapeFit = (p, r) => hasSize(p) && (isQuerR(r) ? p.w > p.h : isHochR(r) ? p.w < p.h : false);
const cx = s => s.x === undefined || isNaN(+s.x) ? 50 : +s.x, cy = s => s.y === undefined || isNaN(+s.y) ? 50 : +s.y;
const imgStyle = s => s && (s.x !== undefined || s.y !== undefined || s.z) ? ' style="object-position:' + cx(s) + "% " + cy(s) + "%;transform:scale(" + slotZ(s) + ");transform-origin:" + cx(s) + "% " + cy(s) + '%"' : "";
const clampS = s => { const r = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, +v || lo)) * 100) / 100; s.x = r(s.x, 0, 100); s.y = r(s.y, 0, 100); s.z = r(s.z, 1, Z_MAX); };
const ICON = {  /* eigene SVG-Symbole: sehen überall gleich aus, kein Emoji */
  out: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>',
  in: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8M12 8v8"/></svg>',
  reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/></svg>',
  del: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
};

/* Gesichter: fb = Bereich aller deutlichen Gesichter [links, oben, rechts, unten] als Anteile des Fotos (build.py).
   Der Rahmen zeigt bei Zoom 1 den Anteil cw × ch des Fotos. Passen nicht alle Gesichter hinein, steht das Foto in den
   Vorschlägen hinter allen, deren Gesichter passen; gelegt wird es so, dass die Gesichter in der Mitte des Ausschnitts liegen. */
const visFrac = (p, r) => { const a = rectAR(r), b = p.w / p.h; return b > a ? [a / b, 1] : [1, b / a]; };
const facesFit = (p, r) => { if (!p.fb || !hasSize(p)) return true; const [cw, ch] = visFrac(p, r); return p.fb[2] - p.fb[0] <= cw + 0.01 && p.fb[3] - p.fb[1] <= ch + 0.01; };
function facePos(p, r) {
  if (!p.fb || !hasSize(p)) return null; const [cw, ch] = visFrac(p, r);
  const ax = (c, f) => f >= 0.999 ? 50 : Math.round(Math.max(0, Math.min(1, (c - f / 2) / (1 - f))) * 100);
  const o = {x: ax((p.fb[0] + p.fb[2]) / 2, cw), y: ax((p.fb[1] + p.fb[3]) / 2, ch)}; return o.x === 50 && o.y === 50 ? null : o;
}
/* neuer Platz: Ausschnitt auf die Gesichter (nur gespeichert, wenn er von der Mitte abweicht) */
const newSlot = (p, r) => Object.assign({f: p.f}, r && facePos(p, r) || {});
function placedSet(w) { const s = new Set(); w.pages.forEach(pg => pg.slots.forEach(x => x && s.add(x.f))); return s; }
/* ---------- Regeln für die Vorschläge (Standardwerte in app/rules.js, eigene Werte in S.rules, Rollen in S.roles) ---------- */
const RULE = id => RULES.find(q => q.id === id);
const ruleUser = q => isObj(S.rules[q.id]) ? S.rules[q.id] : {};
const ruleOn = q => typeof ruleUser(q).an === "boolean" ? ruleUser(q).an : q.an !== false;
const ruleW = q => { const v = ruleUser(q).gewicht; return typeof v === "number" && v >= 0 ? Math.min(v, q.max || 99) : q.gewicht; };
const ruleMin = q => { const v = ruleUser(q).minuten; return typeof v === "number" && v >= 1 ? Math.min(v, 600) : q.minuten; };
const ruleIf = id => { const q = RULE(id); return q && ruleOn(q) ? q : null; };
const withRole = role => EP.filter(e => S.roles[e.id] === role).map(e => e.id);
let WHY = new Map();  /* Punkte und Gründe der zuletzt berechneten Kandidaten, für den Tooltip */
/* Was die Regeln über die Seite wissen müssen: die anderen Fotos auf der Seite (gelegt oder vorgeschlagen, ohne den
   Rahmen selbst) und wie oft jede Person schon im Kalender liegt (nur gelegte Fotos, ohne diesen Rahmen) */
function ruleCtx(w, pg, k) {
  const g = WE.ghost[pg.m] || [], page = [], cal = {};
  for (let j = 0; j < pg.n; j++) { if (j === k) continue; const f = pg.slots[j] ? pg.slots[j].f : g[j], p = f && byName.get(f); if (p) page.push(p); }
  w.pages.forEach(q => q.slots.forEach((s, j) => { if (!s || j >= q.n || (q.m === pg.m && j === k)) return; const p = byName.get(s.f); if (p) p.pe.forEach(id => cal[id] = (cal[id] || 0) + 1); }));
  const cnt = {}; page.forEach(p => p.pe.forEach(id => cnt[id] = (cnt[id] || 0) + 1));
  return {page, cnt, cal, kids: withRole("kind"), parents: withRole("eltern")};
}
/* Ausgleich: Personen der Rolle, die seltener vorkommen als im Schnitt, bringen Pluspunkte, häufigere Minuspunkte (je höchstens 1) */
function balance(p, ids, cnt) {
  if (ids.length < 2) return 0; const avg = ids.reduce((a, id) => a + (cnt[id] || 0), 0) / ids.length;
  return p.pe.filter(id => ids.includes(id)).reduce((a, id) => a + Math.max(-1, Math.min(1, avg - (cnt[id] || 0))), 0);
}
function sameScene(p, o, min) { return o.f !== p.f && ((o.g === p.g && gsz[p.g] > 1) || Math.abs(o.t - p.t) <= min * 60); }
/* Punkte eines Fotos für einen Rahmen, mit den Regeln, die gewirkt haben */
function wScore(p, pg, r, c) {
  const why = [], base = rankScore(p); let s = base, q;
  const add = (id, v) => { s += v; if (Math.abs(v) >= 0.05) why.push([id, v]); };
  if ((q = ruleIf("form"))) add("form", shapeFit(p, r) ? ruleW(q) : 0);
  if ((q = ruleIf("nachbarmonat"))) add("nachbarmonat", nbOf(p, pg.m) ? -ruleW(q) : 0);
  if ((q = ruleIf("druck"))) add("druck", hasSize(p) && dpiLevel(slotDpi(p, r)) === 0 ? -ruleW(q) : 0);
  if ((q = ruleIf("kinder_seite"))) add("kinder_seite", ruleW(q) * balance(p, c.kids, c.cnt));
  if ((q = ruleIf("eltern_kalender"))) add("eltern_kalender", ruleW(q) * balance(p, c.parents, c.cal));
  if ((q = ruleIf("eine_szene"))) add("eine_szene", c.page.some(o => sameScene(p, o, ruleMin(q))) ? -ruleW(q) : 0);
  const last = !!ruleIf("gesichter") && !facesFit(p, r); if (last) why.push(["gesichter", -1]);  /* harte Regel: eigene Stufe hinter allen anderen, ohne Punkte */
  return {s, base, why, last};
}
const num = v => v.toLocaleString(LOC, {maximumFractionDigits: 1, minimumFractionDigits: 1});
const whyTxt = x => !x ? "" : "\n" + L("Grundwert ", "Base ") + num(x.base) + x.why.map(([id, v]) => { const t = RULE(id).warum[v > 0 ? 0 : 1]; return "\n" + (RULE(id).hart ? "" : (v > 0 ? "+" : "−") + num(Math.abs(v)) + " ") + L(t[0], t[1]); }).join("");
/* nach einer Änderung an Rollen, Regeln oder Personen: alle Vorschläge neu, Markierung wieder auf den Vorschlag */
function wFresh() { Object.keys(WE.ghost).forEach(m => { const w = wp(); if (!(w && locked(w.pages[m]))) delete WE.ghost[m]; }); WE.alt = -1; WE.moved = false; }
/* Overlay „Regeln“ schließen: Esc oder ein Klick daneben (der Klick wirkt in der Seite dann nicht, wie bei den anderen Menüs) */
function closeRules() { WE.rules = false; render(); const b = document.querySelector('#main [data-wrules="1"]'); if (b) b.focus(); }
document.addEventListener("click", e => { if (!WE.rules || e.target.closest(".wrules, [data-wrules], #pv")) return; const inMain = !!e.target.closest("#main"); closeRules(); if (inMain) { e.stopPropagation(); e.preventDefault(); } }, true);
document.addEventListener("keydown", e => { if (WE.rules && e.key === "Escape" && $("pv").hidden) { e.stopPropagation(); e.preventDefault(); closeRules(); } }, true);
/* Feld „Regeln“: je Regel ein Schalter und ein Regler fürs Gewicht; gespeichert im Browser, „Standard“ nimmt die Werte aus app/rules.js */
function rulesHtml() {
  const has = role => withRole(role).length > 0;
  const roleName = v => { const t = ROLES.find(x => x[0] === v)[1]; return L(t[0], t[1]); };
  const roleHint = q => q.rolle && withRole(q.rolle).length < 2 ? '<small class="hint">' + L("Wirkt erst, wenn mindestens zwei Personen die Rolle „" + roleName(q.rolle) + "“ haben.", "Only takes effect once at least two people have the role “" + roleName(q.rolle) + "”.") + "</small>" : "";
  return '<div class="wrules" role="dialog" aria-label="' + L("Regeln für die Vorschläge", "Rules for the suggestions") + '"><div class="wrtop"><b>' + L("Regeln für die Vorschläge", "Rules for the suggestions") + '</b><button class="x" data-wrules="0" aria-label="' + L("Schließen (Esc)", "Close (Esc)") + '">✕</button></div>' + RULES.map(q => {
    const on = ruleOn(q), w = ruleW(q), id = esc(q.id);
    return '<div class="wr' + (on ? "" : " off") + '"><label title="' + esc(L(q.info[0], q.info[1])) + '"><input type="checkbox" data-rule-on="' + id + '"' + (on ? " checked" : "") + "><span>" + esc(L(q.text[0], q.text[1])) + "</span></label>" +
      (q.hart ? '<span class="hint">' + L("ohne Gewicht", "no weight") + "</span>" : '<input type="range" min="0" max="' + q.max + '" step="0.1" value="' + w + '" data-rule-w="' + id + '"' + (on ? "" : " disabled") + ' aria-label="' + esc(L("Gewicht: " + q.text[0], "Weight: " + q.text[1])) + '"><output>' + num(w) + "</output>") +
      (q.minuten ? '<label class="wrmin"><input type="number" min="1" max="600" value="' + ruleMin(q) + '" data-rule-min="' + id + '"' + (on ? "" : " disabled") + ' aria-label="' + L("Minuten Abstand", "Minutes apart") + '"> ' + L("Min. Abstand", "min apart") + "</label>" : "") + roleHint(q) + "</div>";
  }).join("") + '<div class="wracts"><button data-pv="1">' + L("Rollen vergeben …", "Assign roles …") + '</button><button data-rule-reset="1">' + L("Standard", "Defaults") + '</button><span class="hint">' + L("Rollen: ", "Roles: ") + (has("kind") || has("eltern") ? ROLES.map(([v, t]) => withRole(v).length + " " + L(t[0], t[1])).join(", ") : L("noch keine", "none yet")) + "</span></div></div>";
}
function ruleSet(id, k, v) { const u = Object.assign({}, isObj(S.rules[id]) ? S.rules[id] : {}); u[k] = v; S.rules = Object.assign({}, S.rules, {[id]: u}); save(); wFresh(); }
$("main").addEventListener("input", e => { const t = e.target; if (t.dataset && t.dataset.ruleW !== undefined && t.nextElementSibling) t.nextElementSibling.textContent = num(+t.value); });
$("main").addEventListener("change", e => {
  const t = e.target, d = t.dataset || {}, sel = ["ruleOn", "ruleW", "ruleMin"].find(k => d[k] !== undefined); if (!sel || !RULE(d[sel])) return;
  if (sel === "ruleOn") ruleSet(d.ruleOn, "an", t.checked);
  else if (sel === "ruleW") ruleSet(d.ruleW, "gewicht", Math.round(+t.value * 10) / 10);
  else { const v = Math.round(+t.value); if (!(v >= 1)) { t.value = ruleMin(RULE(d.ruleMin)); return; } ruleSet(d.ruleMin, "minuten", Math.min(v, 600)); }
  render(); const el = document.querySelector('#main [data-' + sel.replace(/[A-Z]/g, c => "-" + c.toLowerCase()) + '="' + d[sel] + '"]'); if (el) el.focus();
});
/* Kandidaten für einen Rahmen: freie Fotos der Vorauswahl (ohne Advent), Monat ±1; passende Form vor, Nachbarmonat und
   zu kleine Auflösung nach hinten, sonst die empfohlene Reihenfolge */
/* Fotos ohne Stern, die trotzdem gut sind (Regel „ohne_stern“): scharf, mit Gesicht, nicht abgelehnt, nicht aussortiert */
const NOSTAR_MAX = 12, NOSTAR_MIN = 1.5;
const extraOk = p => !!ruleIf("ohne_stern") && !sel.has(p.f) && !rej.has(p.f) && !isOut(p) && hasFace(p) && p.s >= SHARP_MIN && rankScore(p) >= NOSTAR_MIN;
let NOSTAR = new Set();  /* welche Kandidaten der zuletzt berechneten Liste keinen Stern haben */
let ADVS = new Set();  /* welche Kandidaten Advent-Fotos sind: in der Liste, aber nie Vorschlag im Rahmen */
function wCands(w, pg, k, skip) {
  const r = LAYOUTS[pg.lay].r[k]; if (!r) return [];
  const used = placedSet(w); (skip || []).forEach(f => used.add(f));
  /* Advent-Fotos (Türchen, Titelbild) stehen einsortiert mit in der Liste (Reinhard), werden aber nie von selbst in einen Rahmen gelegt */
  const isAdv = p => fin.has(p.f) || cover === p.f;
  const okHere = p => p && (pg.m === 0 || [0, 1, 11].includes(nbOf(p, pg.m))) && (!WE.only || nbOf(p, pg.m) === 0), fits = p => okHere(p) && !used.has(p.f);
  const c = ruleCtx(w, pg, k), rank = ps => ps.map(p => [p, wScore(p, pg, r, c)]).sort((a, b) => a[1].last - b[1].last || b[1].s - a[1].s || a[0].t - b[0].t);
  const pool = new Set(sel); if (cover) pool.add(cover);
  const out = rank([...pool].map(f => byName.get(f)).filter(fits));
  /* danach, nie davor: die besten Fotos ohne Stern, ohne solche, deren Gesichter nicht passen */
  const ex = ruleIf("ohne_stern") ? rank(P.filter(p => fits(p) && !isAdv(p) && extraOk(p))).filter(a => !a[1].last).slice(0, NOSTAR_MAX) : [];
  /* das Foto im gewählten Rahmen steht mit in der Liste (an seinem Platz, sonst ganz vorne), damit es dort markiert ist */
  const own = pg.slots[k] && byName.get(pg.slots[k].f);
  if (own && !out.some(a => a[0] === own)) { const a = [own, wScore(own, pg, r, c)]; if (okHere(own) && sel.has(own.f)) { out.push(a); out.sort((x, y) => x[1].last - y[1].last || y[1].s - x[1].s || x[0].t - y[0].t); } else out.unshift(a); }
  const all = out.concat(ex);
  WHY = new Map(all.map(a => [a[0].f, a[1]])); NOSTAR = new Set(ex.map(a => a[0].f)); ADVS = new Set(out.filter(a => isAdv(a[0])).map(a => a[0].f));
  return all.map(a => a[0]);
}
/* Vorschläge der Seite: fehlende oder ungültige (inzwischen gelegt, nicht mehr in der Vorauswahl) neu suchen */
/* Eingefroren (Reinhard): sobald auf einer Seite ein Foto liegt, bleiben ihre übrigen Vorschläge fest und werden mit der
   Seite gespeichert (sug). Neu berechnet wird nur ein Vorschlag, der nicht mehr frei ist, oder alles mit „Neu vorfüllen“. */
const locked = pg => !!pg && pg.slots.slice(0, pg.n).some(Boolean);
function ghostsOf(w, pg) {
  const frozen = q => locked(q) && Array.isArray(q.sug) ? [0, 1, 2, 3].map(k => typeof q.sug[k] === "string" && byName.has(q.sug[k]) ? q.sug[k] : null) : null;
  if (!WE.ghost[pg.m] && frozen(pg)) WE.ghost[pg.m] = frozen(pg);
  const g = WE.ghost[pg.m] || (WE.ghost[pg.m] = [null, null, null, null]), used = placedSet(w);
  /* belegt sind auch die Vorschläge anderer Seiten: die der Sitzung und die eingefrorenen noch nicht besuchter Seiten */
  const others = []; w.pages.forEach(q => { if (q.m === pg.m) return; const o = WE.ghost[q.m] || frozen(q); if (o) o.forEach(f => f && others.push(f)); });
  const mine = locked(pg);
  for (let k = 0; k < WALL_MAX; k++) {
    if (k >= pg.n || pg.slots[k]) { g[k] = null; continue; }
    const f = g[k], gp = f && byName.get(f);
    if (gp && (sel.has(f) || extraOk(gp)) && !used.has(f) && !fin.has(f) && cover !== f && g.indexOf(f) === k && (mine || !others.includes(f))) continue;
    const c = wCands(w, pg, k, others.concat(g.filter(Boolean))).find(p => !ADVS.has(p.f)); g[k] = c ? c.f : null;
  }
  if (locked(pg)) pg.sug = g.slice(); else delete pg.sug;  /* gespeichert beim nächsten save() */
  return g;
}
function refill(w, m) { delete WE.ghost[m]; delete w.pages[m].sug; ghostsOf(w, w.pages[m]); save(); }
function firstEmpty(pg, from) { for (let i = 0; i < pg.n; i++) { const k = (from + i) % pg.n; if (!pg.slots[k]) return k; } return -1; }
/* Foto in einen bestimmten Rahmen legen; ein Foto, das dort lag, geht zurück in die Vorauswahl */
function wallPut(p, m, k) {
  const w = wp(); if (!w || !p) return; const pg = w.pages[m]; if (k < 0 || k >= pg.n) return;
  const at = wallWhere(p.f); if (at) w.pages[at.m].slots[at.k] = null;
  const old = pg.slots[k] && pg.slots[k].f !== p.f && byName.get(pg.slots[k].f);
  pg.slots[k] = newSlot(p, LAYOUTS[pg.lay].r[k]); sel.add(p.f); rej.delete(p.f);
  Object.keys(WE.ghost).forEach(x => WE.ghost[x].forEach((f, j) => { if (f === p.f) WE.ghost[x][j] = null; }));
  /* Die anderen Vorschläge der Seite bleiben stehen und sind ab jetzt eingefroren (Reinhard), siehe ghostsOf */
  ghostsOf(w, pg);
  if (at && at.m !== m) toast(L("Von " + pageName(at.m) + " hierher verschoben.", "Moved here from " + pageName(at.m) + "."));
  else if (fin.has(p.f) || cover === p.f) toast(L("Hinweis: Dieses Foto ist auch im Adventkalender.", "Note: this photo is also in the Advent calendar."));
  else if (old) toast(L("Foto im Rahmen " + (k + 1) + " ersetzt.", "Photo in frame " + (k + 1) + " replaced."));
  const nx = firstEmpty(pg, k + 1); WE.k = nx >= 0 ? nx : k; WE.alt = 0; WE.moved = false; WE.armed = false;
  wallChanged(p);
}
function acceptGhost(m, k) { const w = wp(), f = w && (WE.ghost[m] || [])[k]; if (f) wallPut(byName.get(f), m, k); }
function acceptPage(m) {
  const w = wp(); if (!w) return; const pg = w.pages[m], g = ghostsOf(w, pg); let n = 0;
  for (let k = 0; k < pg.n; k++) if (!pg.slots[k] && g[k]) { pg.slots[k] = newSlot(byName.get(g[k]), LAYOUTS[pg.lay].r[k]); sel.add(g[k]); rej.delete(g[k]); g[k] = null; n++; }
  if (!n) return; WE.alt = 0; const nx = firstEmpty(pg, 0); if (nx >= 0) WE.k = nx; wallChanged(); toast(L("Seite übernommen.", "Page accepted."));
}
/* Tauschen innerhalb der Seite, auch mit einem Vorschlag: was übrig bleibt, wird wieder Vorschlag */
function swapK(m, a, b) {
  const w = wp(); if (!w || a === b) return; const pg = w.pages[m], g = ghostsOf(w, pg);
  [pg.slots[a], pg.slots[b]] = [pg.slots[b], pg.slots[a]]; [g[a], g[b]] = [g[b], g[a]];
  [a, b].forEach(k => { if (pg.slots[k]) g[k] = null; });
  WE.k = b; WE.moved = false; WE.armed = false; wallChanged(); if (pg.slots[a] || pg.slots[b]) toast(L("Getauscht.", "Swapped."));
}
/* Layouts abwechselnd: passend zur Mischung aus Hoch- und Querformaten der freien Fotos des Monats (±1), nie zweimal
   dasselbe hintereinander, oft benutzte seltener. Seiten mit gelegten Fotos behalten ihr Layout. */
/* Layouts der leeren Seiten verteilen: nie dasselbe wie die Seite davor oder danach, passend zu den Hoch- und
   Querformaten des Monats, oft Benutztes nach hinten. Seiten mit Fotos bleiben. Gibt die Zahl geänderter Seiten zurück.
   auto (Regel „layouts“, ohne Meldung): von Hand gewählte Layouts (lh) bleiben auch; nach dem ersten Lauf der Sitzung
   ändert sich eine Seite nur noch, wenn sie dasselbe Layout hat wie ihr Nachbar. */
function spreadLayouts(w, auto) {
  const ids = Object.keys(LAYOUTS).filter(id => LAYOUTS[id].k !== "c" && layN(id) >= 3), used = {}, placed = placedSet(w);
  const fixed = pg => pg.slots.some(Boolean) || (auto && pg.lh);
  let prev = "", n = 0;
  for (let m = 1; m <= 12; m++) {
    const pg = w.pages[m], next = m < 12 ? w.pages[m + 1].lay : "";
    if (fixed(pg) || (auto && WE.laid && pg.lay !== prev && !(m < 12 && fixed(w.pages[m + 1]) && pg.lay === next))) { prev = pg.lay; used[pg.lay] = (used[pg.lay] || 0) + 1; continue; }
    const pool = [...sel].map(f => byName.get(f)).filter(p => p && hasSize(p) && !placed.has(p.f) && !fin.has(p.f) && cover !== p.f && [0, 1, 11].includes(nbOf(p, m)));
    const H = pool.filter(p => p.h > p.w).length, Q = pool.length - H;
    const nx = m < 12 && fixed(w.pages[m + 1]) ? next : "";  /* auch nicht wie die feste Seite danach */
    let best = pg.lay, bs = -1e9;
    ids.forEach((id, i) => { const fr = LAYOUTS[id].r, hp = fr.filter(isHochR).length, hq = fr.filter(isQuerR).length;
      const sc = -2 * (Math.max(0, hp - H) + Math.max(0, hq - Q)) + (fr.length === 4 ? 0.3 : 0) - (id === prev || id === nx ? 5 : 0) - 0.8 * (used[id] || 0) + ((m * 7 + i * 3) % 5) * 0.01;
      if (sc > bs) { bs = sc; best = id; } });
    if (best !== pg.lay) { n++; pg.lay = best; pg.n = layN(best); delete WE.ghost[m]; }
    if (!auto) delete pg.lh;
    prev = best; used[best] = (used[best] || 0) + 1;
  }
  if (auto) WE.laid = true;
  return n;
}
function autoLayouts() {
  const w = wp(); if (!w) return; const n = spreadLayouts(w, false);
  wallChanged(); toast(n ? L("Layouts neu verteilt. Seiten mit Fotos bleiben, wie sie sind.", "Layouts redistributed. Pages with photos stay as they are.") : L("Die Layouts passen schon.", "The layouts already fit."));
}
/* Regel „layouts“: vor jedem Zeichnen des Editors, still; gespeichert wird nur, wenn sich etwas ändert */
function autoLayoutsQuiet(w) { if (ruleIf("layouts") && !LOCKED && spreadLayouts(w, true)) { undoQuiet = true; try { save(); } finally { undoQuiet = false; } } }  /* still: kein Rückgängig-Schritt */

/* ---------- Darstellung ---------- */
function qualHtml(p, r, s) {
  const d = effDpi(p, r, s); if (!d) return ""; const lv = dpiLevel(d); if (lv === 2) return "";
  const t = lv ? L("Druckqualität knapp", "Print quality low") : L("Zu niedrig für den Druck", "Too low for print");
  return (lv ? "" : '<span class="wtint"></span><span class="warn" aria-hidden="true">⚠</span>') + '<span class="qbar q' + lv + '" title="' + t + " · " + d + " dpi " + L("bei ", "at ") + cmTxt(r) + '">' + (lv ? "▲ " : "⚠ ") + '<span class="lt">' + t + '</span><span class="st">' + (lv ? L("knapp", "low") : L("zu niedrig", "too low")) + "</span> · " + d + " dpi</span>";
}
function frameHtml(w, pg, k, g) {
  const r = LAYOUTS[pg.lay].r[k], s = pg.slots[k], f = s ? s.f : g[k], p = f && byName.get(f), tgt = k === WE.k, crop = tgt && s && p;
  const pos = "left:" + r[0] * 100 + "%;top:" + r[1] * 100 + "%;width:" + r[2] * 100 + "%;height:" + r[3] * 100 + "%";
  const tip = (k + 1) + L(". Rahmen, ", ". frame, ") + shapeName(r) + ", " + cmTxt(r);
  const cls = "fr" + (s ? (p ? "" : " gone") : p ? " ghost" : " empty") + (tgt ? " tgt" : "") + (crop ? " crop" : "");
  let h = '<div class="' + cls + '" data-k="' + k + '" style="' + pos + '" title="' + esc(tip + (crop ? L(" · Foto ziehen verschiebt, Mausrad oder zwei Finger zoomen", " · drag the photo to move it, wheel or two fingers to zoom") : p ? L(" · ziehen zum Tauschen", " · drag to swap") : "")) + '"' + (p && !crop ? ' draggable="true"' : "") + ">";
  if (s && !p) h += '<span class="gtxt">' + L("nicht in diesem Fotostand", "not in this photo set") + "</span>";
  if (p) h += '<img src="' + url("prev", p) + '" alt=""' + imgStyle(s || facePos(p, r)) + ">";
  if (p && s) { h += qualHtml(p, r, s); const a = advLabel(p); if (a) h += '<span class="adv">' + esc(a) + "</span>"; }
  if (p && otherYear(p)) h += '<span class="fyr">' + otherYear(p) + "</span>";
  if (p && !s) h += '<span class="gl">' + L("Vorschlag", "Suggestion") + (sel.has(p.f) ? "" : L(" · ☆ ohne Stern", " · ☆ no star")) + "</span>";
  if (!f) h += '<span class="plus">+</span>';
  if (crop) h += '<span class="gr" draggable="true" title="' + L("Ziehen, um mit einem anderen Rahmen zu tauschen", "Drag to swap with another frame") + '">⠿ ' + L("tauschen", "swap") + "</span>";
  if (s && !crop) h += '<button class="x" data-unslot="' + pg.m + ":" + k + '" title="' + L("Von der Seite nehmen", "Remove from the page") + '" aria-label="' + L("Von der Seite nehmen", "Remove from the page") + '">✕</button>';
  if (tgt) h += '<span class="no">' + (k + 1) + "</span>";
  return h + "</div>";
}
function toolbarHtml(pg) {
  const k = WE.k, s = pg.slots[k], r = LAYOUTS[pg.lay].r[k]; if (!s || !r || !byName.get(s.f)) return "";
  const top = Math.min(r[1] + r[3], 0.93) * 100, b = (a, i, t) => '<button ' + a + ' title="' + t + '" aria-label="' + t + '">' + ICON[i] + "</button>";
  const side = r[0] + r[2] / 2 < 0.5 ? "left:" + r[0] * 100 : "right:" + (1 - r[0] - r[2]) * 100;  /* bündig mit dem Rahmen, zur Seitenmitte hin */
  return '<div class="ftb" style="' + side + "%;top:calc(" + top + '% + 8px)">' + b('data-wz="-1"', "out", L("Verkleinern", "Zoom out")) + b('data-wz="1"', "in", L("Vergrößern", "Zoom in")) + '<i id="wzv">' + Math.round(slotZ(s) * 100) + " %</i>" + b('data-wz="0"', "reset", L("Ausschnitt zurücksetzen", "Reset the crop")) + b('data-unslot="' + pg.m + ":" + k + '"', "del", L("Foto aus dem Rahmen nehmen", "Remove the photo from the frame")) + "</div>";
}
function zoomLine(pg) {
  const s = pg.slots[WE.k], p = s && byName.get(s.f); if (!p) return "";
  const d = effDpi(p, LAYOUTS[pg.lay].r[WE.k], s), lv = d ? dpiLevel(d) : 2;
  return L("Ziehen verschiebt · ", "Drag to move · ") + ICON.out + ICON.in + L(" oder Mausrad zoomt", " or wheel to zoom") + ' · <b id="wzl">' + Math.round(slotZ(s) * 100) + ' %</b><span id="wzd">' + (d ? " · " + d + " dpi" + (lv === 2 ? "" : lv ? L(" ▲ knapp", " ▲ low") : L(" ⚠ zu niedrig", " ⚠ too low")) : "") + "</span>";
}
/* sichtbarer Ausschnitt in der Kachel: was außerhalb der Rahmenform liegt, ist abgedunkelt */
function cropBox(p, r) { if (!hasSize(p)) return ""; const [cw, ch] = visFrac(p, r); if (cw > 0.97 && ch > 0.97) return ""; const fp = facePos(p, r) || {x: 50, y: 50};
  return '<span class="crop" style="left:' + (1 - cw) * fp.x + "%;top:" + (1 - ch) * fp.y + "%;width:" + cw * 100 + "%;height:" + ch * 100 + '%"></span>'; }
function candHtml(p, pg, r, i, ghostF) {
  const nb = nbOf(p, pg.m), d = hasSize(p) ? slotDpi(p, r) : 0, lv = d ? dpiLevel(d) : 2, curI = i === WE.alt;  /* belegter Rahmen: sein Foto ist markiert („✓ im Rahmen“), Enter ersetzt erst nach einer Pfeiltaste */
  const ok = curI ? '<span class="ok">' + (p.f === ghostF ? L("✓ im Rahmen", "✓ in the frame") : "Enter ↵") + "</span>" : "";
  const q = lv === 2 ? "" : (lv ? "" : '<span class="warn" aria-hidden="true">⚠</span>') + '<span class="qb q' + lv + '" title="' + (lv ? L("Druckqualität knapp", "Print quality low") : L("Zu niedrig für den Druck", "Too low for print")) + '">' + (lv ? "▲ " : "✕ ") + d + " dpi</span>";
  return '<button class="wc' + (curI ? " cur" : "") + (NOSTAR.has(p.f) ? " ex" : "") + '" data-wc="' + p.i + '" draggable="true" aria-label="' + esc(fmt(p)) + (NOSTAR.has(p.f) ? L(" · ohne Stern", " · no star") : "") + (nb ? " · " + esc(pageShort(photoMonth(p))) : "") + (lv < 2 ? " · " + d + " dpi" : "") + '" style="aspect-ratio:' + (hasSize(p) ? p.w + "/" + p.h : "4/3") + '" title="' + esc(fmt(p)) + (d ? " · " + d + L(" dpi in diesem Rahmen", " dpi in this frame") : "") + esc(whyTxt(WHY.get(p.f))) + '">' +
    '<img loading="lazy" src="' + url("thumbs", p) + '" srcset="' + tileSrcset(p) + '" sizes="' + TILE_STEPS[Math.min(tileStep, TILE_STEPS.length - 1)] + 'px" alt="">' + cropBox(p, r) + ok + (NOSTAR.has(p.f) ? '<span class="nost">☆ ' + L("ohne Stern", "no star") + "</span>" : "") + (advLabel(p) ? '<span class="adv">' + esc(advLabel(p)) + "</span>" : "") + (facesFit(p, r) ? "" : '<span class="cut" title="' + L("Nicht alle Gesichter passen in diesen Rahmen", "Not all faces fit this frame") + '">✂ ' + L("Gesichter", "faces") + "</span>") + (nb || otherYear(p) ? '<span class="nbm' + (otherYear(p) ? " yr" : "") + '">' + (nb === 11 ? "← " : "") + esc(pageShort(photoMonth(p))) + (otherYear(p) ? " " + otherYear(p) : "") + (nb === 1 ? " →" : "") + "</span>" : "") + q + "</button>";
}
function miniSheet(pg) {
  return '<span class="sheet mini">' + LAYOUTS[pg.lay].r.map((r, k) => { const s = pg.slots[k], p = s && byName.get(s.f);
    return '<span class="fr' + (p ? "" : " empty") + '" style="left:' + r[0] * 100 + "%;top:" + r[1] * 100 + "%;width:" + r[2] * 100 + "%;height:" + r[3] * 100 + '%">' + (p ? '<img loading="lazy" src="' + url("thumbs", p) + '" alt=""' + imgStyle(s) + ">" : "") + "</span>"; }).join("") + (pg.m ? '<span class="calgrid" style="top:' + CAL_TOP * 100 + '%"></span>' : "") + "</span>";
}
function renderPages() {
  const w = wp(); vis = [];
  if (!w) return "<p class='hint'>" + lockedMsg() + "</p>";
  document.documentElement.style.setProperty("--hdh", $("hd").offsetHeight + "px");
  const placed = placedSet(w), filled = w.pages.filter(pg => pg.slots.slice(0, pg.n).every(Boolean)).length;
  const title = "<h2>" + L("Wandkalender ", "Wall calendar ") + WALL_YEAR + '<span class="n">' + filled + L(" von 13 Seiten voll · ", " of 13 pages full · ") + placed.size + L(" Fotos", " photos") + "</span></h2>";
  autoLayoutsQuiet(w);
  if (WE.m === null) { const m = w.pages.findIndex(pg => pg.slots.slice(0, pg.n).some(s => !s)); WE.m = m < 0 ? 0 : m; WE.k = Math.max(0, firstEmpty(w.pages[WE.m], 0)); }
  if (WE.ov) {
    return title + '<div class="wacts"><button class="pri" data-wshow="1">▶ ' + L("Kalender durchblättern", "Flip through the calendar") + '</button><button data-wlays="1">✦ ' + L("Layouts abwechselnd vorschlagen", "Suggest varied layouts") + '</button><span class="hint">' + L("Leere Seiten bekommen ein Layout passend zu den Hoch- und Querformaten ihres Monats, nie zweimal dasselbe hintereinander.", "Empty pages get a layout that fits the portrait and landscape photos of their month, never the same one twice in a row.") + "</span></div>" +
      '<div class="wov">' + w.pages.map(pg => '<button class="wovp' + (pg.m === WE.m ? " here" : "") + '" data-wpg="' + pg.m + '">' + miniSheet(pg) + "<b>" + esc(pageName(pg.m)) + "</b><small>" + pg.slots.slice(0, pg.n).filter(Boolean).length + "/" + pg.n + " · " + esc(layName(pg.lay)) + "</small></button>").join("") + "</div>";
  }
  const pg = w.pages[WE.m]; if (WE.k >= pg.n) WE.k = 0;
  const g = ghostsOf(w, pg), r = LAYOUTS[pg.lay].r[WE.k], s = pg.slots[WE.k];
  const skip = g.filter((f, j) => f && j !== WE.k); Object.keys(WE.ghost).forEach(m => { if (+m !== pg.m) WE.ghost[m].forEach(f => f && skip.push(f)); });
  /* Advent-Filter der Liste (alle / ohne / nur): wirkt nur auf die Liste rechts, das Foto im gewählten Rahmen bleibt sichtbar */
  const list = wCands(w, pg, WE.k, skip).filter(p => !WE.adv || (s && p.f === s.f) || (WE.adv === "only") === (fin.has(p.f) || cover === p.f));
  const inF = s ? s.f : g[WE.k], gi = inF ? list.findIndex(p => p.f === inF) : -1; if (WE.alt === -1 || (gi >= 0 && WE.alt === 0 && !WE.moved)) WE.alt = Math.max(0, gi);
  if (WE.alt >= list.length) WE.alt = Math.max(0, list.length - 1);
  vis = list;
  let h = '<div class="wed"><div class="wleft"><div class="wpgh"><div class="wpn"><button class="nav wsb" data-wside="1" aria-expanded="' + !(V2 && V2.ui && V2.ui.wside === false) + '" title="' + L("Seitenliste ein- oder ausblenden", "Show or hide the page list") + '" aria-label="' + L("Seitenliste", "Page list") + '">☰</button><button class="nav" data-wnav="-1" aria-label="' + L("Vorige Seite", "Previous page") + '">‹</button><h3>' + esc(pageName(pg.m)) + '</h3><button class="nav" data-wnav="1" aria-label="' + L("Nächste Seite", "Next page") + '">›</button></div><div class="wpt">' +
    '<select data-lay="' + pg.m + '" title="' + L("Layout dieser Seite", "Layout of this page") + '">' + Object.keys(LAYOUTS).filter(id => layOk(pg.m, id)).map(id => '<option value="' + id + '"' + (id === pg.lay ? " selected" : "") + ">" + esc(layName(id)) + "</option>").join("") + "</select>" +
    '<button data-wov="1" title="' + L("Alle 13 Seiten (Esc)", "All 13 pages (Esc)") + '">' + L("Alle Seiten", "All pages") + "</button>" + '<button data-wshow="1" title="' + L("Fertigen Kalender im Vollbild durchblättern", "Turn through the finished calendar in full screen") + '">▶ ' + L("Durchblättern", "Flip through") + "</button></div></div>" +
    '<div class="wmode' + (s ? " on" : "") + '" id="wmode">' + zoomLine(pg) + "</div>" +
    '<div class="sheet big">' + LAYOUTS[pg.lay].r.map((x, k) => frameHtml(w, pg, k, g)).join("") + toolbarHtml(pg) + (pg.m ? '<div class="calgrid" style="top:' + CAL_TOP * 100 + '%"></div>' : "") + "</div>";
  const over = pg.slots.map((x, k) => k >= pg.n && x ? k : -1).filter(k => k >= 0);
  if (over.length) h += '<div class="over"><span class="hint">' + L("Passt nicht ins Layout:", "Doesn't fit the layout:") + "</span>" + over.map(k => { const p = byName.get(pg.slots[k].f); return '<span class="ovs">' + (p ? '<img src="' + url("thumbs", p) + '" alt="">' : "") + '<button class="x" data-unslot="' + pg.m + ":" + k + '" title="' + L("Von der Seite nehmen", "Remove from the page") + '">✕</button></span>'; }).join("") + "</div>";
  h += '<div class="wacts"><button class="pri" data-wacc="1"' + (g.some(Boolean) ? "" : " disabled") + ">✓ " + L("Seite übernehmen", "Accept page") + '</button><button data-wre="1">✦ ' + L("Neu vorfüllen", "Suggest again") + '</button><button data-wlays="1">✦ ' + L("Layouts abwechseln", "Vary layouts") + "</button></div></div>";
  h += '<div class="wright"><div class="wrh"><h3>' + L("Für Rahmen ", "For frame ") + (WE.k + 1) + " (" + shapeName(r) + ", " + cmTxt(r) + ")" + (pg.m ? " · " + esc(pageShort(pg.m)) + " ±1" : "") + "</h3>" +
    (pg.m ? '<button class="chip' + (WE.only ? " on" : "") + '" data-wonly="1">' + L("nur ", "only ") + esc(pageShort(pg.m)) + "</button>" : "") +
    '<span class="seg" role="group" aria-label="' + L("Advent-Fotos in der Liste", "Advent photos in the list") + '"><span class="hint">Advent</span>' + [["", L("alle", "all")], ["no", L("ohne", "hide")], ["only", L("nur", "only")]].map(o => '<button class="chip' + (WE.adv === o[0] ? " on" : "") + '" data-wadv="' + o[0] + '" aria-pressed="' + (WE.adv === o[0]) + '">' + o[1] + "</button>").join("") + "</span>" +
    '<button class="chip' + (WE.rules ? " on" : "") + '" data-wrules="1" aria-expanded="' + WE.rules + '">' + L("Regeln", "Rules") + "</button>" + (WE.rules ? rulesHtml() : "") + "</div>" +
    '<p class="hint">' + L("Sortiert nach Eignung. Der helle Ausschnitt zeigt, was im Rahmen zu sehen wäre. Klick oder Ziehen legt das Foto in den Rahmen, Ziehen zwischen Rahmen tauscht.", "Sorted by fit. The bright area shows what the frame would show. Click or drag puts the photo into the frame; drag between frames to swap.") + "</p>" +
    (list.length ? '<div class="wgrid">' + list.map((p, i) => (NOSTAR.has(p.f) && !(i && NOSTAR.has(list[i - 1].f)) ? '<p class="wsep">☆ ' + L("Ohne Stern, aber gut bewertet. Wenn du eines davon auf die Seite legst, bekommt es einen Stern.", "No star, but rated well. Putting one on the page gives it a star.") + "</p>" : "") + candHtml(p, pg, r, i, inF)).join("") + "</div>" : '<p class="hint">' + (WE.adv === "only" ? L("Keine freien Advent-Fotos für diese Seite.", "No free Advent photos for this page.") : pg.m === 0 ? L("Keine freien Fotos in der Vorauswahl.", "No free photos on the shortlist.") : L("Keine freien Fotos aus diesem Monat oder den Nachbarmonaten in der Vorauswahl.", "No free photos from this month or the months next to it on the shortlist.")) + "</p>") + "</div></div>";
  return h;
}
const wRender = () => { if (isWall() && F.fin && !cur) render(); };
function wGo(m) { const w = wp(); if (!w) return; WE.m = (m + 13) % 13; WE.ov = false; WE.alt = 0; WE.moved = false; WE.armed = false; WE.k = Math.max(0, firstEmpty(w.pages[WE.m], 0)); render(); window.scrollTo(0, 0); }
function wSetK(k, click) { if (k === WE.k) { if (click) WE.armed = true; return; } WE.k = k; WE.alt = -1; WE.moved = false; WE.armed = !!click; render(); wShowCur(); }
/* rechts das markierte Foto (Vorschlag oder gelegtes Foto des Rahmens) ins Bild holen */
function wShowCur() { const el = document.querySelector("#main .wc.cur"); if (el) el.scrollIntoView({block: "nearest"}); }
/* Markierung im Raster: im leeren Rahmen wandert der Vorschlag mit */
function wMove(d) {
  const w = wp(); if (!w || !vis.length) return; WE.alt = Math.max(0, Math.min(vis.length - 1, WE.alt + d)); WE.moved = true;
  const pg = w.pages[WE.m]; if (!pg.slots[WE.k]) ghostsOf(w, pg)[WE.k] = vis[WE.alt].f;
  render(); const el = document.querySelector("#main .wc.cur"); if (el) el.scrollIntoView({block: "nearest"});
}
function wEnter() { const w = wp(); if (!w) return; const pg = w.pages[WE.m], g = ghostsOf(w, pg); if (!pg.slots[WE.k] && g[WE.k] && vis[WE.alt] && vis[WE.alt].f === g[WE.k]) { acceptGhost(WE.m, WE.k); return; } if (!vis[WE.alt]) return; if (pg.slots[WE.k] && vis[WE.alt].f === pg.slots[WE.k].f) { if (WE.moved) toast(L("Dieses Foto liegt schon in Rahmen " + (WE.k + 1) + ".", "This photo is already in frame " + (WE.k + 1) + ".")); return; } if (pg.slots[WE.k] && !WE.moved) { toast(L("Rahmen " + (WE.k + 1) + " ist belegt. Wähle mit den Pfeiltasten ein anderes Foto, dann ersetzt Enter es.", "Frame " + (WE.k + 1) + " is taken. Pick another photo with the arrow keys, then Enter replaces it.")); return; } wallPut(vis[WE.alt], WE.m, WE.k); }
const wCols = () => { const g = document.querySelector("#main .wgrid"); return g ? getComputedStyle(g).gridTemplateColumns.split(" ").length : 1; };

/* Klicks in der Seiten-Ansicht; true, wenn behandelt */
function wallClick(e) {
  const q = a => e.target.closest("[" + a + "]"), w = wp(); if (!w) return false;
  if (q("data-wpg")) { wGo(+q("data-wpg").dataset.wpg); return true; }
  if (q("data-wov")) { WE.ov = true; render(); return true; }
  if (q("data-wshow")) { showOpen(WE.ov ? 0 : WE.m); return true; }
  if (q("data-wlays")) { autoLayouts(); return true; }
  if (q("data-wnav")) { wGo(WE.m + +q("data-wnav").dataset.wnav); return true; }
  if (q("data-wrules")) { WE.rules = q("data-wrules").dataset.wrules === "1" && !WE.rules; render(); const f = document.querySelector(WE.rules ? "#main .wrules input" : '#main [data-wrules="1"]'); if (f) f.focus(); return true; }
  if (q("data-rule-reset")) { S.rules = {}; save(); wFresh(); render(); toast(L("Regeln auf Standard zurückgesetzt.", "Rules back to their defaults.")); return true; }
  if (e.target.closest(".wrules")) return true;
  if (q("data-wadv") && e.target.closest(".seg")) { WE.adv = q("data-wadv").dataset.wadv; WE.alt = -1; render(); return true; }
  if (q("data-wonly")) { WE.only = !WE.only; delete WE.ghost[WE.m]; WE.alt = -1; render(); return true; }
  if (q("data-wacc")) { acceptPage(WE.m); return true; }
  if (q("data-wre")) { refill(w, WE.m); WE.alt = -1; render(); toast(L("Leere Rahmen neu vorgefüllt.", "Empty frames filled again.")); return true; }
  if (q("data-unslot")) { const [m, k] = q("data-unslot").dataset.unslot.split(":").map(Number); WE.alt = -1; wallRemove(m, k); return true; }
  if (q("data-wz")) { const s = w.pages[WE.m].slots[WE.k], z = +q("data-wz").dataset.wz; if (!s) return true; if (z) { s.z = slotZ(s) + z * 0.1; s.x = cx(s); s.y = cy(s); clampS(s); } else { delete s.x; delete s.y; delete s.z; const p = byName.get(s.f), fp = p && facePos(p, LAYOUTS[w.pages[WE.m].lay].r[WE.k]); if (fp) Object.assign(s, fp); } wallChanged(); return true; }
  if (q("data-wc")) { const p = P[+q("data-wc").dataset.wc], s = w.pages[WE.m].slots[WE.k]; if (!(s && s.f === p.f)) wallPut(p, WE.m, WE.k); return true; }
  const fr = e.target.closest(".sheet.big .fr");
  if (fr) { const k = +fr.dataset.k, pg = w.pages[WE.m]; if (fr.classList.contains("crop")) { WE.armed = true; return true; } if (k === WE.k && !pg.slots[k] && ghostsOf(w, pg)[k]) { acceptGhost(WE.m, k); return true; } wSetK(k, true); return true; }
  return !!q("data-lay");
}
function wallKey(e) {
  if (WE.ov) { if (e.key === "Escape") { WE.ov = false; render(); return true; } return false; }
  const w = wp(); if (!w) return false; const pg = w.pages[WE.m];
  const t = e.target; if (t !== document.body && !(t.closest && t.closest(".wed"))) return false;  /* Fokus woanders (Kopf, Leiste): dort wirken die Tasten */
  if (t.closest && t.closest("button") && (e.key === "Enter" || e.key === " ")) return false;
  if (t.type === "checkbox" && e.key === " ") return false;  /* Schalter im Feld „Regeln“ behalten die Leertaste */  /* Knöpfe behalten ihre Tasten */
  const mv = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -wCols(), ArrowDown: wCols()}[e.key];
  if (mv) { e.preventDefault(); wMove(mv); return true; }
  if (e.key === "PageUp" || e.key === "[") { e.preventDefault(); wGo(WE.m - 1); return true; }
  if (e.key === "PageDown" || e.key === "]") { e.preventDefault(); wGo(WE.m + 1); return true; }
  if (/^[1-4]$/.test(e.key) && +e.key <= pg.n) { wSetK(+e.key - 1); return true; }
  if (e.key === "Enter") { e.preventDefault(); wEnter(); return true; }
  if (e.key === " ") { e.preventDefault(); const p = (pg.slots[WE.k] && !WE.moved && byName.get(pg.slots[WE.k].f)) || vis[WE.alt]; if (p) openLb(p); return true; }
  if (e.key === "Escape") { WE.ov = true; render(); return true; }
  if (e.key === "Delete" || e.key === "Backspace") { if (pg.slots[WE.k]) { WE.alt = -1; wallRemove(WE.m, WE.k); } return true; }
  if (e.key === "r" || e.key === "R") { wMove(1); return true; }
  if (e.key === "a" || e.key === "A") { acceptPage(WE.m); return true; }
  return false;
}

/* Ausschnitt im gewählten Rahmen: Foto ziehen verschiebt, Mausrad / zwei Finger zoomen. Gespeichert wird beim Loslassen. */
let wPan = null, wWheelT = 0;
function wApply(fr, s) {
  const img = fr.querySelector("img"); if (img) { img.style.objectPosition = s.x + "% " + s.y + "%"; img.style.transform = "scale(" + slotZ(s) + ")"; img.style.transformOrigin = s.x + "% " + s.y + "%"; }
  const z = Math.round(slotZ(s) * 100) + " %"; ["wzv", "wzl"].forEach(id => { const el = $(id); if (el) el.textContent = z; });
}
$("main").addEventListener("pointerdown", e => {
  const fr = e.target.closest(".sheet.big .fr.crop"); if (!fr || !isWall() || e.button > 0 || e.target.closest(".gr,.x")) return;
  const s = wp().pages[WE.m].slots[WE.k]; if (!s) return; e.preventDefault(); fr.setPointerCapture(e.pointerId);
  WE.armed = true;
  wPan = {fr, s, x: e.clientX, y: e.clientY, sx: cx(s), sy: cy(s), w: fr.clientWidth, h: fr.clientHeight, moved: false};
});
$("main").addEventListener("pointermove", e => { if (!wPan) return; const s = wPan.s, z = slotZ(s);
  if (!wPan.moved && Math.hypot(e.clientX - wPan.x, e.clientY - wPan.y) < 3) return; wPan.moved = true;
  s.x = wPan.sx - (e.clientX - wPan.x) / wPan.w * 150 / z; s.y = wPan.sy - (e.clientY - wPan.y) / wPan.h * 150 / z; clampS(s); wApply(wPan.fr, s); });
const wPanEnd = () => { if (!wPan) return; const moved = wPan.moved; wPan = null; if (moved) wallChanged(); };
$("main").addEventListener("pointerup", wPanEnd); $("main").addEventListener("pointercancel", wPanEnd);
$("main").addEventListener("wheel", e => {
  const fr = e.target.closest(".sheet.big .fr.crop"); if (!fr || !isWall() || !(WE.armed || e.ctrlKey)) return; e.preventDefault();  /* Zwei-Finger-Pinch kommt mit ctrlKey */
  const s = wp().pages[WE.m].slots[WE.k]; if (!s) return; s.x = cx(s); s.y = cy(s);
  s.z = slotZ(s) - e.deltaY * 0.002; clampS(s); wApply(fr, s); clearTimeout(wWheelT); wWheelT = setTimeout(wallChanged, 250);
}, {passive: false});

/* Ziehen: Foto aus dem Raster auf einen Rahmen legt es hinein, Rahmen auf Rahmen tauscht (auch Vorschläge) */
let wDragF = null, wDragK = -1;
function wallDragStart(e) {
  const c = e.target.closest && e.target.closest("[data-wc]"), fr = e.target.closest && e.target.closest(".sheet.big .fr");
  if (fr && fr.classList.contains("crop") && !e.target.closest(".gr")) { e.preventDefault(); return true; }
  if (fr) { wDragK = +fr.dataset.k; fr.classList.add("dragging"); e.dataTransfer.setData("text/plain", "k" + wDragK); }
  else if (c) { wDragF = P[+c.dataset.wc]; e.dataTransfer.setData("text/plain", wDragF.f); }
  else return false;
  e.dataTransfer.effectAllowed = "move";
  setTimeout(() => { document.body.classList.add("wdnd"); const ml = $("wmode"); if (ml) { ml.textContent = wDragK >= 0 ? L("Auf einen Rahmen loslassen zum Tauschen · Esc bricht ab", "Drop on a frame to swap · Esc cancels") : L("Auf einen Rahmen loslassen · Esc bricht ab", "Drop on a frame · Esc cancels"); ml.classList.add("on"); } }, 0);
  return true;
}
function wallDragOver(e) { if (!wDragF && wDragK < 0) return false; const fr = e.target.closest(".sheet.big .fr"); document.querySelectorAll("#main .fr.drop").forEach(x => x.classList.remove("drop")); if (fr) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; fr.classList.add("drop"); fr.dataset.drop = wDragK >= 0 ? L("⇄ tauschen", "⇄ swap") : fr.classList.contains("empty") || fr.classList.contains("ghost") ? L("↓ hierher", "↓ here") : L("↻ ersetzen", "↻ replace"); } return true; }
function wallDrop(e) {
  if (!wDragF && wDragK < 0) return false; const fr = e.target.closest(".sheet.big .fr"), a = wDragK, p = wDragF; wDragF = null; wDragK = -1; document.body.classList.remove("wdnd");
  if (!fr) { render(); return true; } e.preventDefault(); const k = +fr.dataset.k;
  if (a >= 0) swapK(WE.m, a, k); else if (p) { WE.k = k; wallPut(p, WE.m, k); }
  return true;
}
function wallDragEnd() { const was = wDragF || wDragK >= 0 || document.body.classList.contains("wdnd"); wDragF = null; wDragK = -1; document.body.classList.remove("wdnd"); document.querySelectorAll("#main .fr.drop, #main .fr.dragging").forEach(x => x.classList.remove("drop", "dragging")); if (was) wRender(); }

/* ---------- Durchblättern: der fertige Kalender im Vollbild, eine Seite nach der anderen, ohne Vorschläge ---------- */
const WS = {on: false, m: 0, x0: null};
function showSheet(pg) {
  return '<div class="sheet show">' + LAYOUTS[pg.lay].r.map((r, k) => { const s = pg.slots[k], p = s && byName.get(s.f);
    return '<div class="fr' + (p ? "" : " empty") + '" style="left:' + r[0] * 100 + "%;top:" + r[1] * 100 + "%;width:" + r[2] * 100 + "%;height:" + r[3] * 100 + '%">' + (p ? '<img src="' + url("prev", p) + '" alt=""' + imgStyle(s) + ">" : "") + "</div>"; }).join("") +
    (pg.m ? '<div class="calgrid" style="top:' + CAL_TOP * 100 + '%"><span class="calname">' + esc(pageName(pg.m)) + "</span></div>" : "") + "</div>";
}
function showRender() {
  const w = wp(), el = $("wshow"); if (!w || !el) return; const pg = w.pages[WS.m];
  const n = pg.slots.slice(0, pg.n).filter(s => s && byName.has(s.f)).length;
  el.innerHTML = '<div class="wsbar"><b>' + esc(pageName(pg.m)) + '</b><span class="n">' + (WS.m + 1) + " / " + w.pages.length + (n < pg.n ? " · " + L("noch ", "") + (pg.n - n) + L(" Rahmen leer", " frames empty") : "") + "</span>" +
    '<span class="hint">' + L("← → blättern · Esc zurück", "← → turn pages · Esc to go back") + '</span><button data-ws="close" aria-label="' + L("Schließen", "Close") + '">✕</button></div>' +
    '<button class="wsnav prev" data-ws="-1" aria-label="' + L("Vorige Seite", "Previous page") + '"' + (WS.m ? "" : " disabled") + ">‹</button>" + showSheet(pg) +
    '<button class="wsnav next" data-ws="1" aria-label="' + L("Nächste Seite", "Next page") + '"' + (WS.m < w.pages.length - 1 ? "" : " disabled") + ">›</button>";
  el.setAttribute("aria-label", L("Wandkalender ", "Wall calendar ") + WALL_YEAR + ", " + pageName(pg.m));
}
function showGo(m) {
  const w = wp(); if (!w) return; WS.m = Math.max(0, Math.min(w.pages.length - 1, m));
  const el = $("wshow"), a = el && document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.ws : null;
  showRender();
  /* der Fokus bleibt auf dem gleichen Knopf (oder dem Dialog, wenn der Knopf jetzt gesperrt ist) */
  if (el) { const b = a && el.querySelector('[data-ws="' + a + '"]'); (b && !b.disabled ? b : el).focus(); }
  writeHash();
}
function showOpen(m) {
  if (!wp()) return; let el = $("wshow");
  if (!el) { el = document.createElement("div"); el.id = "wshow"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.tabIndex = -1; document.body.appendChild(el);
    el.addEventListener("click", e => { const b = e.target.closest("[data-ws]"); if (!b) return; if (b.dataset.ws === "close") showClose(); else showGo(WS.m + +b.dataset.ws); });
    el.addEventListener("pointerdown", e => { WS.x0 = e.pointerType === "mouse" ? null : e.clientX; });
    el.addEventListener("pointerup", e => { if (WS.x0 === null) return; const d = e.clientX - WS.x0; WS.x0 = null; if (Math.abs(d) > 50) showGo(WS.m + (d < 0 ? 1 : -1)); }); }
  WS.on = true; WS.back = document.activeElement; el.hidden = false; setInert(el); showGo(m); el.focus();
  try { if (document.fullscreenEnabled && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {}
}
function showClose() {
  const el = $("wshow"); if (!el || !WS.on) return; WS.on = false; el.hidden = true; if (!STALE) setInert(null);
  try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) {}
  if (WS.m !== WE.m && !WE.ov) wGo(WS.m); else writeHash(); requestAnimationFrame(() => { const f = WS.back && WS.back.isConnected && WS.back !== document.body ? WS.back : document.querySelector("#main [data-wshow]"); if (f) f.focus(); });
}
/* Adresse (#pj=…&seite=…&blatt=…) beim Laden oder nach einer Änderung von Hand anwenden: vor render() aufrufen, das Durchblättern danach */
function hashWall(h) {
  if (!h) return;
  if ((h.pj === PROJ || h.pj === WID) && h.pj !== ACTIVE && (h.pj === PROJ || wp())) { ACTIVE = h.pj; if (V2) V2.active = h.pj; $("sProj").value = ACTIVE; }
  if (!isWall() || !wp()) return;
  if (h.seite === "alle") WE.ov = true;
  else if (h.seite !== null && /^\d+$/.test(h.seite) && +h.seite < wp().pages.length) { WE.m = +h.seite; WE.ov = false; WE.alt = 0; WE.k = Math.max(0, firstEmpty(wp().pages[WE.m], 0)); }
}
function hashShow(h) {
  const m = h && h.blatt !== null && /^\d+$/.test(h.blatt) ? +h.blatt : -1;
  if (m >= 0 && isWall() && wp()) { if (WS.on) showGo(m); else showOpen(m); } else if (WS.on) showClose();
}
/* Tasten im Durchblättern: vor allen anderen Tasten der App */
document.addEventListener("keydown", e => {
  if (!WS.on || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key, go = d => { e.preventDefault(); e.stopImmediatePropagation(); showGo(WS.m + d); };
  if (k === "ArrowRight" || k === "PageDown" || k === "]" || (k === " " && !e.shiftKey)) return go(1);
  if (k === "ArrowLeft" || k === "PageUp" || k === "[" || (k === " " && e.shiftKey)) return go(-1);
  if (k === "Home") return go(-WS.m); if (k === "End") return go(99);
  if (k === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); showClose(); return; }
  if (k === "Tab") { const f = [...$("wshow").querySelectorAll("button:not(:disabled)")]; if (f.length) { const i = f.indexOf(document.activeElement); const n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length; e.preventDefault(); f[n].focus(); } }
  e.stopImmediatePropagation();
}, true);
/* Esc beendet auch das Vollbild des Browsers: dann auch das Durchblättern schließen */
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && WS.on) showClose(); });

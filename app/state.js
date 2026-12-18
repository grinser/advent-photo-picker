"use strict";
/* Sprache, Daten, Speicher, Personen zusammenlegen, Türchen-Nummern, Filterzustand */
/* Sprache: Deutsch oder Englisch, nach Browser; der Knopf im Einstellungs-Menü merkt sich die Wahl */
const LANG = (() => { try { const l = localStorage.getItem("advent24-lang"); if (l === "de" || l === "en") return l; } catch (e) {} return /^de\b/i.test(navigator.language || "") ? "de" : "en"; })();
const L = (de, en) => LANG === "de" ? de : en, LOC = L("de-AT", /^en\b/i.test(navigator.language || "") ? navigator.language : "en-GB");
document.documentElement.lang = LANG;
if (LANG === "en") { document.querySelectorAll("[data-en]").forEach(el => { el.innerHTML = el.dataset.en; }); document.querySelectorAll("[data-en-title]").forEach(el => { el.title = el.dataset.enTitle; }); document.querySelectorAll("[data-en-aria]").forEach(el => { el.setAttribute("aria-label", el.dataset.enAria); }); document.querySelectorAll("[data-en-placeholder]").forEach(el => { el.placeholder = el.dataset.enPlaceholder; }); }
const D = window.DATA || {photos: [], places: [], persons: [], src: "", out: ""};
const P = D.photos; P.forEach((p, i) => p.i = i);
/* Beispielfotos je Person (rohe IDs aus build.py), damit Namen einen neuen Lauf überstehen: bis zu SIG_N Dateinamen, über
   alle Fotos der Person verteilt. Nur für Personen, die einen Namen, eine Rolle, eine Zusammenlegung oder Ausblenden haben. */
const SIG_N = 40;
/* hat jemand an den Personen gearbeitet (Namen, Rollen, Zusammenlegen, Ausblenden)? Dann lohnt es, Beispielfotos zu sichern */
const hasPeopleWork = () => [S.names, S.roles, S.merge].some(o => o && typeof o === "object" && Object.keys(o).length) || (Array.isArray(S.hide) && S.hide.length > 0);
function peopleSig(s) {
  const want = new Set(); [s.names, s.roles, s.merge].forEach(o => Object.keys(o || {}).forEach(k => want.add(+k))); Object.values(s.merge || {}).forEach(v => want.add(+v)); (s.hide || []).forEach(k => want.add(+k));
  const all = {}; P.forEach(p => (p.pe0 || p.pe).forEach(id => { if (want.has(id)) (all[id] = all[id] || []).push(p.f); }));
  const out = {}; Object.keys(all).forEach(id => { const a = all[id], st = Math.max(1, a.length / SIG_N); out[id] = []; for (let i = 0; i < a.length && out[id].length < SIG_N; i += st) out[id].push(a[Math.floor(i)]); });
  return out;
}
/* alte ID -> neue ID: die neue Gruppe, die die meisten Beispielfotos der alten enthält (mindestens 3 und ein Drittel) */
function remapPeople(sig) {
  const m = new Map(); if (!sig || typeof sig !== "object") return m;
  const at = new Map(); P.forEach(p => at.set(p.f, p.pe));
  Object.keys(sig).forEach(k => { const fs = Array.isArray(sig[k]) ? sig[k] : [], c = {};
    fs.forEach(f => (at.get(f) || []).forEach(id => c[id] = (c[id] || 0) + 1));
    let best = -1, n = 0; Object.keys(c).forEach(id => { if (c[id] > n) { n = c[id]; best = +id; } });
    if (best >= 0 && n >= 3 && n >= fs.length / 3) m.set(+k, best); });
  return m;
}
const BAD = ["unscharf", "dunkel", "screenshot", "duplikat", "serie", "vonmir"];
const LBL = {unscharf: L("unscharf", "blurry"), dunkel: L("zu dunkel", "too dark"), screenshot: "Screenshot", duplikat: L("Duplikat", "duplicate"), serie: L("ähnlich (Serie)", "similar (burst)"), import: L("kein Kamerabild", "not from a camera"), whatsapp: "WhatsApp", vonmir: L("von dir geschickt", "sent by you")};
/* Weitere Quellen (EXTRA in process.py): ihre Bilder heißen "@name/…"; "s:" = eigene Fotos, "s:name" = diese Quelle, "wa" = von dir geschickte Bilder */
const EXTRA = Object.keys(D.extra || {}), srcOf = p => p.f[0] === "@" ? p.f.slice(1).split("/")[0] : "";
const srcName = k => k ? k[0].toUpperCase() + k.slice(1) : L("ich", "me");
const srcLabel = v => v === "wa" ? L("von dir per WhatsApp", "sent by you via WhatsApp") : srcName(v.slice(2));
const KEY = D.key || "advent24-v1", MAX = 24;  /* Demo-Daten bringen einen eigenen Schlüssel mit, damit sie die echte Auswahl nicht überschreiben */
const KEY2 = D.key ? D.key + "-v2" : "picker-v2";  /* Speicher v2 (app/store.js); KEY wird nur noch gelesen, solange es KEY2 nicht gibt */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
let S = {cp: {}, pin: {}, sel: [], rej: [], fin: [], cover: "", names: {}, roles: {}, rules: {}, merge: {}, hide: [], seen: [], last: "", pl: {merge: {}, names: {}}};
/* V2: zuletzt gelesener oder geschriebener v2-Stand. LOCKED: unter KEY2 liegt etwas, das diese Version nicht lesen kann
   (neueres Format, beschädigt); dann zeigt die Seite die alte Auswahl und speichert nichts, damit nichts überschrieben wird. */
let V2 = null, LOCKED = false;
/* RAW: der Text unter KEY2, wie diese Seite ihn zuletzt gelesen oder geschrieben hat. Weicht der gespeicherte Text davon ab,
   hat ein anderer Tab (oder eine ältere Version in einem anderen Tab) inzwischen gespeichert: dann ist dieser Tab veraltet
   (STALE) und speichert nichts mehr, bis man neu lädt oder ausdrücklich diesen Stand behält. */
let RAW = null, STALE = false;
{ try { RAW = localStorage.getItem(KEY2); } catch (e) {}
  if (RAW !== null) { let j = null; try { j = JSON.parse(RAW); } catch (e) {} if (isV2(j)) V2 = j; else LOCKED = true; } }
try { S = Object.assign(S, V2 ? fromV2(V2) : JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
if (!isMap(S.rules)) S.rules = {};
if (!isMap(S.roles) || (S.pver === D.pver && S.rpver !== D.pver)) S.roles = {};  /* Rollen gelten nur für die Personen, für die sie vergeben wurden */
/* Personen neu berechnet (neue Fotos, neuer build.py-Lauf): Namen, Rollen, Ausblenden und Zusammenlegungen über die
   gespeicherten Beispielfotos jeder Person (people.sig) auf die neuen Gruppen übertragen; ohne sig wie bisher leeren */
/* führt die Kette der Zusammenlegungen von b zu a? Dann würde a -> b einen Kreis schließen (zwei Personen tauschen) */
const mergeLoops = (mg, a, b) => { for (let x = b, i = 0; x !== undefined && i < 99; x = mg[x], i++) if (+x === +a) return true; return false; };
if (S.pver !== D.pver) { const m = remapPeople(S.sig); const tr = id => m.get(+id);
  /* der alte Stand bleibt als people.old liegen: so lässt er sich später noch zuordnen, falls die Übernahme nicht klappt */
  if (hasPeopleWork()) S.pold = {pver: S.pver, names: S.names, roles: S.roles, rpver: S.rpver, merge: S.merge, hide: S.hide, sig: S.sig};
  const names = {}, roles = {}, merge = {}, hide = [];
  if (m.size) {
    Object.keys(isMap(S.names) ? S.names : {}).forEach(k => { const n = tr(k); if (n !== undefined && !(n in names)) names[n] = S.names[k]; });
    if (S.rpver === S.pver) Object.keys(S.roles).forEach(k => { const n = tr(k); if (n !== undefined && !(n in roles)) roles[n] = S.roles[k]; });
    Object.keys(isMap(S.merge) ? S.merge : {}).forEach(k => { const a = tr(k), b = tr(S.merge[k]); if (a !== undefined && b !== undefined && a !== b && !(a in merge) && !mergeLoops(merge, a, b)) merge[a] = b; });
    (Array.isArray(S.hide) ? S.hide : []).forEach(k => { const n = tr(k); if (n !== undefined && !hide.includes(n)) hide.push(n); });
  }
  /* wer einen Namen oder eine Rolle hatte und keiner neuen Gruppe sicher zugeordnet werden konnte */
  S.lost = new Set(Object.keys(isMap(S.names) ? S.names : {}).concat(S.rpver === S.pver && isMap(S.roles) ? Object.keys(S.roles) : []).filter(k => tr(k) === undefined)).size;
  S.names = names; S.roles = roles; S.merge = merge; S.hide = hide; S.pver = D.pver; S.carried = new Set(Object.keys(names).concat(Object.keys(roles), Object.keys(merge), hide.map(String))).size; }
{ const m0 = JSON.stringify(D.merge0 || {}); if (S.m0 !== m0) { Object.keys(D.merge0 || {}).forEach(k => { if (+k !== +D.merge0[k] && !mergeLoops(S.merge, k, D.merge0[k])) S.merge[k] = D.merge0[k]; delete S.roles[k]; }); S.m0 = m0; } }  /* vorgegebene Zusammenlegungen einmal übernehmen */
const byName = new Map(P.map(p => [p.f, p]));
/* Auswahlen zu Fotos, die in dieser data.js fehlen (anderer Ordner, anderer Zeitraum), werden nicht angezeigt, aber
   unverändert mitgespeichert. Sonst löscht der nächste Klick nach einem neuen Lauf die Auswahl eines anderen Fotostands. */
const arr = v => Array.isArray(v) ? v.filter(f => typeof f === "string") : [];
/* Titelbilder: cover ist das aktuelle, kcover die Titelbilder anderer Fotostände (Liste, auch ältere Einzelwerte). */
const covers = j => [...new Set(arr([j.cover].concat(Array.isArray(j.kcover) ? j.kcover : [j.kcover])).filter(Boolean))];
function keepOf(j) {
  const out = f => !byName.has(f), ks = arr(j.sel).filter(out), kset = new Set(ks);
  return {sel: ks, rej: arr(j.rej).filter(out), fin: arr(j.fin).filter(f => out(f) && kset.has(f)), covers: covers(j).filter(out), cp: cleanCp(j.cp, out), pin: cleanPin(j.pin, out)};
}
const isObj = o => o && typeof o === "object" && !Array.isArray(o);
/* Werte aus einer Sicherungsdatei nur übernehmen, wenn sie passen: sie landen im Export-Befehl */
function cleanCp(o, has = f => byName.has(f)) { const r = Object.create(null); if (isObj(o)) Object.keys(o).forEach(f => { if (!has(f) || !isObj(o[f])) return; ["d", "q", "h"].forEach(k => { const v = o[f][k]; if (Array.isArray(v) && v.length === 2 && v.every(x => typeof x === "number" && x >= 0 && x <= 1)) (r[f] = r[f] || {})[k] = v; }); }); return r; }
function cleanPin(o, has = f => byName.has(f)) { const r = Object.create(null); if (isObj(o)) Object.keys(o).forEach(f => { const n = o[f]; if (has(f) && Number.isInteger(n) && n >= 1 && n <= MAX) r[f] = n; }); return r; }
let keep = keepOf(S);
let sel = new Set(arr(S.sel).filter(f => byName.has(f))), rej = new Set(arr(S.rej).filter(f => byName.has(f)));
const state = () => ({sel: [...sel, ...keep.sel], rej: [...rej, ...keep.rej], fin: [...fin, ...keep.fin], cover: cover || keep.covers[0] || "", kcover: cover ? keep.covers : keep.covers.slice(1), names: S.names, sig: peopleSig(S), pold: S.pold, roles: S.roles, rpver: D.pver, rules: S.rules, merge: S.merge, hide: S.hide, pl: S.pl, pver: S.pver, m0: S.m0, plain: !!S.plain, crop: cropMode, cp: Object.assign({}, S.cp, keep.cp), pin: Object.assign({}, S.pin, keep.pin), seen: [...seen], last: lastSeen, kgen: S.kgen});
let seen = new Set(S.seen || []), lastSeen = S.last || "";
/* Zwei Stufen: Vorauswahl (sel, beliebig viele) -> Finale (fin, Türchen) + ein Titelbild (cover). Das Finale darf mehr als 24
   Bilder haben (weiches Limit); nummeriert nach Datum wird erst bei höchstens 24, und der Export braucht genau 24. */
let fin = new Set(arr(S.fin).filter(f => sel.has(f))), cover = covers(S).find(f => byName.has(f)) || "";
const isQuer = p => p.w > p.h;
let toastTimer = 0;
/* kind "bad": Fehler, rot. Sonst ein neutraler Hinweis. */
function toast(t, ms, kind) { const el = $("toast"); el.textContent = t; el.className = kind || ""; el.hidden = false; $("live").textContent = ""; setTimeout(() => { $("live").textContent = t; }, 50);  /* #live bleibt im Baum: Screenreader lesen den Text sicher vor */ clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, ms || 2800); }
const lockedMsg = () => L("Die gespeicherte Auswahl stammt aus einer neueren Version oder ist beschädigt. Diese Seite speichert deshalb nichts. Öffne die neueste Version oder lade eine Sicherungsdatei.", "The saved selection comes from a newer version or is damaged, so this page saves nothing. Open the newest version or load a backup file.");
let saveWarned = false;
const storedRaw = () => { try { return localStorage.getItem(KEY2); } catch (e) { return RAW; } };
function save() {
  if (LOCKED) { if (!saveWarned) { saveWarned = true; toast(lockedMsg(), 8000, "bad"); } return; }
  if (STALE || storedRaw() !== RAW) { markStale(); return; }  /* ein anderer Tab hat gespeichert: nichts schreiben, kein Rückgängig-Schritt */
  try { const v = toV2(state(), V2), t = JSON.stringify(v); localStorage.setItem(KEY2, t); V2 = v; RAW = t; track(); }
  catch (e) { if (!saveWarned) { saveWarned = true; toast(L("Speichern im Browser ist fehlgeschlagen (Speicher voll?). Sichere die Auswahl als Datei.", "Saving in the browser failed (storage full?). Save the selection as a file."), 8000, "bad"); } }
}

/* ---------- Rückgängig / Wiederholen ----------
   Jede Änderung geht durch save(). Danach liegt der gespeicherte Stand als Momentaufnahme bereit; ändert er sich, wandert
   der vorige auf den Rückgängig-Stapel. Rückgängig spielt ihn zurück, so sind alle Projekte und Aktionen dabei, ohne dass
   jede Aktion einen Gegenbefehl braucht. Was nur die Ansicht betrifft (gesehen, zuletzt angesehen, Design, Zuschnitt-Art,
   gewähltes Projekt), zählt nicht. Der Stapel gilt nur bis zum Neuladen; gespeichert ist ohnehin alles. */
const UNDO_MAX = 100;
let undoSt = [], redoSt = [], snapNow = null, seenMark = null;
/* Ein Stapeleintrag ist {s: Momentaufnahme, v: gesehen/zuletzt}; v gibt es nur, wenn der Schritt auch "gesehen" ersetzt hat
   (Sicherungsdatei laden), sonst bleibt beim Zurückspielen der aktuelle Stand von "gesehen". */
const markSeen = () => { seenMark = {seen: [...seen], last: lastSeen}; };
function snapOf(v) {
  const c = Object.assign({}, v); delete c.ui; delete c.active;
  if (c.pool) { c.pool = Object.assign({}, c.pool); delete c.pool.seen; delete c.pool.last; }
  return JSON.stringify(c);
}
let undoQuiet = false;  /* true während eines Speicherns, das kein Rückgängig-Schritt sein soll (z. B. automatische Layouts beim Öffnen) */
function track() {
  const s = snapOf(V2); if (s === snapNow) return;
  if (undoQuiet) { snapNow = s; return; }
  if (snapNow !== null) { undoSt.push({s: snapNow, v: seenMark}); if (undoSt.length > UNDO_MAX) undoSt.shift(); redoSt = []; }
  seenMark = null; snapNow = s; undoUi();
}
/* Was zwischen zwei Momentaufnahmen anders ist, in Worten für den Hinweis */
function snapDiff(a, b) {
  const x = JSON.parse(a), y = JSON.parse(b), same = (f, g) => JSON.stringify(f) === JSON.stringify(g), o = v => v || {};
  const xa = o(o(x.projects)[PROJ]), ya = o(o(y.projects)[PROJ]), t = [];
  if (!same(o(x.pool).sel, o(y.pool).sel)) t.push(L("Vorauswahl", "shortlist"));
  if (!same(o(x.pool).rej, o(y.pool).rej)) t.push(L("Ablehnen", "reject"));
  if (!same(xa.fin, ya.fin)) t.push(L("Türchen", "doors"));
  if (!same(xa.cover, ya.cover)) t.push(L("Titelbild", "cover"));
  if (!same(xa.pin, ya.pin)) t.push(L("Türchennummer", "door number"));
  if (!same(xa.cp, ya.cp)) t.push(L("Ausschnitt", "crop"));
  if (!same(x.people, y.people)) t.push(L("Personen", "people"));
  if (!same(x.places, y.places)) t.push(L("Orte", "places"));
  const xo = Object.assign({}, o(x.projects)), yo = Object.assign({}, o(y.projects)); delete xo[PROJ]; delete yo[PROJ];
  if (!same(xo, yo)) t.push(L("Wandkalender", "wall calendar"));
  return t.join(", ");
}
const restoreHooks = [];  /* weitere Teile (etwa der Wandkalender) leeren hier ihre Zwischenstände */
function restoreSnap(s, v) {
  const j = JSON.parse(s);
  if (v) { seen = new Set(v.seen); lastSeen = v.last; }
  j.pool = Object.assign({}, j.pool, {seen: [...seen], last: lastSeen});
  if (V2 && V2.ui) j.ui = V2.ui; if (V2 && typeof V2.active === "string") j.active = V2.active;
  V2 = j; const f = fromV2(j);
  keep = keepOf(f); sel = new Set(arr(f.sel).filter(x => byName.has(x))); rej = new Set(arr(f.rej).filter(x => byName.has(x)));
  fin = new Set(arr(f.fin).filter(x => sel.has(x))); cover = covers(f).find(x => byName.has(x)) || "";
  S.names = f.names || {}; S.merge = f.merge || {}; S.hide = f.hide || []; if (f.pl) S.pl = f.pl; S.cp = cleanCp(f.cp); S.pin = cleanPin(f.pin);
  restoreHooks.forEach(h => h());
  try { const t = JSON.stringify(V2); localStorage.setItem(KEY2, t); RAW = t; } catch (e) { toast(L("Speichern im Browser ist fehlgeschlagen (Speicher voll?). Sichere die Auswahl als Datei.", "Saving in the browser failed (storage full?). Save the selection as a file."), 8000, "bad"); }
  snapNow = snapOf(V2);
  applyMerge(); applyPlaces(); render();
  if (cur) { lbInfo(); lbStrip(); }
  if (!$("ex").hidden) openEx();
  if (!$("pv").hidden) renderPv(); if (!$("plv").hidden) renderPlv();
  undoUi();
}
function undo() {
  if (!LOCKED && (STALE || storedRaw() !== RAW)) { markStale(); return; }  /* ein anderer Tab hat gespeichert */
  if (LOCKED || !undoSt.length) { toast(L("Nichts zum Rückgängigmachen.", "Nothing to undo.")); return; }
  const to = undoSt.pop(), what = snapDiff(to.s, snapNow); redoSt.push({s: snapNow, v: to.v && {seen: [...seen], last: lastSeen}}); restoreSnap(to.s, to.v);
  toast(L("Rückgängig: ", "Undone: ") + (what || L("Änderung", "change")));
}
function redo() {
  if (!LOCKED && (STALE || storedRaw() !== RAW)) { markStale(); return; }
  if (LOCKED || !redoSt.length) { toast(L("Nichts zum Wiederholen.", "Nothing to redo.")); return; }
  const to = redoSt.pop(), what = snapDiff(snapNow, to.s); undoSt.push({s: snapNow, v: to.v && {seen: [...seen], last: lastSeen}}); restoreSnap(to.s, to.v);
  toast(L("Wiederholt: ", "Redone: ") + (what || L("Änderung", "change")));
}
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
function undoUi() {
  const u = $("bUndo"), r = $("bRedo"); if (!u) return;
  u.setAttribute("aria-disabled", !undoSt.length); r.setAttribute("aria-disabled", !redoSt.length);  /* nicht disabled: sonst fällt der Fokus aus dem Knopf */
  u.title = L("Rückgängig", "Undo") + " (" + (MAC ? "⌘Z" : L("Strg+Z", "Ctrl+Z")) + ")";
  r.title = L("Wiederholen", "Redo") + " (" + (MAC ? "⇧⌘Z" : L("Strg+Y", "Ctrl+Y")) + ")";
}

/* Mehrere Tabs: es bearbeitet immer nur ein Tab. Sobald ein anderer Tab speichert, deckt dieser Tab sich ab und bietet an,
   den neuesten Stand zu laden (empfohlen) oder ausdrücklich diesen Stand zu behalten (überschreibt den anderen). */
function markStale() {
  if (STALE && $("stale")) return; STALE = true;
  const el = document.createElement("div"); el.id = "stale"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "staleh");
  el.innerHTML = '<div class="box"><h2 id="staleh">' + L("In einem anderen Tab wurde weitergearbeitet", "Work continued in another tab") + "</h2><p>" +
    L("Dieser Tab zeigt einen älteren Stand und speichert deshalb nichts mehr. So wird nichts überschrieben.", "This tab shows an older state, so it no longer saves. That way nothing is overwritten.") + '</p><div class="row">' +
    '<button class="pri" data-stale="load">' + L("Hier weiterarbeiten", "Continue here") + "</button>" +
    '<button data-stale="keep" title="' + L("Überschreibt, was im anderen Tab gespeichert wurde", "Overwrites what the other tab saved") + '">' + L("Diesen Stand behalten", "Keep this state") + "</button></div>" +
    '<p class="hint">' + L("„Hier weiterarbeiten“ lädt den neuesten Stand. „Diesen Stand behalten“ ersetzt die Änderungen aus dem anderen Tab.", "“Continue here” loads the latest state. “Keep this state” replaces the changes from the other tab.") + "</p></div>";
  el.addEventListener("click", e => { const b = e.target.closest("[data-stale]"); if (!b) return;
    if (b.dataset.stale === "load") { location.reload(); return; }
    RAW = storedRaw(); STALE = false; el.remove(); setInert(null); save(); });
  document.body.appendChild(el); setInert(el); el.querySelector("button").focus();
}
window.addEventListener("storage", e => { if ((e.key === KEY2 || e.key === null) && e.newValue !== RAW && !LOCKED) markStale(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && !LOCKED && !STALE && storedRaw() !== RAW) markStale(); });
/* solange der Tab veraltet ist, kommt keine Taste bei der App an; in der Abdeckung wirken Tab, Enter und Leertaste wie üblich
   auf ihre Knöpfe, der Rest der Seite ist inert (kein Fokus, kein Klick) */
document.addEventListener("keydown", e => { if (!STALE || !$("stale")) return; e.stopImmediatePropagation();
  if (e.key === "Tab") { const f = [...$("stale").querySelectorAll("button")], i = f.indexOf(document.activeElement); e.preventDefault(); f[e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length].focus(); return; }
  if (!$("stale").contains(e.target)) e.preventDefault(); }, true);
/* alles außer el (und dem Hinweis-Toast) inert machen, oder mit null alles wieder freigeben */
function setInert(el) { [...document.body.children].forEach(c => { if (c.id === "toast" || c.tagName === "SCRIPT") return; if (el) { if (c !== el && !c.inert) { c.inert = true; c.dataset.inert = "1"; } } else if (c.dataset.inert) { c.inert = false; delete c.dataset.inert; } }); }

/* ---------- Personen: Zusammenlegen ---------- */
P.forEach(p => { p.pe0 = p.pe.slice(); if (!p.lk) p.lk = [0, 0]; });
const root = id => { let n = 0; while (S.merge[id] !== undefined && n++ < 99) id = S.merge[id]; return id; };
let EP = [], pick = new Set();
function applyMerge() {
  P.forEach(p => p.pe = [...new Set(p.pe0.map(root))]);
  const m = new Map(), cnt = {};
  D.persons.forEach(q => { const r = root(q.id); if (!m.has(r)) m.set(r, {id: r, members: [], c: 0}); m.get(r).members.push(q); });
  P.forEach(p => p.pe.forEach(x => cnt[x] = (cnt[x] || 0) + 1));
  EP = [...m.values()]; EP.forEach(e => { e.c = cnt[e.id] || 0; e.members.sort((a, b) => a.id === e.id ? -1 : b.id === e.id ? 1 : b.c - a.c); });
  EP.sort((a, b) => b.c - a.c);
  /* eine Rolle gilt für die ganze Gruppe: liegt sie bei einem zusammengelegten Mitglied (etwa nach einem neuen build.py-Lauf), wandert sie zur Gruppe */
  EP.forEach(e => e.members.forEach(q => { if (q.id !== e.id && S.roles[q.id]) { if (!S.roles[e.id]) S.roles[e.id] = S.roles[q.id]; delete S.roles[q.id]; } }));
  if (F.person !== "" && !m.has(+F.person)) F.person = "";
}
const hasFace = p => (p.na !== undefined ? p.na : p.nf) > 0;  /* na zählt auch unsichere Treffer */
const nDoors = c => c + L(" Türchen", c === 1 ? " door" : " doors");
const allLook = p => p.lk[1] > 0 && p.lk[0] === p.lk[1];

const dt = p => new Date(p.t * 1000);
const ym = p => dt(p).toISOString().slice(0, 7);
const fmt = p => dt(p).toLocaleString(LOC, {timeZone: "UTC", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"});
const moName = k => new Date(k + "-01T00:00:00Z").toLocaleString(LOC, {timeZone: "UTC", month: "short", year: "numeric"});
const isOut = p => p.fl.some(f => BAD.includes(f));
const url = (dir, p) => dir + "/" + p.f.split("/").map(encodeURIComponent).join("/") + ".jpg";
const pname = id => S.names[id] || L("Person ", "Person ") + (id + 1);
const gsz = {}; P.forEach(p => gsz[p.g] = (gsz[p.g] || 0) + 1);
const months = [...new Set(P.map(ym))].sort();

let door = new Map();
/* Türchennummern: festgepinnte Bilder (S.pin, Datei -> Nummer) behalten ihre Nummer, die übrigen füllen die freien Nummern
   nach Datum. Tauschen in der Türchen-Ansicht pinnt beide Bilder auf die Nummer des anderen. */
function calcDoors() {
  door = new Map(); if (fin.size > MAX) return;
  const used = new Set();
  Object.keys(S.pin).forEach(f => { const n = Math.round(+S.pin[f]); S.pin[f] = n; if (!fin.has(f) || !(n >= 1 && n <= MAX) || used.has(n)) delete S.pin[f]; else { door.set(f, n); used.add(n); } });
  let n = 1; [...fin].filter(f => !door.has(f)).map(f => byName.get(f)).sort((a, b) => a.t - b.t).forEach(p => { while (used.has(n)) n++; door.set(p.f, n); used.add(n); });
}
function pinDoor(p, n) {
  if (!n) delete S.pin[p.f];
  else { Object.keys(S.pin).forEach(f => { if (S.pin[f] === n && f !== p.f) delete S.pin[f]; }); S.pin[p.f] = n; }
  changed(p); render();
}
function swapDoors(a, b) { const na = door.get(a.f), nb = door.get(b.f); if (!na || !nb || a === b) return; S.pin[a.f] = nb; S.pin[b.f] = na; changed(a); render(); toast(L("Türchen " + na + " und " + nb + " getauscht.", "Doors " + na + " and " + nb + " swapped.")); }
const F = {month: "", place: "", person: "", out: false, only: false, rej: false, look: false, unseen: false, nope: false, fin: false, noadv: false, onlyadv: false, ori: "", src: "", sort: "t"};
let vis = [], cur = null, tab = "n";

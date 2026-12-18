"use strict";
/* Wandkalender: zweites Projekt neben dem Adventkalender. Sterne, Abgelehnte und Gesehenes teilen beide (Pool in
   Speicher v2), die Seiten gehören nur dem Wandkalender. Der Adventkalender bleibt dabei unverändert: Türchen und
   Titelbild ändern sich hier nie, und ein Foto mit Türchen lässt sich hier weder abwählen noch ablehnen. */
/* Das Projekt bekommt sein Jahr einmal beim Anlegen (jüngstes Foto + 1) und behält es: neue Fotos aus einem späteren
   Jahr legen kein zweites, leeres Projekt an. Gibt es mehrere, gilt das jüngste. */
const WALL_MAX = 4;
const WID = (() => { const ws = V2 ? Object.keys(V2.projects).filter(k => objOr(V2.projects[k]).type === "wall" && /^wall-\d{4}$/.test(k)).sort() : [];
  return ws.length ? ws[ws.length - 1] : "wall-" + ((months.length ? +months[months.length - 1].slice(0, 4) : new Date().getFullYear()) + 1); })();
const WALL_YEAR = +WID.slice(5);
let ACTIVE = V2 && V2.active === WID ? WID : PROJ;
const isWall = () => ACTIVE === WID;
const pageName = m => m === 0 ? L("Titelseite", "Cover page") : new Date(Date.UTC(WALL_YEAR, m - 1, 1)).toLocaleString(LOC, {timeZone: "UTC", month: "long"}) + " " + WALL_YEAR;
const pageShort = m => m === 0 ? L("Titel", "Cover") : new Date(Date.UTC(WALL_YEAR, m - 1, 1)).toLocaleString(LOC, {timeZone: "UTC", month: "short"});
const photoMonth = p => dt(p).getUTCMonth() + 1;
/* Gibt es denselben Monat in mehreren Jahren (etwa Dezember 2025 und 2026), bekommen die älteren Fotos das Jahr als
   Zeichen; das neueste Jahr eines Monats bleibt unmarkiert */
const photoYear = p => dt(p).getUTCFullYear();
const NEWEST = {}; P.forEach(p => { const m = photoMonth(p), y = photoYear(p); if (!(NEWEST[m] >= y)) NEWEST[m] = y; });
const otherYear = p => photoYear(p) < NEWEST[photoMonth(p)] ? photoYear(p) : 0;
/* Seitenformat und Layouts. Die Seite ist A4 hoch (210 × 297 mm), unten bleibt Platz für das Kalendarium.
   Rahmen als Anteile der Seite [links, oben, Breite, Höhe]; Ränder 8 mm seitlich, 13 mm oben, 6 mm Abstand, Fotos enden
   bei 0,872. Die Raster sind eigene, an typischen Wandkalendern gemessen; andere Formate skalieren über PAGE_MM.
   WALL_DPI: ab dieser effektiven Auflösung gilt ein Platz als gut bzw. ok (Werte der Druckerei für Wandkalender). */
const PAGE_MM = [210, 297], CAL_TOP = 0.872, WALL_DPI = [210, 120];
const LAYOUTS = {
  c1: {k: "c", r: [[.038, .044, .924, .80]]},
  c2: {k: "c", r: [[.038, .25, .924, .43]]},
  m1: {r: [[.038, .044, .924, .828]]},
  m2: {r: [[.038, .044, .924, .4039], [.038, .4681, .924, .4039]]},
  m3: {r: [[.038, .044, .924, .4039], [.038, .4681, .4477, .4039], [.5143, .4681, .4477, .4039]]},
  m3b: {r: [[.038, .044, .4477, .828], [.5143, .044, .4477, .4039], [.5143, .4681, .4477, .4039]]},
  m4: {r: [[.038, .044, .4477, .4039], [.5143, .044, .4477, .4039], [.038, .4681, .4477, .4039], [.5143, .4681, .4477, .4039]]},
  m4b: {r: [[.038, .044, .924, .5478], [.038, .612, .289, .26], [.3556, .612, .289, .26], [.6732, .612, .289, .26]]},
  m4c: {r: [[.038, .044, .5131, .4627], [.5797, .044, .3823, .4627], [.038, .5269, .5131, .3451], [.5797, .5269, .3823, .3451]]},
  m4d: {r: [[.038, .044, .6054, .4039], [.6720, .044, .2900, .4039], [.038, .4681, .2900, .4039], [.3566, .4681, .6054, .4039]]},
  m4e: {r: [[.038, .044, .4477, .4911], [.038, .5553, .4477, .3167], [.5143, .044, .4477, .3167], [.5143, .3809, .4477, .4911]]},
};
const layN = id => LAYOUTS[id].r.length;
const layFor = (m, n) => m === 0 && n === 1 ? "c1" : ({1: "m1", 2: "m2", 3: "m3", 4: "m4"})[n] || "m4";
/* Titelseite: alle Layouts; Monate: ohne die Titel-Layouts */
const layOk = (m, id) => typeof id === "string" && Object.prototype.hasOwnProperty.call(LAYOUTS, id) && (m === 0 || LAYOUTS[id].k !== "c");
const layName = id => ({c1: L("Ein Foto, groß", "One photo, large"), c2: L("Ein Foto, quer in der Mitte", "One photo, landscape in the middle"), m1: L("1 Foto", "1 photo"), m2: L("2 quer", "2 landscape"), m3: L("3: 1 quer, 2 hoch", "3: 1 landscape, 2 portrait"), m3b: L("3: 1 groß, 2 klein (alle hoch)", "3: 1 large, 2 small (all portrait)"), m4: L("4 hoch", "4 portrait"), m4b: L("4: 1 groß, 3 klein", "4: 1 large, 3 small"), m4c: L("4: Raster breit/schmal", "4: wide/narrow grid"), m4d: L("4: versetzt breit/schmal", "4: staggered wide/narrow"), m4e: L("4: versetzt hoch/quadratisch", "4: staggered portrait/square")})[id] || id;
/* Form eines Rahmens: Seitenverhältnis Breite/Höhe in mm */
const rectAR = r => (r[2] * PAGE_MM[0]) / (r[3] * PAGE_MM[1]);
/* effektive Auflösung: das Foto füllt den Rahmen (Ausschnitt), also zählt die knappere Richtung */
function slotDpi(p, r) { if (!p.w || !p.h) return 0; return Math.round(Math.min(p.w / (r[2] * PAGE_MM[0] / 25.4), p.h / (r[3] * PAGE_MM[1] / 25.4))); }
const dpiLevel = d => d >= WALL_DPI[0] ? 2 : d >= WALL_DPI[1] ? 1 : 0;
/* Seiten: 0 = Titel, 1-12 = Monate. lay = Layout-ID, n = Zahl seiner Rahmen; slots hat immer WALL_MAX Plätze, damit ein
   Foto nicht verloren geht, wenn das Layout kleiner wird (es steht dann unter der Seite als "passt nicht"). */
function wallNorm(w) {
  const pages = [];
  for (let m = 0; m <= 12; m++) {
    const old = (Array.isArray(w.pages) ? w.pages : []).find(x => x && x.m === m) || {};
    const n0 = Number.isInteger(old.n) && old.n >= 1 && old.n <= WALL_MAX ? old.n : (m === 0 ? 1 : 4);
    const lay = layOk(m, old.lay) ? old.lay : layFor(m, n0), n = layN(lay);
    const slots = []; for (let k = 0; k < WALL_MAX; k++) { const s = Array.isArray(old.slots) ? old.slots[k] : null; slots.push(s && typeof s.f === "string" ? s : null); }
    pages.push(Object.assign({}, old, {m, lay, n, slots}));
  }
  /* Layouts, die vor der Regel „layouts“ von Hand gewählt wurden, haben noch kein lh: einmal alle leeren Seiten mit einem
     anderen als dem Standard-Layout als von Hand gewählt markieren, damit die Regel sie nicht überschreibt */
  if (!w.lv) pages.forEach(pg => { if (!pg.slots.some(Boolean) && pg.lay !== layFor(pg.m, pg.m === 0 ? 1 : 4)) pg.lh = true; });
  return Object.assign({}, w, {type: "wall", year: WALL_YEAR, pages, lv: 1});
}
/* Projekt aus V2 holen (anlegen, wenn es fehlt). Gibt null zurück, wenn nicht gespeichert werden darf. */
function wp() {
  if (LOCKED) return null;
  if (!V2) save();
  if (!V2) return null;
  const pr = V2.projects;
  if (!wallOk) { pr[WID] = wallNorm(objOr(pr[WID])); wallOk = true; }  /* einmal je Sitzung (und nach dem Laden einer Datei) reparieren */
  return pr[WID];
}
let wallOk = false;
/* Wo liegt das Foto im Wandkalender? Legt nichts an, darum auch im Adventkalender nutzbar. */
function wallWhere(f) { const w = wallOk || isWall() ? wp() : V2 && isMap(V2.projects[WID]) && Array.isArray(V2.projects[WID].pages) ? V2.projects[WID] : null; if (!w) return null; for (const pg of w.pages) { if (!pg || !Array.isArray(pg.slots)) continue; const k = pg.slots.findIndex(s => s && s.f === f); if (k >= 0) return {m: pg.m, k}; } return null; }
function setProject(id) {
  if (id !== PROJ && id !== WID) return;
  if (id === WID && !wp()) { $("sProj").value = ACTIVE; toast(lockedMsg(), 8000); return; }
  ACTIVE = id; if (V2) V2.active = id; save(); $("ex").hidden = true;
  F.fin = false; render(); if (cur) lbInfo(); window.scrollTo(0, 0);
}
function wallChanged(p) { save(); if (F.fin && !cur) render(); else { if (p) refreshTiles(p); head(); } if (cur) lbInfo(); }
/* Foto auf eine Seite legen: erster freier Platz im Layout. Liegt es schon auf einer anderen Seite, wandert es mit. */
function wallPlace(p, m) {
  const w = wp(); if (!w) return;
  const pg = w.pages[m], at = wallWhere(p.f);
  if (at && at.m === m) { toast(L("Liegt schon auf dieser Seite.", "Already on this page.")); return; }
  const k = pg.slots.slice(0, pg.n).findIndex(s => !s);
  if (k < 0) { toast(L(pageName(m) + " ist voll. Nimm zuerst ein Foto herunter oder wähle ein größeres Layout.", pageName(m) + " is full. Remove a photo first or choose a larger layout.")); return; }
  if (at) w.pages[at.m].slots[at.k] = null;
  pg.slots[k] = {f: p.f}; sel.add(p.f); rej.delete(p.f);
  if (at) toast(L("Von " + pageName(at.m) + " nach " + pageName(m) + " verschoben.", "Moved from " + pageName(at.m) + " to " + pageName(m) + "."));
  else if (fin.has(p.f) || cover === p.f) toast(L("Hinweis: Dieses Foto ist auch im Adventkalender.", "Note: this photo is also in the Advent calendar."));
  wallChanged(p);
}
function wallRemove(m, k) { const w = wp(); if (!w || !w.pages[m].slots[k]) return; const p = byName.get(w.pages[m].slots[k].f); w.pages[m].slots[k] = null; wallChanged(p); }
/* Aus dem Seiten-Editor geöffnet: F legt das Foto in den gewählten Rahmen, sonst auf die Seite seines Monats */
const edTarget = () => isWall() && F.fin && !WE.ov && WE.m !== null ? {m: WE.m, k: WE.k} : null;
function wallToggle(p, m) { const at = wallWhere(p.f), t = m === undefined ? edTarget() : null;
  if (at && (m === undefined || at.m === m) && !(t && (at.m !== t.m || at.k !== t.k))) { wallRemove(at.m, at.k); return; }
  if (t) wallPut(p, t.m, t.k); else wallPlace(p, m !== undefined ? m : photoMonth(p)); }
function wallLayout(m, id) {
  const w = wp(); if (!w || !layOk(m, id)) return; const pg = w.pages[m], n = layN(id); pg.lay = id; pg.n = n; pg.lh = true; delete WE.ghost[m]; delete pg.sug;  /* lh: von Hand gewählt, die Regel „layouts“ lässt es stehen */
  /* zuerst nachrücken: Fotos hinter dem Layout füllen freie Plätze davor */
  for (let k = n; k < WALL_MAX; k++) if (pg.slots[k]) { const free = pg.slots.slice(0, n).findIndex(s => !s); if (free >= 0) { pg.slots[free] = pg.slots[k]; pg.slots[k] = null; } } const over = w.pages[m].slots.slice(n).filter(Boolean).length; wallChanged(); if (over) toast(L(over + " Foto(s) passen nicht ins Layout und stehen unter der Seite.", over + " photo(s) don't fit the layout and are listed below the page.")); }
/* Schutz zwischen den Projekten: Ein Foto, das das andere Projekt verwendet, bleibt in der Vorauswahl und wird nicht
   abgelehnt. Im eigenen Projekt gilt das bisherige Verhalten (Türchen bzw. Platz wird frei). */
function adventGuard(p) {
  if (!isWall()) { const at = wallWhere(p.f); if (!at) return false; toast(L("Dieses Foto liegt im Wandkalender auf " + pageName(at.m) + " und bleibt deshalb in der Vorauswahl. Nimm es dort zuerst von der Seite.", "This photo is on " + pageName(at.m) + " in the wall calendar, so it stays on the shortlist. Take it off that page first."), 6000); return true; }
  const at = wallWhere(p.f);
  if (at && !(fin.has(p.f) || cover === p.f)) { toast(L("Dieses Foto liegt auf " + pageName(at.m) + ". Nimm es zuerst von der Seite (F oder ✕).", "This photo is on " + pageName(at.m) + ". Take it off the page first (F or ✕)."), 5000); return true; }
  if (!(fin.has(p.f) || cover === p.f)) return false;
  toast(L("Dieses Foto ist im Adventkalender (" + (cover === p.f ? "Titelbild" : "Türchen " + (door.get(p.f) || "")) + ") und bleibt deshalb in der Vorauswahl. Ändern kannst du das im Adventkalender.", "This photo is in the Advent calendar (" + (cover === p.f ? "cover" : "door " + (door.get(p.f) || "")) + "), so it stays on the shortlist. Change that in the Advent calendar."), 6000);
  return true;
}
const advLabel = p => cover === p.f ? L("Advent Titel", "Advent cover") : fin.has(p.f) ? "Advent " + (door.get(p.f) || "✓") : "";

/* Empfohlene Reihenfolge, aus der Auswertung früherer Kalender: Hauptpersonen und Gesichter zuerst, Serien (wichtiger
   Moment) etwas nach vorn, Schärfe nur als Untergrenze. Fotos ohne Gesicht rutschen nach hinten, bleiben aber sichtbar. */
const SHARP_MIN = 30;
function rankScore(p) {
  const top = EP.filter(e => !S.hide.includes(e.id)).slice(0, 3).map(e => e.id), wts = [1, .8, .6];
  let s = 0, others = 0; p.pe.forEach(id => { const r = top.indexOf(id); if (r >= 0) s += wts[r]; else others += .15; });
  s += Math.min(others, .3);  /* viele fremde Gesichter wiegen nie mehr als eine Hauptperson */
  if (hasFace(p)) s += .8;
  if (gsz[p.g] > 1) s += Math.min(gsz[p.g] - 1, 4) * .1;
  if (p.s < SHARP_MIN) s -= 100;  /* Untergrenze: Unscharfes steht immer hinter allem Scharfen, in sich aber weiter sortiert */
  return s;
}

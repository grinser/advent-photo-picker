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
  return Object.assign({}, w, {type: "wall", year: WALL_YEAR, pages});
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
let wallTarget = null;  /* Seite, deren leerer Platz zuletzt angeklickt wurde: F und + legen dorthin statt in den Monat des Fotos */
function wallToggle(p, m) { const at = wallWhere(p.f); if (at && (m === undefined || at.m === m)) wallRemove(at.m, at.k); else wallPlace(p, m !== undefined ? m : wallTarget !== null ? wallTarget : photoMonth(p)); }
function wallSwap(a, b) { const w = wp(); if (!w) return; const x = w.pages[a.m].slots[a.k]; w.pages[a.m].slots[a.k] = w.pages[b.m].slots[b.k]; w.pages[b.m].slots[b.k] = x; wallChanged(); }
function wallLayout(m, id) {
  const w = wp(); if (!w || !layOk(m, id)) return; const pg = w.pages[m], n = layN(id); pg.lay = id; pg.n = n;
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

/* Seiten-Ansicht: 13 Seiten mit Layout, darunter Vorschläge aus der Vorauswahl desselben Monats */
function slotHtml(pg, k) {
  const s = pg.slots[k], p = s && byName.get(s.f), r = k < pg.n ? LAYOUTS[pg.lay].r[k] : null;
  const pos = r ? ' style="left:' + r[0] * 100 + "%;top:" + r[1] * 100 + "%;width:" + r[2] * 100 + "%;height:" + r[3] * 100 + '%"' : "";
  if (!s) return '<div class="slot empty' + (r ? " " + (rectAR(r) > 1.1 ? "quer" : rectAR(r) < 0.9 ? "hoch" : "quad") : "") + '" data-slot="' + pg.m + ":" + k + '"' + pos + ' title="' + (r ? Math.round(r[2] * PAGE_MM[0] / 10) + " × " + Math.round(r[3] * PAGE_MM[1] / 10) + " cm" : "") + '">+</div>';
  if (!p) return '<div class="slot gone" data-slot="' + pg.m + ":" + k + '" draggable="true"' + pos + ' title="' + esc(s.f) + '">' + L("nicht in diesem Fotostand", "not in this photo set") + '<button class="x" data-unslot="' + pg.m + ":" + k + '" title="' + L("Von der Seite nehmen", "Remove from the page") + '">✕</button></div>';
  const a = advLabel(p), d = r ? slotDpi(p, r) : 0, lv = dpiLevel(d);
  const q = r && d ? '<span class="qb q' + lv + '" title="' + L("Druckqualität: ", "Print quality: ") + [L("knapp", "low"), L("ok", "ok"), L("gut", "good")][lv] + " · " + d + " dpi " + L("bei ", "at ") + Math.round(r[2] * PAGE_MM[0] / 10) + " × " + Math.round(r[3] * PAGE_MM[1] / 10) + ' cm"><i>' + ["☹", "😐", "☺"][lv] + "</i></span>" : "";
  return '<div class="slot" data-slot="' + pg.m + ":" + k + '" draggable="true"' + pos + ' title="' + esc(fmt(p)) + '"><img loading="lazy" src="' + url("thumbs", p) + '" alt="">' + q + (a ? '<span class="adv">' + esc(a) + "</span>" : "") + '<button class="x" data-unslot="' + pg.m + ":" + k + '" title="' + L("Von der Seite nehmen", "Remove from the page") + '">✕</button></div>';
}
function renderPages() {
  const w = wp();
  if (!w) return "<p class='hint'>" + lockedMsg() + "</p>";
  const placed = new Set(); w.pages.forEach(pg => pg.slots.forEach(s => s && placed.add(s.f)));
  const filled = w.pages.filter(pg => pg.slots.slice(0, pg.n).every(Boolean)).length;
  const pool = [...sel].map(f => byName.get(f)).filter(p => p && !placed.has(p.f) && !fin.has(p.f) && cover !== p.f).sort((a, b) => rankScore(b) - rankScore(a) || a.t - b.t);
  let h = "<h2>" + L("Wandkalender ", "Wall calendar ") + WALL_YEAR + '<span class="n">' + filled + L(" von 13 Seiten voll · ", " of 13 pages full · ") + placed.size + L(" Fotos", " photos") + "</span></h2>";
  h += '<p class="hint">' + L("Ein Klick auf einen Vorschlag legt ihn auf die Seite. Plätze kannst du per Ziehen tauschen. In der Großansicht legt F das Foto auf die Seite seines Monats, T auf die Titelseite.", "Click a suggestion to put it on the page. Drag places onto each other to swap them. In the large view, F puts the photo on the page of its month, T on the cover page.") + "</p><div class='pages'>";
  w.pages.forEach(pg => {
    const used = pg.slots.slice(0, pg.n).filter(Boolean).length;
    const fk = pg.slots.slice(0, pg.n).findIndex(s => !s), fr = fk >= 0 ? LAYOUTS[pg.lay].r[fk] : null;
    /* passt zum nächsten freien Rahmen: gleiche Form (hoch/quer) vor, knappe Auflösung nach hinten */
    const fit = p => !fr || !p.w ? 0 : (rectAR(fr) > 1.1 ? (p.w > p.h ? 0.6 : 0) : rectAR(fr) < 0.9 ? (p.w < p.h ? 0.6 : 0) : 0) - (dpiLevel(slotDpi(p, fr)) === 0 ? 1 : 0);
    /* Nachbarmonate (±1, Dezember neben Jänner) kommen mit, rücken aber hinter gleich gute Fotos des Seitenmonats */
    const nb = p => pg.m === 0 || photoMonth(p) === pg.m ? 0 : 1;
    const sug = pool.filter(p => pg.m === 0 || [0, 1, 11].includes((photoMonth(p) - pg.m + 12) % 12)).map((p, i) => [p, i]).sort((a, b) => (fit(b[0]) - 0.7 * nb(b[0])) - (fit(a[0]) - 0.7 * nb(a[0])) || a[1] - b[1]).slice(0, 12).map(a => a[0]);
    h += '<section class="pg" data-pg="' + pg.m + '"><div class="pgh"><b>' + esc(pageName(pg.m)) + '</b><span class="n">' + used + "/" + pg.n + '</span><select data-lay="' + pg.m + '" title="' + L("Layout dieser Seite", "Layout of this page") + '">' +
      Object.keys(LAYOUTS).filter(id => layOk(pg.m, id)).map(id => '<option value="' + id + '"' + (id === pg.lay ? " selected" : "") + ">" + esc(layName(id)) + "</option>").join("") + "</select></div>" +
      '<div class="sheet">' + pg.slots.slice(0, pg.n).map((s, k) => slotHtml(pg, k)).join("") + (pg.m ? '<div class="calgrid" style="top:' + CAL_TOP * 100 + '%"></div>' : "") + "</div>";
    const over = pg.slots.map((s, k) => k >= pg.n && s ? k : -1).filter(k => k >= 0);
    if (over.length) h += '<div class="over"><span class="hint">' + L("Passt nicht ins Layout:", "Doesn't fit the layout:") + "</span>" + over.map(k => slotHtml(pg, k)).join("") + "</div>";
    h += '<div class="sug">' + (sug.length ? sug.map(p => '<button class="sg" data-sug="' + p.i + '" data-to="' + pg.m + '" title="' + esc(fmt(p)) + L(" · auf diese Seite legen", " · put on this page") + '"><img loading="lazy" src="' + url("thumbs", p) + '" alt="">' + (nb(p) ? '<span class="nbm">' + esc(pageShort(photoMonth(p))) + "</span>" : "") + (advLabel(p) ? '<span class="adv">' + esc(advLabel(p)) + "</span>" : "") + "</button>").join("")
      : '<span class="hint">' + (pg.m === 0 ? L("Keine freien Fotos in der Vorauswahl.", "No free photos on the shortlist.") : L("Keine freien Fotos aus diesem Monat oder den Nachbarmonaten in der Vorauswahl.", "No free photos from this month or the months next to it on the shortlist.")) + "</span>") + "</div></section>";
  });
  return h + "</div>";
}
/* Klicks in der Seiten-Ansicht; true, wenn behandelt */
function wallClick(e) {
  const q = a => e.target.closest("[" + a + "]");
  if (q("data-unslot")) { const [m, k] = q("data-unslot").dataset.unslot.split(":").map(Number); wallRemove(m, k); return true; }
  if (q("data-sug")) { const b = q("data-sug"); wallPlace(P[+b.dataset.sug], +b.dataset.to); return true; }
  if (q("data-slot")) {
    const [m, k] = q("data-slot").dataset.slot.split(":").map(Number), s = wp().pages[m].slots[k], p = s && byName.get(s.f);
    if (p) { openLb(p); return true; }
    if (s) return true;
    /* leerer Platz: Vorauswahl dieses Monats zeigen (jüngster passender Monat), dort legt F das Foto auf diese Seite */
    const ym0 = m ? months.filter(k2 => +k2.slice(5) === m).pop() || "" : "";
    wallTarget = m; F.fin = false; F.only = true; F.month = ym0; render(); window.scrollTo(0, 0);
    toast(L("Vorauswahl" + (ym0 ? " aus " + moName(ym0) : "") + ". Mit F oder dem + an einer Kachel kommt ein Foto auf " + pageName(m) + ".", "Shortlist" + (ym0 ? " from " + moName(ym0) : "") + ". F or the + on a tile puts a photo on " + pageName(m) + "."), 6000);
    return true;
  }
  return !!q("data-lay");
}
let dragSlot = null;
function wallDragStart(e) { const t = e.target.closest && e.target.closest("[data-slot]"); if (!t || t.classList.contains("empty")) return false; const [m, k] = t.dataset.slot.split(":").map(Number); dragSlot = {m, k}; t.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", t.dataset.slot); return true; }
function wallDragOver(e) { if (!dragSlot) return false; const t = e.target.closest("[data-slot]"); document.querySelectorAll("#main .slot.swap").forEach(el => el.classList.remove("swap")); if (t) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; t.classList.add("swap"); } return true; }
function wallDrop(e) { if (!dragSlot) return false; const t = e.target.closest("[data-slot]"); const a = dragSlot; dragSlot = null; if (!t) return true; e.preventDefault(); const [m, k] = t.dataset.slot.split(":").map(Number); if (a.m !== m || a.k !== k) wallSwap(a, {m, k}); return true; }
function wallDragEnd() { dragSlot = null; document.querySelectorAll("#main .slot.swap, #main .slot.dragging").forEach(el => el.classList.remove("swap", "dragging")); }

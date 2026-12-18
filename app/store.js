"use strict";
/* Speicher v2: Ein Pool gilt für alle Projekte (Vorauswahl, abgelehnt, gesehen, Personen, Orte). Jedes Projekt hat eigene
   Plätze: der Adventkalender Türchen, Titelbild, Nummern und Ausschnitte. Der alte Schlüssel (v1) bleibt unverändert als
   Sicherung liegen. Projekte und Felder, die diese Version nicht kennt, werden beim Speichern unverändert mitgeschrieben.
   Regel für spätere Versionen: v2 nur um Felder ergänzen; wer das Format bricht, nimmt einen neuen Schlüssel. Einen
   Eintrag, den diese Version nicht lesen kann, überschreibt sie nie (siehe LOCKED in state.js). */
const PROJ = "advent";  /* bis es eine Projektwahl gibt, arbeitet die Seite immer am Adventkalender */
const objOr = o => o && typeof o === "object" && !Array.isArray(o) ? o : {};
const isMap = o => o === objOr(o);
/* lesbar heißt: v 2, Pool und Projekte als Objekte, und der Adventkalender als Projekt mit Türchen-Liste */
const isV2 = j => isMap(j) && j.v === 2 && isMap(j.pool) && isMap(j.projects) && isMap(j.projects[PROJ]) && Array.isArray(j.pool.sel) && Array.isArray(j.projects[PROJ].fin);
const strs = v => Array.isArray(v) ? v.filter(f => typeof f === "string") : undefined;
const str = v => typeof v === "string" ? v : undefined;
const map = v => isMap(v) ? v : undefined;
const defined = o => { Object.keys(o).forEach(k => { if (o[k] === undefined) delete o[k]; }); return o; };
/* flacher Stand der Seite (wie v1) -> v2; base ist der zuletzt gelesene v2-Stand, dessen übrige Teile erhalten bleiben */
function toV2(s, base) {
  const b = objOr(base), projects = Object.assign({}, objOr(b.projects));
  projects[PROJ] = Object.assign({}, objOr(projects[PROJ]), {type: "advent", fin: s.fin, cover: s.cover, kcover: s.kcover, pin: s.pin, cp: s.cp});
  return Object.assign({}, b, {v: 2,
    pool: Object.assign({}, objOr(b.pool), {sel: s.sel, rej: s.rej, seen: s.seen, last: s.last}),
    people: Object.assign({}, objOr(b.people), {names: s.names, sig: s.sig, old: s.pold !== undefined ? s.pold : objOr(b.people).old, roles: s.roles, rpver: s.rpver, merge: s.merge, hide: s.hide, pver: s.pver, m0: s.m0}),
    places: s.pl, projects, active: typeof b.active === "string" ? b.active : PROJ,
    ui: Object.assign({}, objOr(b.ui), {plain: s.plain, crop: s.crop, kgen: s.kgen, rules: s.rules})});
}
/* v2 -> flacher Stand (wie v1); fehlende Felder bleiben weg, damit die Vorgaben der Seite gelten */
function fromV2(j) {
  const po = objOr(j.pool), pe = objOr(j.people), pr = objOr(objOr(j.projects)[PROJ]), ui = objOr(j.ui), pl = map(j.places);
  return defined({sel: strs(po.sel), rej: strs(po.rej), seen: strs(po.seen), last: str(po.last), names: map(pe.names), sig: map(pe.sig), pold: map(pe.old), roles: map(pe.roles), rpver: str(pe.rpver),
    merge: map(pe.merge), hide: Array.isArray(pe.hide) ? pe.hide : undefined, pver: str(pe.pver), m0: str(pe.m0),
    pl: pl && {merge: objOr(pl.merge), names: objOr(pl.names)}, fin: strs(pr.fin), cover: str(pr.cover), kcover: strs(pr.kcover),
    pin: map(pr.pin), cp: map(pr.cp), plain: typeof ui.plain === "boolean" ? ui.plain : undefined, crop: str(ui.crop), kgen: str(ui.kgen), rules: map(ui.rules)});
}
/* Sicherungsdatei laden: ihre Projekte ersetzen gleichnamige, alle anderen gespeicherten Projekte bleiben */
function mergeV2(base, file) { return Object.assign({}, objOr(base), file, {projects: Object.assign({}, objOr(objOr(base).projects), file.projects)}); }

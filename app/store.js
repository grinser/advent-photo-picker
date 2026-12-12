"use strict";
/* Speicher v2: Ein Pool gilt für alle Projekte (Vorauswahl, abgelehnt, gesehen, Personen, Orte). Jedes Projekt hat eigene
   Plätze: der Adventkalender Türchen, Titelbild, Nummern und Ausschnitte. Der alte Schlüssel (v1) bleibt unverändert als
   Sicherung liegen. Projekte und Felder, die diese Version nicht kennt, werden beim Speichern unverändert mitgeschrieben. */
const PROJ = "advent";  /* bis es eine Projektwahl gibt, arbeitet die Seite immer am Adventkalender */
const isV2 = j => !!j && typeof j === "object" && !Array.isArray(j) && j.v === 2;
const objOr = o => o && typeof o === "object" && !Array.isArray(o) ? o : {};
const defined = o => { Object.keys(o).forEach(k => { if (o[k] === undefined) delete o[k]; }); return o; };
/* flacher Stand der Seite (wie v1) -> v2; base ist der zuletzt gelesene v2-Stand, dessen übrige Teile erhalten bleiben */
function toV2(s, base) {
  const b = objOr(base), projects = Object.assign({}, objOr(b.projects));
  projects[PROJ] = Object.assign({}, objOr(projects[PROJ]), {type: "advent", fin: s.fin, cover: s.cover, kcover: s.kcover, pin: s.pin, cp: s.cp});
  return Object.assign({}, b, {v: 2,
    pool: Object.assign({}, objOr(b.pool), {sel: s.sel, rej: s.rej, seen: s.seen, last: s.last}),
    people: Object.assign({}, objOr(b.people), {names: s.names, merge: s.merge, hide: s.hide, pver: s.pver, m0: s.m0}),
    places: s.pl, projects, active: typeof b.active === "string" ? b.active : PROJ,
    ui: Object.assign({}, objOr(b.ui), {plain: s.plain, crop: s.crop, kgen: s.kgen})});
}
/* v2 -> flacher Stand (wie v1); fehlende Felder bleiben weg, damit die Vorgaben der Seite gelten */
function fromV2(j) {
  const po = objOr(j.pool), pe = objOr(j.people), pr = objOr(objOr(j.projects)[PROJ]), ui = objOr(j.ui);
  return defined({sel: po.sel, rej: po.rej, seen: po.seen, last: po.last, names: pe.names, merge: pe.merge, hide: pe.hide,
    pver: pe.pver, m0: pe.m0, pl: j.places, fin: pr.fin, cover: pr.cover, kcover: pr.kcover, pin: pr.pin, cp: pr.cp,
    plain: ui.plain, crop: ui.crop, kgen: ui.kgen});
}

"use strict";
/* Personen- und Ortsübersicht */
/* ---------- Personenübersicht ---------- */
function renderPv() {
  $("pvHint").textContent = pick.size + L(" markiert. Klicke eine Karte an, um sie zu markieren, und dann auf „Markierte zusammenlegen“. Alles bleibt nur in diesem Browser gespeichert.", " marked. Click a card to mark it, then “Merge marked”. Everything stays in this browser only.");
  $("pvlist").innerHTML = EP.map(e => {
    const hid = S.hide.includes(e.id);
    const imgs = e.members.map(q => { let h = ""; for (let k = 0; k < (q.n || 0); k++) h += '<img loading="lazy" src="faces/p' + q.id + "_" + k + '.jpg" alt="">'; return h; }).join("");
    return '<div class="pc' + (pick.has(e.id) ? " pick" : "") + (hid ? " hid" : "") + '" data-pc="' + e.id + '"><div class="row"><input type="text" data-pn="' + e.id + '" placeholder="Person ' + (e.id + 1) + '" value="' + esc(S.names[e.id] || "") + '"><b>' + e.c + L(" Bilder", " photos") + "</b>" +
      (e.members.length > 1 ? '<span class="hint">' + e.members.length + L(" Gruppen zusammengelegt", " groups merged") + '</span><button data-split="' + e.id + '">' + L("Trennen", "Split") + '</button>' : "") +
      '<select data-prole="' + e.id + '" title="' + L("Rolle für die Regeln im Wandkalender", "Role for the wall calendar rules") + '"><option value="">' + L("Rolle –", "Role –") + "</option>" + ROLES.map(([v, t]) => '<option value="' + v + '"' + (S.roles[e.id] === v ? " selected" : "") + ">" + L(t[0], t[1]) + "</option>").join("") + "</select>" + '<button aria-pressed="' + pick.has(e.id) + '">' + L("Markieren", "Mark") + '</button><button data-hide="' + e.id + '">' + (hid ? L("Einblenden", "Show") : L("Ausblenden", "Hide")) + '</button><button data-show="' + e.id + '">' + L("Bilder zeigen", "Show photos") + '</button></div><div class="fs">' + imgs + "</div></div>";
  }).join("");
}
/* Nach dem Neuzeichnen den Fokus auf denselben Knopf zurücksetzen (Tastatur) */
function refocus(list, render) { const a = document.activeElement, i = a && list.contains(a) ? [...list.querySelectorAll("button")].indexOf(a) : -1; render(); if (i >= 0) { const b = list.querySelectorAll("button")[i]; if (b) b.focus({preventScroll: true}); } }
function pvChanged() { save(); applyMerge(); wFresh(); refocus($("pvlist"), renderPv); }
function closePv() { $("pv").hidden = true; render(); }
$("pvClose").onclick = closePv;
$("pvMerge").onclick = () => {
  if (pick.size < 2) { $("pvHint").textContent = L("Markiere zuerst mindestens zwei Karten.", "Mark at least two cards first."); return; }
  const ids = EP.filter(e => pick.has(e.id)).map(e => e.id), target = ids.find(id => S.names[id]) !== undefined ? ids.find(id => S.names[id]) : ids[0];
  ids.forEach(id => { if (id !== target) { S.merge[id] = target; delete S.names[id]; if (S.roles[id] && !S.roles[target]) S.roles[target] = S.roles[id]; delete S.roles[id]; } });
  pick.clear(); pvChanged();
};
document.addEventListener("change", e => { const t = e.target; if (t.dataset && t.dataset.prole !== undefined) { const id = +t.dataset.prole; if (t.value) S.roles[id] = t.value; else delete S.roles[id]; wFresh(); save(); } });
document.addEventListener("change", e => { const t = e.target; if (t.dataset && t.dataset.pn !== undefined) { const id = +t.dataset.pn; if (t.value.trim()) S.names[id] = t.value.trim(); else delete S.names[id]; save(); } });

/* ---------- Orte: umbenennen, zusammenlegen, kleine Orte in "Sonstige". Gespeichert nach Ortsnamen, damit es einen neuen build.py-Lauf übersteht. ---------- */
const OTHER_MIN = 5, PN = D.places.map(q => q.n), PIDX = new Map(PN.map((n, i) => [n, i]));
let EPL = [], OTHER = [], ppick = new Set();
function proot(i) { let n = 0; while (PIDX.has(S.pl.merge[PN[i]]) && n++ < 99) i = PIDX.get(S.pl.merge[PN[i]]); return i; }
function plabel(i) { return i === "x" ? L("Sonstige", "Other") : (S.pl.names[PN[i]] || PN[i]); }
function applyPlaces() {
  const m = new Map();
  D.places.forEach((q, i) => { const r = proot(i); if (!m.has(r)) m.set(r, {id: r, members: [], c: 0, best: null}); m.get(r).members.push(i); });
  P.forEach(p => { p.ep = p.p >= 0 && D.places[p.p] ? proot(p.p) : -1; const e = m.get(p.ep); if (e) { e.c++; if (!e.best || p.s > e.best.s) e.best = p; } });
  EPL = [...m.values()].filter(e => e.c > 0).sort((a, b) => b.c - a.c);
  const small = EPL.filter(e => e.c < OTHER_MIN && e.members.length === 1 && !S.pl.names[PN[e.id]]);
  OTHER = small.length > 1 ? small : [];
  const os = new Set(OTHER.map(e => e.id));
  EPL.forEach(e => e.other = os.has(e.id));
  P.forEach(p => p.eo = os.has(p.ep));
  if (F.place === "x" ? !OTHER.length : F.place !== "" && !EPL.some(e => String(e.id) === F.place && !e.other)) F.place = "";
  $("sPlace").innerHTML = '<option value="">' + L("alle Orte", "all places") + '</option>' + EPL.filter(e => !e.other).map(e => '<option value="' + e.id + '">' + esc(plabel(e.id)) + " (" + e.c + ")</option>").join("") + (OTHER.length ? '<option value="x">' + L("Sonstige", "Other") + "</option>" : "");
  $("sPlace").value = F.place;
}
function renderPlv() {
  $("plHint").textContent = ppick.size + L(" markiert. Klicke eine Karte an, um sie zu markieren, und dann auf „Markierte zusammenlegen“. Orte mit weniger als ", " marked. Click a card to mark it, then “Merge marked”. Places with fewer than ") + OTHER_MIN + L(" Bildern stehen unter „Sonstige“, bis du sie benennst oder zusammenlegst.", " photos sit under “Other” until you name or merge them.");
  $("pllist").innerHTML = EPL.map(e => {
    const imgs = P.filter(p => p.ep === e.id && !isOut(p)).sort((a, b) => b.s - a.s).slice(0, 6).map(p => '<img loading="lazy" src="' + url("thumbs", p) + '" alt="">').join("");
    return '<div class="pc' + (ppick.has(e.id) ? " pick" : "") + '" data-plc="' + e.id + '"><div class="row"><input type="text" data-pln="' + e.id + '" placeholder="' + esc(PN[e.id]) + '" value="' + esc(plabel(e.id)) + '"><b>' + e.c + L(" Bilder", " photos") + "</b>" +
      (e.other ? '<span class="hint">' + L("unter „Sonstige“", "under “Other”") + "</span>" : "") +
      (e.members.length > 1 ? '<span class="hint">' + e.members.map(i => esc(PN[i])).join(" + ") + '</span><button data-plsplit="' + e.id + '">' + L("Trennen", "Split") + '</button>' : "") +
      '<button aria-pressed="' + ppick.has(e.id) + '">' + L("Markieren", "Mark") + '</button><button data-plshow="' + e.id + '">' + L("Bilder zeigen", "Show photos") + '</button></div><div class="fs">' + imgs + "</div></div>";
  }).join("");
}
function plvChanged() { save(); applyPlaces(); refocus($("pllist"), renderPlv); }
function closePlv() { $("plv").hidden = true; render(); }
$("plClose").onclick = closePlv;
$("plMerge").onclick = () => {
  if (ppick.size < 2) { $("plHint").textContent = L("Markiere zuerst mindestens zwei Karten.", "Mark at least two cards first."); return; }
  const ids = EPL.filter(e => ppick.has(e.id)).map(e => e.id), named = ids.find(id => S.pl.names[PN[id]]), target = named !== undefined ? named : ids[0];
  ids.forEach(id => { if (id !== target) { S.pl.merge[PN[id]] = PN[target]; delete S.pl.names[PN[id]]; } });
  ppick.clear(); plvChanged();
};
document.addEventListener("change", e => { const t = e.target; if (t.dataset && t.dataset.pln !== undefined) { const k = PN[+t.dataset.pln], v = t.value.trim(); if (v && v !== k) S.pl.names[k] = v; else delete S.pl.names[k]; plvChanged(); } });
$("mpq").oninput = fillMore;
document.querySelectorAll(".scrollrow").forEach(el => el.addEventListener("wheel", e => { if (!e.deltaX && el.scrollWidth > el.clientWidth) { el.scrollLeft += e.deltaY; e.preventDefault(); } }, {passive: false}));  /* Mausrad scrollt die Zeile seitlich */

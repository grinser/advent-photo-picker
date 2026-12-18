"use strict";
/* Ereignisse und Start. Wird zuletzt geladen. */
/* ---------- Ereignisse ---------- */
/* Nach einem Mausklick den Fokus vom Knopf nehmen, sonst löst die Leertaste ihn noch einmal aus. Mit der Tastatur bedient
   (e.detail 0) behält er den Fokus. */
document.addEventListener("click", e => { const b = e.target.closest("button"); if (b && b.blur && e.detail) b.blur(); });

/* ---------- Dialoge: Großansicht, Export, Personen, Orte ---------- */
/* Öffnet sich einer (hidden fällt weg), wandert der Fokus hinein, und Tab bleibt darin. Schließt er, kommt der Fokus
   dorthin zurück, wo er vorher war, falls es das Element noch gibt. */
const MODALS = ["lb", "ex", "pv", "plv"], modalFrom = {};
const openModal = () => MODALS.map($).filter(el => !el.hidden).sort((a, b) => (+getComputedStyle(b).zIndex || 0) - (+getComputedStyle(a).zIndex || 0))[0];
const modalObs = new MutationObserver(recs => recs.forEach(r => {
  const el = r.target;
  if (!el.hidden) { if (!el.contains(document.activeElement)) { modalFrom[el.id] = document.activeElement; el.focus({preventScroll: true}); } }
  else { const back = modalFrom[el.id]; delete modalFrom[el.id]; if (el.contains(document.activeElement) || document.activeElement === document.body) { const to = back && back.isConnected && back !== document.body && back.offsetParent !== null ? back : el.id === "pv" || el.id === "plv" ? $("bGear") : null; if (to) to.focus({preventScroll: true}); } }
})); MODALS.forEach(id => modalObs.observe($(id), {attributes: true, attributeFilter: ["hidden"]}));
document.addEventListener("keydown", e => {
  if (e.key !== "Tab") return; const m = openModal(); if (!m) return;
  const f = [...m.querySelectorAll("button, select, input, textarea, [tabindex='0'], #strip, #pvlist, #pllist")].filter(x => !x.disabled && x.offsetParent !== null && x.getAttribute("tabindex") !== "-1" && (x.tagName !== "DIV" || x.scrollHeight > x.clientHeight));  /* ein div nur, wenn er scrollt (dann ist er ein Tab-Halt) */
  if (!f.length) return; const first = f[0], last = f[f.length - 1], a = document.activeElement;
  if (!m.contains(a)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && (a === first || a === m)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
}, true);
document.addEventListener("focusin", e => {  /* Fokus, der trotzdem hinausrutscht (etwa über einen scrollbaren Bereich), kommt zurück */
  const m = openModal(); if (!m || m.contains(e.target)) return;
  const f = m.querySelector("button:not([hidden]), select:not([hidden])"); (f || m).focus({preventScroll: true});
});
/* Menüs und Umschalter sagen Screenreadern, ob sie offen oder an sind */
function syncAria() {
  document.querySelectorAll("[data-pop]").forEach(b => b.setAttribute("aria-expanded", !$(b.dataset.pop).hidden));
  document.querySelectorAll("[data-more]").forEach(b => b.setAttribute("aria-expanded", !$("mp").hidden && $("mp").dataset.row === b.dataset.more));
  document.querySelectorAll(".tabs button:not(.exm), #months .mo, #places .pl, #persons .chip, #fp button, #gp button:not([data-pv]):not(#bLang):not(#bTheme)").forEach(b => b.setAttribute("aria-pressed", b.classList.contains("on")));
  $("bTheme").setAttribute("aria-pressed", document.body.classList.contains("festive"));
  document.querySelectorAll("#tabs [data-tab]").forEach(b => b.setAttribute("aria-pressed", b.classList.contains("on")));
}
["hd", "side"].forEach(id => new MutationObserver(syncAria).observe($(id), {subtree: true, childList: true, attributes: true, attributeFilter: ["class"]}));
["fp", "gp", "mp"].forEach(id => new MutationObserver(syncAria).observe($(id), {attributes: true, attributeFilter: ["hidden"]}));
function closePops() { $("fp").hidden = true; $("gp").hidden = true; $("mp").hidden = true; }
document.addEventListener("click", e => {
  const pb = e.target.closest("[data-pop]");
  if (pb) { const el = $(pb.dataset.pop), open = el.hidden; closePops(); if (open) { el.style.top = ($("hd").getBoundingClientRect().bottom + 6) + "px"; el.hidden = false; } return; }
  const mb = e.target.closest("[data-more]");
  if (mb) { const open = $("mp").hidden || $("mp").dataset.row !== mb.dataset.more; closePops(); if (open) openMore(mb.dataset.more, mb); return; }
  if (!e.target.closest(".pop")) { const wasOpen = !$("fp").hidden || !$("gp").hidden || !$("mp").hidden; closePops(); if (wasOpen && e.target.closest("#main")) return; } else if (e.target.closest("[data-pv]") || e.target.closest("[data-plv]") || e.target.closest("#mp .chip")) closePops();
  const af = e.target.closest("[data-af]");
  if (af) { const k = af.dataset.af; if (k === "sort") F.sort = "t"; else if (["place", "person", "ori", "src"].includes(k)) F[k] = ""; else F[k] = false; render(); return; }
  if (e.target.closest("[data-resetseen]")) { seen.clear(); lastSeen = ""; save(); render(); return; }
  if (e.target.closest("[data-pv]")) { pick.clear(); renderPv(); $("pv").hidden = false; return; }
  if (e.target.closest("[data-plv]")) { ppick.clear(); renderPlv(); $("plv").hidden = false; return; }
  if (!$("plv").hidden) {
    const q = a => e.target.closest("[" + a + "]");
    if (q("data-pln")) return;
    if (q("data-plsplit")) { const id = +q("data-plsplit").dataset.plsplit; PN.forEach((n, i) => { if (i !== id && proot(i) === id) delete S.pl.merge[n]; }); plvChanged(); return; }
    if (q("data-plshow")) { F.place = EPL.find(x => x.id === +q("data-plshow").dataset.plshow).other ? "x" : q("data-plshow").dataset.plshow; closePlv(); return; }
    if (q("data-plc")) { const id = +q("data-plc").dataset.plc; if (ppick.has(id)) ppick.delete(id); else ppick.add(id); refocus($("pllist"), renderPlv); }
    return;
  }
  if (!$("pv").hidden) {
    const q = a => e.target.closest("[" + a + "]");
    if (q("data-pn") || q("data-prole")) return;
    if (q("data-split")) { const id = +q("data-split").dataset.split; D.persons.forEach(x => { if (x.id !== id && root(x.id) === id) delete S.merge[x.id]; }); pvChanged(); return; }
    if (q("data-hide")) { const id = +q("data-hide").dataset.hide; S.hide = S.hide.includes(id) ? S.hide.filter(x => x !== id) : S.hide.concat(id); pvChanged(); return; }
    if (q("data-show")) { F.person = q("data-show").dataset.show; closePv(); return; }
    if (q("data-pc")) { const id = +q("data-pc").dataset.pc; if (pick.has(id)) pick.delete(id); else pick.add(id); refocus($("pvlist"), renderPv); }
    return;
  }
  if (isWall() && F.fin && e.target.closest("#main") && wallClick(e)) return;
  const t = e.target.closest(".t");
  if (t) { const p = P[+t.dataset.i]; if (e.target.closest("[data-star]")) toggleSel(p); else if (e.target.closest("[data-door]")) toggleFin(p); else { $("ex").hidden = true; openLb(p); } return; }
  /* Monate, Orte und Personen werden neu gezeichnet: mit der Tastatur bedient, bekommt der neue Knopf den Fokus zurück */
  const keep = (sel, fn) => { const kb = !e.detail; fn(); if (kb) { const b = document.querySelector(sel); if (b) b.focus({preventScroll: true}); } };
  /* im Seiten-Editor filtern Monate, Orte und Personen nichts: ein Klick zeigt die passenden Fotos in der Galerie (setzt den Filter, statt ihn umzuschalten) */
  const ed = isWall() && F.fin && !!e.target.closest("#months [data-m], #places [data-o], #persons [data-p], #persons [data-nope]"); if (ed) F.fin = false;
  const m = e.target.closest("[data-m]"); if (m) { const k = m.dataset.m; keep('#months [data-m="' + k + '"]', () => { F.month = F.month === k && !ed ? "" : k; render(); window.scrollTo(0, 0); }); const a = document.querySelector("#months .mo.on"); if (a && a.scrollIntoView) a.scrollIntoView({block: "nearest", inline: "nearest"}); return; }
  if (e.target.closest("[data-ex]")) { openEx(); return; }
  const po = e.target.closest("[data-o]"); if (po) { const k = po.dataset.o; keep('#places [data-o="' + k + '"]', () => { F.place = F.place === k && !ed ? "" : k; render(); }); return; }
  if (e.target.closest("[data-nope]")) { if (ed && F.nope) render(); else $("bNoPe").onclick(); return; }
  const pe = e.target.closest("[data-p]"); if (pe) { const k = pe.dataset.p; keep('#persons [data-p="' + k + '"]', () => { F.nope = false; F.person = F.person === k && !ed ? "" : k; render(); }); return; }
  const wsp = e.target.closest("[data-wpgs]"); if (wsp) { const m = +wsp.dataset.wpgs; wGo(m); const b = document.querySelector('#months [data-wpgs="' + m + '"]'); if (b && !e.detail) b.focus({preventScroll: true}); return; }
  if (e.target.closest("[data-wside]")) { if (V2) { V2.ui = V2.ui || {}; V2.ui.wside = V2.ui.wside === false; save(); } render(); const b = document.querySelector("#main [data-wside]"); if (b && !e.detail) b.focus({preventScroll: true}); return; }
  const tb = e.target.closest("[data-tab]"); if (tb) { tab = tb.dataset.tab; lbStrip(); return; }
});
const setView = v => { F.only = v === "pre"; F.fin = v === "fin"; render(); window.scrollTo(0, 0); };
$("bAll").onclick = () => setView("all"); $("bOnly").onclick = () => setView(F.only ? "all" : "pre");
$("bOut").onclick = () => { F.out = !F.out; render(); };
$("bRej").onclick = () => { F.rej = !F.rej; render(); };
$("bLook").onclick = () => { F.look = !F.look; render(); };
$("bNew").onclick = () => { F.unseen = !F.unseen; render(); };
$("bNoPe").onclick = () => { F.nope = !F.nope; if (F.nope) { F.person = ""; F.look = false; } render(); };
$("bFin").onclick = () => setView(F.fin ? "all" : "fin"); 
/* Kalenderleiste oben: ein Bild öffnet dieses Foto groß, sonst zeigt ein Klick die Türchen (kein Hin- und Herschalten) */
$("cal").onclick = e => { const pg = e.target.closest("[data-page]"); if (pg && isWall()) { if (!F.fin) { F.only = false; F.fin = true; } wGo(+pg.dataset.page); return; } const b = e.target.closest("[data-lbf]"); if (b && byName.has(b.dataset.lbf)) { openLb(byName.get(b.dataset.lbf)); return; } if (!F.fin) setView("fin"); };
$("sOri").onchange = e => { F.ori = e.target.value; render(); };
$("sSrc").onchange = e => { F.src = e.target.value; render(); };
if (EXTRA.length) {
  const nWa = P.filter(p => p.fl.includes("vonmir")).length;
  $("sSrc").innerHTML = '<option value="">' + L("alle", "all") + "</option>" + ["s:"].concat(EXTRA.map(k => "s:" + k)).map(v => '<option value="' + esc(v) + '">' + esc(srcLabel(v)) + " (" + P.filter(p => srcOf(p) === v.slice(2)).length + ")</option>").join("") + (nWa ? '<option value="wa">' + esc(srcLabel("wa")) + " (" + nWa + ")</option>" : "");
  $("lSrc").hidden = false;
}
$("lCrop").value = cropMode; $("lCrop").onchange = e => { setCrop(e.target.value); e.target.blur(); };
$("lbimg").addEventListener("load", drawCrop); window.addEventListener("resize", drawCrop);
$("lFin").onclick = () => toggleFin(cur); let dragDoor = null;
const clearSwap = () => document.querySelectorAll("#main .t.swap, #main .t.dragging").forEach(el => { el.classList.remove("swap", "dragging"); delete el.dataset.swap; });
$("main").addEventListener("dragstart", e => { if (isWall()) { wallDragStart(e); return; } });
$("main").addEventListener("dragover", e => { if (isWall()) wallDragOver(e); });
$("main").addEventListener("drop", e => { if (isWall()) wallDrop(e); });
$("main").addEventListener("dragend", () => { if (isWall()) wallDragEnd(); });
$("main").addEventListener("change", e => { const t = e.target.closest("[data-lay]"); if (t && isWall()) { wallLayout(+t.dataset.lay, t.value); t.blur(); } });
$("sProj").insertAdjacentHTML("beforeend", '<option value="' + WID + '">' + L("Wandkalender ", "Wall calendar ") + WALL_YEAR + "</option>");
$("sProj").onchange = e => { setProject(e.target.value); e.target.blur(); };
$("bNoAdv").onclick = () => { F.noadv = !F.noadv; if (F.noadv) F.onlyadv = false; render(); };
$("bOnlyAdv").onclick = () => { F.onlyadv = !F.onlyadv; if (F.onlyadv) F.noadv = false; render(); };
$("lPage").onchange = e => { const v = e.target.value; e.target.blur(); if (cur && v !== "") wallPlace(cur, +v); };
$("main").addEventListener("dragstart", e => { const t = e.target.closest && e.target.closest(".t.fin"); if (!t || !F.fin || !door.size) return; dragDoor = P[+t.dataset.i]; t.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragDoor.f); });
$("main").addEventListener("dragover", e => {
  if (!dragDoor) return; const t = e.target.closest(".t.fin"), q = t && P[+t.dataset.i];
  if (!t || q === dragDoor) { document.querySelectorAll("#main .t.swap").forEach(el => { el.classList.remove("swap"); delete el.dataset.swap; }); return; }
  e.preventDefault(); e.dataTransfer.dropEffect = "move";
  if (!t.classList.contains("swap")) { document.querySelectorAll("#main .t.swap").forEach(el => { el.classList.remove("swap"); delete el.dataset.swap; }); t.classList.add("swap"); t.dataset.swap = L("Nr. ", "No. ") + door.get(dragDoor.f) + " ⇄ " + door.get(q.f); }
});
$("main").addEventListener("drop", e => {
  const t = e.target.closest(".t.fin"); if (!dragDoor || !t) return; e.preventDefault();
  const a = dragDoor, b = P[+t.dataset.i]; dragDoor = null; clearSwap(); swapDoors(a, b);
  [a, b].forEach(p => document.querySelectorAll('#main .t[data-i="' + p.i + '"]').forEach(el => el.classList.add("swapped")));
});
$("main").addEventListener("dragend", () => { dragDoor = null; clearSwap(); });
document.addEventListener("click", e => { if (e.target.id === "unpin") { S.pin = {}; save(); calcDoors(); render(); toast(L("Alle Türchen wieder nach Datum.", "All doors are ordered by date again.")); } });
$("lDoor").onchange = e => { e.target.blur(); if (cur) pinDoor(cur, +e.target.value); }; $("lCov").onclick = () => toggleCover(cur); $("lBack").onclick = backToVis;
$("exAll").onclick = () => { if (isWall()) return; sel.forEach(f => fin.add(f)); save(); render(); openEx(); };
$("sSort").onchange = e => { F.sort = e.target.value; render(); };
$("sPlace").onchange = e => { F.place = e.target.value; render(); };
$("lSel").onclick = () => toggleSel(cur); $("lRej").onclick = () => toggleRej(cur);
$("lPrev").onclick = () => step(-1); $("lNext").onclick = () => step(1); $("lClose").onclick = closeLb;
document.body.classList.toggle("festive", !S.plain);
$("bTheme").onclick = () => { S.plain = !S.plain; document.body.classList.toggle("festive", !S.plain); save(); syncAria(); };
$("skip").onclick = () => { if (!gc || !vis.includes(gc)) gc = vis[0] || null; markGc(true); if (gc) scrollToFile(gc.f, true); };  /* erster Tab-Halt: über den Kopf hinweg */
$("bEx").onclick = openEx; $("exClose").onclick = () => { $("ex").hidden = true; };
$("exCopy").onclick = () => { $("excmd").select(); try { navigator.clipboard.writeText($("excmd").value); } catch (e) { document.execCommand("copy"); } $("exCopy").textContent = L("Kopiert ✓", "Copied ✓"); setTimeout(() => $("exCopy").textContent = L("Befehl kopieren", "Copy command"), 1500); };
$("exJson").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(toV2(state(), V2), null, 1)], {type: "application/json"})); a.download = L("adventkalender-auswahl.json", "advent-calendar-selection.json"); a.click(); };
$("exLoad").onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const j0 = JSON.parse(r.result); if (!isObj(j0) || (j0.v !== undefined && !isV2(j0))) throw 0; const j = isV2(j0) ? fromV2(j0) : j0; markSeen(); keep = keepOf(j); sel = new Set(arr(j.sel).filter(x => byName.has(x))); rej = new Set(arr(j.rej).filter(x => byName.has(x))); fin = new Set(arr(j.fin).filter(x => sel.has(x))); cover = covers(j).find(x => byName.has(x)) || ""; seen = new Set(j.seen || []); lastSeen = j.last || ""; if (j.pver === D.pver) { S.names = j.names || {}; S.roles = isObj(j.roles) ? j.roles : {}; S.merge = j.merge || {}; S.hide = j.hide || []; } if (j.pl && j.pl.merge && j.pl.names) S.pl = j.pl; if (isObj(j.rules)) S.rules = j.rules; if (isObj(j.pold)) S.pold = j.pold; wFresh(); WE.ghost = {}; S.cp = cleanCp(j.cp); S.pin = cleanPin(j.pin); if (isV2(j0)) { V2 = mergeV2(V2, j0); V2.active = ACTIVE; wallOk = false; } save(); applyMerge(); applyPlaces(); render(); openEx(); } catch (err) { alert(L("Datei nicht lesbar.", "Can't read this file.")); } }; r.readAsText(f); };
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("mp").hidden) { closePops(); return; }
  /* Rückgängig: ⌘Z / Strg+Z, Wiederholen: ⇧⌘Z / Strg+Umschalt+Z / Strg+Y (⌘Y bleibt am Mac der Verlauf). Textfelder behalten
     ihr eigenes Rückgängig, Auswahllisten und Regler nicht. Andere Schriften: nach der Taste, wo e.key kein lateinischer Buchstabe ist. */
  const textField = e.target.tagName === "TEXTAREA" || (e.target.tagName === "INPUT" && !["range", "checkbox", "radio", "file", "button"].includes(e.target.type));
  const k = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : e.code === "KeyZ" ? "z" : e.code === "KeyY" ? "y" : "";
  if (!textField && (e.metaKey || e.ctrlKey) && !e.altKey && (k === "z" || (k === "y" && e.ctrlKey && !e.metaKey))) { e.preventDefault(); if (k === "z" && !e.shiftKey) undo(); else redo(); return; }
  if (e.target.tagName === "TEXTAREA" || (e.target.tagName === "INPUT" && !(e.target.type === "checkbox" && e.key !== " ")) || (e.target.tagName === "SELECT" && e.key !== "Escape")) return;  /* Schalter: nur die Leertaste gehört ihnen */
  if (e.key === "Escape" && (!$("fp").hidden || !$("gp").hidden)) { closePops(); return; }
  if (!$("pv").hidden) { if (e.key === "Escape") closePv(); return; }
  if (!$("plv").hidden) { if (e.key === "Escape") closePlv(); return; }
  if (!$("mp").hidden) { if (e.key === "Escape") closePops(); return; }
  if (!$("ex").hidden) { if (e.key === "Escape") $("ex").hidden = true; return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.key === "Enter" || e.key === " ") && e.target.tagName === "BUTTON") return;  /* ein Knopf mit Fokus macht, was er sagt */
  if (!cur && isWall() && F.fin && wallKey(e)) return;
  if (e.key === "n" || e.key === "N") { nextUnseen(); return; }
  if (!cur) {
    const mv = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key];
    if (mv) { e.preventDefault(); moveGc(mv[0], mv[1]); return; }
    if (e.key === "+" || e.key === "=") { setTileStep(Math.min(tileStep, tileMax()) + 1); return; }
    if (e.key === "-" || e.key === "−") { setTileStep(Math.min(tileStep, tileMax()) - 1); return; }
    if (e.key === "0") { setTileStep(TILE_DEF); return; }
    if ("123".includes(e.key) && e.key !== "") { setView(["all", "pre", "fin"][+e.key - 1]); return; }
    if (!gc || !vis.includes(gc)) return;
    /* Enter öffnet wie im Explorer, die Leertaste wie Quick Look am Mac. Den Stern setzen Punkt (wie Apple Fotos) und S. */
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLb(gc); }
    else if (e.key === "." || e.key === "s" || e.key === "S") toggleSel(gc);
    else if (e.key === "f" || e.key === "F") toggleFin(gc);
    else if (e.key === "x" || e.key === "X") toggleRej(gc);
    else if (e.key === "Escape") { gc = null; markGc(); if ($("main").contains(document.activeElement)) document.activeElement.blur(); }
    return;
  }
  if (e.key === "Escape") closeLb();
  else if (e.key === "ArrowRight") step(1);
  else if (e.key === "ArrowLeft") step(-1);
  else if (e.key === " ") { e.preventDefault(); closeLb(); }  /* wie Quick Look: dieselbe Taste schließt wieder */
  else if (e.key === "Enter") e.preventDefault();  /* Enter setzt keinen Stern, damit es überall nur "öffnen" heißt */
  else if (e.key === "." || e.key === "s" || e.key === "S") toggleSel(cur);
  else if (e.key === "x" || e.key === "X") toggleRej(cur);
  else if (e.key === "f" || e.key === "F") toggleFin(cur);
  else if (e.key === "t" || e.key === "T") toggleCover(cur);
  else if (e.key === "b" || e.key === "B") backToVis();
  else if ((e.key === "z" || e.key === "Z") && !isWall()) { const o = ["a", "", "d", "q", "h"]; setCrop(o[(o.indexOf(cropMode) + 1) % o.length]); }
  else if ("1234".includes(e.key)) { tab = ["n", "m", "p", "pe"][+e.key - 1]; lbStrip(); }
});
$("exCopy").textContent = L("Befehl kopieren", "Copy command");
$("bLang").textContent = L("English", "Deutsch");
$("bLang").onclick = () => { try { localStorage.setItem("advent24-lang", L("en", "de")); } catch (e) {} location.reload(); };
const openAtStart = readHash(); hashWall(hashW);
if (!D.photos.some(p => p.lk && p.lk[1] > 0)) { $("bLook").hidden = true; F.look = false; }  /* look2.py is optional */
try { if (anchor || openAtStart) history.scrollRestoration = "manual"; } catch (e) {}
$("sSort").value = F.sort; $("sPlace").value = F.place; $("sOri").value = F.ori; $("sSrc").value = F.src;
applyMerge();
applyPlaces();
render(); syncAria();
/* Die Seitenleiste klebt direkt unter dem Kopf, dessen Höhe sich mit Fensterbreite und Personen-Zeile ändert */
new ResizeObserver(() => document.documentElement.style.setProperty("--hdh", $("hd").getBoundingClientRect().height + "px")).observe($("hd"));
new ResizeObserver(() => document.documentElement.style.setProperty("--tabh", $("tabs1").offsetHeight + "px")).observe($("tabs1"));  /* am Handy ist die Auswahl eine Leiste unten, die Fußleiste sitzt darüber */
snapNow = LOCKED ? null : snapOf(toV2(state(), V2)); undoUi();  /* Ausgangsstand für Rückgängig */
$("bUndo").onclick = undo; $("bRedo").onclick = redo;
restoreHooks.push(() => { const f = fromV2(V2); S.roles = isObj(f.roles) ? f.roles : {}; if (isObj(f.rules)) S.rules = f.rules; wFresh(); wallOk = false; });  /* Wandkalender: Rollen, Regeln und Zwischenstände neu lesen */
if (keep.sel.length && P.length && S.kgen !== D.gen) { S.kgen = D.gen; save(); toast(L(keep.sel.length + " Fotos deiner Vorauswahl fehlen in diesem Fotostand. Sie bleiben gespeichert und sind wieder da, wenn du den alten Stand lädst.", keep.sel.length + " shortlisted photos are not in this photo set. They stay saved and come back when you load the old set again.")); }
if (LOCKED) { saveWarned = true; toast(lockedMsg(), 10000, "bad"); }
/* Personen: nach einem neuen build.py-Lauf übertragene Namen melden und speichern; sonst die Beispielfotos (people.sig)
   einmal sichern, damit Namen und Rollen den nächsten Lauf überstehen */
else if (S.carried !== undefined) { save(); if (S.carried || S.lost) toast(L("Die Personen wurden neu berechnet. ", "People were computed again. ") + (S.carried ? L("Namen, Rollen und Zusammenlegungen von " + S.carried + " Personen sind übernommen; prüfe sie unter Personen.", "Names, roles and merges of " + S.carried + " people were carried over; check them under People.") : "") + (S.lost ? L(" " + S.lost + " Personen mit Namen oder Rolle ließen sich nicht sicher zuordnen; vergib sie unter Personen neu.", " " + S.lost + " people with a name or role could not be matched safely; set them again under People.") : ""), 15000); }
else if (V2 && !isMap(objOr(V2.people).sig) && hasPeopleWork()) save();
if (anchor) scrollToFile(anchor);
if (openAtStart && byName.has(openAtStart)) { if (!anchor) scrollToFile(openAtStart); openLb(byName.get(openAtStart)); }
else hashShow(hashW);
/* Adresse von Hand geändert (oder Lesezeichen im selben Tab): Filter, Wandseite, Großansicht und Durchblättern übernehmen */
window.addEventListener("hashchange", () => {
  const b = readHash(); hashWall(hashW);
  $("sSort").value = F.sort; $("sPlace").value = F.place; $("sOri").value = F.ori; $("sSrc").value = F.src;
  render(); syncAria();
  if (b && byName.has(b)) { if (!cur || cur.f !== b) openLb(byName.get(b)); } else if (cur) closeLb();
  if (!cur) { hashShow(hashW); if (anchor) scrollToFile(anchor); }
});

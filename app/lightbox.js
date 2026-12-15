"use strict";
/* Großansicht und Zuschnitt */
/* ---------- Detailansicht ---------- */
function related(p) {
  if (tab === "n") { const s = new Set(); P.forEach(q => { if (q.g === p.g) s.add(q.i); }); for (let i = Math.max(0, p.i - 8); i <= Math.min(P.length - 1, p.i + 8); i++) s.add(i); return [...s].sort((a, b) => a - b).map(i => P[i]); }
  if (tab === "m") return P.filter(q => q.m === p.m);
  if (tab === "p") return p.ep < 0 ? [] : P.filter(q => q.ep === p.ep);
  return p.pe.length ? P.filter(q => q.pe.some(x => p.pe.includes(x))) : [];
}
function lbInfo() {
  const p = cur, parts = ["<b>" + esc(fmt(p)) + "</b>"];
  if (p.ep >= 0) parts.push(L("Ort: ", "Place: ") + esc(plabel(p.ep)));
  parts.push((isQuer(p) ? L("Querformat", "Landscape") : L("Hochformat", "Portrait")) + " " + p.w + "×" + p.h);
  parts.push(L("Qualität ", "Quality ") + p.s + "/100");
  if (gsz[p.g] > 1) parts.push(L("Serie mit " + gsz[p.g] + " Bildern", "Burst of " + gsz[p.g] + " photos"));
  if (p.lk[1] > 0) parts.push("👁 " + p.lk[0] + L(" von ", " of ") + p.lk[1] + L(" schauen zur Kamera", " look at the camera") + (p.ec > 0 ? ', <span style="color:var(--bad)">' + p.ec + L(" mit Augen zu", " with eyes closed") + "</span>" : ""));
  if (p.pe.length) parts.push(p.pe.map(pname).map(esc).join(", "));
  const fl = p.fl.map(f => LBL[f]).concat(rej.has(p.f) ? [L("abgelehnt", "rejected")] : []); if (fl.length) parts.push('<span style="color:var(--bad)">' + fl.join(", ") + "</span>");
  if (EXTRA.length) parts.push(L("Quelle: ", "Source: ") + esc(srcName(srcOf(p))));
  if (p.mine) parts.push(L("Original: ", "Original: ") + esc(p.mine));
  parts.push(esc(p.f));
  { const inVis = vis.includes(p), list = inVis ? vis : P; parts.unshift('<b>' + L("Bild ", "Photo ") + (list.indexOf(p) + 1) + L(" von ", " of ") + list.length + "</b> " + (inVis ? L("in der Galerie-Ansicht", "in the gallery view") : L("(nicht in der Galerie-Ansicht. Die Pfeile blättern nach Zeit durch alle Bilder)", "(not in the gallery view. The arrows go through all photos by time)"))); }
  $("lbinfo").innerHTML = parts.join(" · ");
  const isSel = sel.has(p.f), isFin = fin.has(p.f), isCov = cover === p.f, isRej = rej.has(p.f), bd = $("lbbadge");
  $("lSel").textContent = isSel ? L("Aus Vorauswahl entfernen", "Remove from shortlist") : L("☆ In die Vorauswahl", "☆ Add to shortlist"); $("lSel").className = isSel ? "" : "pri";
  $("lFin").textContent = isFin ? L("Türchen entfernen", "Remove door") : L("Zum Türchen machen", "Make it a door"); $("lFin").className = isSel && !isFin ? "pri" : "";
  const ld = $("lDoor"); ld.hidden = !door.has(p.f);
  if (!ld.hidden) { const pn = S.pin[p.f] || 0; ld.title = L("Türchennummer festlegen", "Set the door number"); ld.innerHTML = '<option value="0">' + (pn ? L("Nach Datum einordnen", "Place by date") : L("Nr. " + door.get(p.f) + " (nach Datum)", "No. " + door.get(p.f) + " (by date)")) + "</option>" + Array.from({length: MAX}, (_, k) => '<option value="' + (k + 1) + '"' + (pn === k + 1 ? " selected" : "") + ">" + L("Nr. ", "No. ") + (k + 1) + L(" festlegen", " fixed") + "</option>").join(""); }
  $("lCov").textContent = isCov ? L("Titelbild aufheben", "Remove cover") : L("Als Titelbild", "Use as cover");
  $("lRej").textContent = isRej ? L("Ablehnung aufheben", "Undo reject") : L("✕ Ablehnen", "✕ Reject");
  if (isWall()) {
    const at = wallWhere(p.f), a = advLabel(p);
    const t = edTarget(), here = t && at && at.m === t.m && at.k === t.k;
    $("lFin").textContent = t && !here ? L("In Rahmen " + (t.k + 1) + " von " + pageName(t.m) + " legen", "Put in frame " + (t.k + 1) + " of " + pageName(t.m)) : at ? L("Von " + pageName(at.m) + " nehmen", "Remove from " + pageName(at.m)) : L("Auf " + pageName(photoMonth(p)) + " legen", "Put on " + pageName(photoMonth(p)));
    $("lFin").className = isSel && (!at || (t && !here)) ? "pri" : ""; ld.hidden = true; $("lCrop").parentNode.hidden = true;
    $("lCov").textContent = at && at.m === 0 ? L("Von der Titelseite nehmen", "Remove from the cover page") : L("Auf die Titelseite", "Put on the cover page");
    const lp = $("lPage"); lp.hidden = false; lp.innerHTML = '<option value="">' + L("Andere Seite …", "Other page …") + "</option>" + [...Array(13).keys()].map(m => '<option value="' + m + '">' + esc(pageName(m)) + "</option>").join("");
    if (a) parts.push('<span style="color:var(--ac)">' + L("Im Adventkalender: ", "In the Advent calendar: ") + esc(a.replace("Advent ", "")) + "</span>"), $("lbinfo").innerHTML = parts.join(" · ");
  } else { $("lPage").hidden = true; $("lCrop").parentNode.hidden = false; }
  const onPage = isWall() && !!wallWhere(p.f), marked = isWall() ? onPage : isFin;
  $("lbimgw").className = marked ? "fin" : isRej ? "rej" : "";
  bd.hidden = !(isSel || isRej); bd.className = isRej ? "no" : marked ? "fin" : "";
  if (isWall()) { const at = wallWhere(p.f); bd.textContent = isRej ? L("✕ Abgelehnt", "✕ Rejected") : at ? "★ " + pageName(at.m) : L("★ Vorauswahl", "★ Shortlist"); }
  else bd.textContent = isRej ? L("✕ Abgelehnt", "✕ Rejected") : (isFin ? (door.has(p.f) ? L("★ Türchen ", "★ Door ") + door.get(p.f) : L("★ Finale (" + (fin.size - MAX) + " zu viel)", "★ Final round (" + (fin.size - MAX) + " too many)")) : L("★ Vorauswahl", "★ Shortlist")) + (isCov ? L(" · Titelbild", " · cover") : "");
  drawCrop();
  $("lBack").hidden = !(lastVis && !vis.includes(p));
  if (lastVis && !vis.includes(p)) $("lBack").textContent = L("↩ Zurück zur Galerie-Ansicht (Bild ", "↩ Back to the gallery view (photo ") + (vis.indexOf(lastVis) + 1) + ")";
}
/* The strip stays put while the current photo is in it: a click or an arrow key inside it only moves the frame, and the strip
   scrolls only as far as needed to keep that photo in view. It is rebuilt around the photo for another tab or a photo outside it. */
let stripList = null, stripTab = "";
function lbStrip() {
  const st = $("strip");
  if (stripList && stripTab === tab && stripList.includes(cur)) {
    const y = st.scrollTop; st.innerHTML = stripList.map(q => tile(q, q === cur ? "cur" : "")).join(""); st.scrollTop = y;
    const c = st.querySelector(".cur"); if (c) { const a = c.getBoundingClientRect(), b = st.getBoundingClientRect(); if (a.top < b.top) st.scrollTop -= b.top - a.top + 6; else if (a.bottom > b.bottom) st.scrollTop += a.bottom - b.bottom + 6; }
    return;
  }
  const CAP = 300; let r = related(cur); const total = r.length;
  if (r.length > CAP) { const k = r.findIndex(q => q.i >= cur.i), a = Math.max(0, Math.min(k - CAP / 2, r.length - CAP)); r = r.slice(a, a + CAP); }
  const note = {n: L("Gleiche Serie und die Bilder direkt davor und danach.", "Same burst and the photos right before and after."), m: L("Bilder vom selben Zeitpunkt (Pausen unter 2 Stunden).", "Photos from the same moment (gaps under 2 hours)."), p: cur.p < 0 ? L("Dieses Bild hat keine GPS-Daten.", "This photo has no GPS data.") : L("Bilder vom selben Ort: ", "Photos from the same place: ") + D.places[cur.p].n + ".", pe: cur.pe.length ? L("Bilder mit denselben Personen.", "Photos with the same people.") : L("Keine bekannte Person auf diesem Bild.", "No known person in this photo.")}[tab];
  $("stripinfo").textContent = note + " " + total + L(" Bilder", " photos") + (total > r.length ? " (" + r.length + L(" angezeigt)", " shown)") : "") + L(", einschließlich der aussortierten Bilder.", ", including sorted-out ones.");
  stripList = r; stripTab = tab; st.innerHTML = r.map(q => tile(q, q === cur ? "cur" : "")).join("");
  document.querySelectorAll("#tabs button").forEach(b => { b.className = b.dataset.tab === tab ? "on" : ""; b.setAttribute("aria-pressed", b.dataset.tab === tab); });
  const c = st.querySelector(".cur"); if (c) { const a = c.getBoundingClientRect(), b = st.getBoundingClientRect(); st.scrollTop += a.top - b.top - (b.height - a.height) / 2; }  /* scroll the strip only, not the page */
}
/* ---------- Zuschnitt-Vorschau. Maße aus dem BIPA/CEWE-Projekt "Adventskalender mit Türchenbildern & kinder, Querformat" abgelesen:
   Titel 30,5 x 21 cm, 6 x 4 quadratische Türchen (je ca. 4 cm). Hochformat-Raster ist nur gedreht geschätzt. Zuschnitt ist mittig; im Editor lässt er sich verschieben. ---------- */
const CROPS = {d: {a: 1}, q: {a: 30.5 / 21, nx: 6, ny: 4, x0: .031, sx: .1612, w: .130, y0: .052, sy: .2343, h: .191}, h: {a: 21 / 30.5, nx: 4, ny: 6, x0: .052, sx: .2343, w: .191, y0: .031, sy: .1612, h: .130}};
let cropMode = CROPS[S.crop] || S.crop === "" ? S.crop : "a";  /* a = square for doors, grid for the cover */
const effCrop = p => isWall() ? "" : cropMode !== "a" ? cropMode : cover === p.f ? (isQuer(p) ? "q" : "h") : fin.has(p.f) ? "d" : "";
function drawCrop() {
  const el = $("crop"), c = cur && CROPS[effCrop(cur)], img = $("lbimg");
  if (!c || !cur || !img.clientWidth) { el.hidden = true; return; }
  const W = img.clientWidth, H = img.clientHeight, wr = $("lbimgw").getBoundingClientRect(), ir = img.getBoundingClientRect();
  let w = W, h = W / c.a; if (h > H) { h = H; w = H * c.a; }
  const k = effCrop(cur), pos = cpGet(cur, k); cropGeo = {W, H, w, h};
  el.style.left = (ir.left - wr.left + (W - w) * pos[0]) + "px"; el.style.top = (ir.top - wr.top + (H - h) * pos[1]) + "px";
  const ok = cropKeyOk(cur, k); el.style.cursor = ok ? "" : "default";
  el.title = ok ? L("Ziehen verschiebt den Zuschnitt, Doppelklick setzt ihn in die Mitte zurück.", "Drag to move the crop, double-click to centre it again.") : L("Dieses Format passt nicht zum Foto und wird nicht exportiert, deshalb lässt es sich nicht verschieben.", "This format does not fit the photo and is not exported, so it cannot be moved."); el.style.width = w + "px"; el.style.height = h + "px";
  let g = "";
  if (c.nx) for (let j = 0; j < c.ny; j++) for (let i = 0; i < c.nx; i++) g += '<i style="left:' + (c.x0 + i * c.sx) * 100 + "%;top:" + (c.y0 + j * c.sy) * 100 + "%;width:" + c.w * 100 + "%;height:" + c.h * 100 + '%"></i>';
  el.innerHTML = g; el.hidden = false;
}
/* Verschobener Zuschnitt: pro Foto und Format (d Türchen, q/h Titelbild) die Lage im Bild, 0 = links/oben, 0,5 = Mitte,
   1 = rechts/unten. Nur eine Vorgabe: export.py schneidet nichts, es schreibt die Werte nach calendar-photos/crops.json. */
let cropGeo = null, drag = null;
const cpGet = (p, k) => (S.cp[p.f] || {})[k] || [.5, .5];
const clamp01 = v => Math.max(0, Math.min(1, v));
/* nur in Formaten ziehen, die der Export liest: Türchen (d) immer, Titelbild nur im Format des Fotos (q quer, h hoch) */
const cropKeyOk = (p, k) => k === "d" || k === (isQuer(p) ? "q" : "h");
$("crop").addEventListener("pointerdown", e => { if (!cur || isWall() || !cropGeo || !cropKeyOk(cur, effCrop(cur))) return; drag = {x: e.clientX, y: e.clientY, k: effCrop(cur), p0: cpGet(cur, effCrop(cur))}; $("crop").setPointerCapture(e.pointerId); e.preventDefault(); });
$("crop").addEventListener("pointermove", e => {
  if (!drag || !cur) return; const g = cropGeo, fw = g.W - g.w, fh = g.H - g.h;
  const pos = [fw > 1 ? clamp01(drag.p0[0] + (e.clientX - drag.x) / fw) : .5, fh > 1 ? clamp01(drag.p0[1] + (e.clientY - drag.y) / fh) : .5];
  (S.cp[cur.f] = S.cp[cur.f] || {})[drag.k] = pos.map(v => Math.round(v * 1000) / 1000); drawCrop();
});
const endDrag = () => { if (drag) { drag = null; save(); } };
$("crop").addEventListener("pointerup", endDrag); $("crop").addEventListener("pointercancel", endDrag);
$("crop").addEventListener("dblclick", () => { if (!cur || isWall() || !S.cp[cur.f]) return; delete S.cp[cur.f][effCrop(cur)]; if (!Object.keys(S.cp[cur.f]).length) delete S.cp[cur.f]; save(); drawCrop(); });
function setCrop(m) { cropMode = m; S.crop = m; $("lCrop").value = m; save(); drawCrop(); }
let lastVis = null;
function backToVis() { if (cur && lastVis && !vis.includes(cur)) openLb(lastVis); }
function openLb(p) { cur = p; if (vis.includes(p)) lastVis = p; seen.add(p.f); lastSeen = p.f; save(); $("lb").hidden = false; $("lbimg").src = url("prev", p); lbInfo(); lbStrip(); writeHash(); }
/* Beim Schließen zur zuletzt angesehenen Stelle: das Bild selbst, oder, wenn es nicht (mehr) in der Galerie steht
   (aussortiert, schon gesehen, aus dem Streifen rechts geöffnet), das zeitlich nächste Bild der Galerie */
function nearestVis(p) { let best = null, d = Infinity; vis.forEach(q => { const x = Math.abs(q.t - p.t) * 1e6 + Math.abs(q.i - p.i); if (x < d) { d = x; best = q; } }); return best; }
function closeLb() {
  const last = cur; $("lb").hidden = true; cur = null; lastVis = null; stripList = null; $("lbimg").removeAttribute("src"); render();
  if (!last) return;
  const near = vis.includes(last) ? last : nearestVis(last);
  if (near) { gc = near; anchor = near.f; markGc(true); scrollToFile(near.f, true); writeHash(); }
}
function step(d) { if (!cur) return; let list = vis.includes(cur) ? vis : P; const k = list.indexOf(cur) + d; if (k >= 0 && k < list.length) openLb(list[k]); }

"use strict";
/* Galerie: Filter, Kacheln, Kopf, Auswahl, URL-Anker, Tastatur-Markierung */
function match(p) {
  if (F.noadv && (fin.has(p.f) || cover === p.f)) return false;
  if (F.onlyadv && !(fin.has(p.f) || cover === p.f)) return false;
  if (F.month && ym(p) !== F.month) return false;
  if (F.place !== "" && (F.place === "x" ? !p.eo : p.eo || p.ep !== +F.place)) return false;
  if (F.person !== "" && !p.pe.includes(+F.person)) return false;
  if (F.look && !allLook(p)) return false;
  if (F.ori && isQuer(p) !== (F.ori === "q")) return false;
  if (F.src === "wa") { if (!p.fl.includes("vonmir")) return false; }
  else if (F.src && srcOf(p) !== F.src.slice(2)) return false;
  if (F.fin) return fin.has(p.f) || p.f === cover;
  if (F.unseen && seen.has(p.f) && !F.only) return false;
  if (F.nope && hasFace(p)) return false;
  if (F.only) return sel.has(p.f);
  if (sel.has(p.f)) return true;
  if (!F.out && isOut(p) && F.src !== "wa") return false;
  if (!F.rej && rej.has(p.f)) return false;
  return true;
}
function tile(p, extra) {
  const wa = isWall() ? wallWhere(p.f) : null, onFin = isWall() ? !!wa : fin.has(p.f);
  const c = ["t"]; if (sel.has(p.f)) c.push("sel"); if (onFin) c.push("fin"); if (rej.has(p.f)) c.push("rej"); else if (isOut(p)) c.push("out"); if (extra) c.push(extra);
  if (seen.has(p.f)) c.push("seen"); if (extra === undefined && p.f === lastSeen) c.push("last");
  let b = "";
  if (isWall()) { const a = advLabel(p); if (a) b += '<span class="adv">' + esc(a) + '</span>'; }
  else if (p.f === cover) b += '<span class="cv">' + L("Titelbild", "Cover") + '</span>';
  { const y = otherYear(p); if (y) b += '<span class="yr" title="' + L("Aufgenommen ", "Taken in ") + y + '">' + y + "</span>"; }
  if (gsz[p.g] > 1) b += "<span>⧉ " + gsz[p.g] + "</span>";
  if (p.lk[1] > 0) b += "<span" + (allLook(p) ? ' style="color:#9be3b9"' : "") + ' title="' + p.lk[0] + L(" von ", " of ") + p.lk[1] + L(" schauen zur Kamera", " look at the camera") + '">👁 ' + p.lk[0] + "/" + p.lk[1] + "</span>";
  if (p.ec > 0) b += '<span class="r" title="' + L("Gesichter mit geschlossenen Augen", "Faces with closed eyes") + '">' + L("Augen zu ", "Eyes closed ") + p.ec + "</span>";
  p.fl.forEach(f => { if (BAD.includes(f)) b += '<span class="r">' + LBL[f] + "</span>"; });
  if (rej.has(p.f)) b += '<span class="r">' + L("abgelehnt", "rejected") + '</span>';
  return '<div class="' + c.join(" ") + '" data-i="' + p.i + '" title="' + esc(fmt(p)) + L(" · Qualität ", " · quality ") + p.s + '"><img loading="lazy" src="' + url("thumbs", p) + '"' + (extra === undefined ? ' srcset="' + tileSrcset(p) + '" sizes="' + tileW + 'px"' : "") + ' alt=""><div class="star" data-star="1" title="' + (sel.has(p.f) ? L("In der Vorauswahl, anklicken zum Entfernen", "On the shortlist, click to remove") : L("In die Vorauswahl", "Add to the shortlist")) + '">' + "★" + '</div><div class="door' + (isWall() ? " cal" + (wa ? "" : " off") : "") + '" data-door="1" title="' + (isWall() ? (wa ? L("Auf der Seite ", "On the page ") + pageName(wa.m) + L(", anklicken zum Herunternehmen", ", click to remove") : L("Auf die Seite ", "Put on the page ") + pageName(photoMonth(p)) + L(" legen", "")) : fin.has(p.f) ? (door.has(p.f) ? L("Türchen ", "Door ") + door.get(p.f) : L("Im Finale", "In the final round")) + L(", anklicken, um das Türchen zu entfernen", ", click to remove the door") : L("Zum Türchen machen", "Make it a door")) + '">' + (isWall() ? (wa ? pageShort(wa.m) : "+") : fin.has(p.f) ? door.get(p.f) || "✓" : "+") + '</div><div class="bd">' + b + "</div></div>";
}
function render() {
  calcDoors();
  document.body.classList.toggle("wpage", isWall() && F.fin);  /* Seiten-Editor: Monats-, Personen- und Ortszeilen filtern dort nichts, sie weichen dem Kalenderblatt */
  if (isWall() && F.fin) { $("main").innerHTML = renderPages(); $("first").hidden = true; gc = null; showTileStep(); head(); return; }  /* renderPages setzt vis: die Vorschläge des gewählten Rahmens */
  vis = P.filter(match);
  if (F.sort === "s") vis.sort((a, b) => b.s - a.s || a.t - b.t);
  else if (F.sort === "r") { const sc = new Map(vis.map(p => [p, rankScore(p)])); vis.sort((a, b) => sc.get(b) - sc.get(a) || a.t - b.t); }
  /* In der Türchen-Ansicht steht das Titelbild immer ganz oben, auch wenn ein Filter (Monat, Ort, Format …) es sonst ausblenden würde */
  const cov = F.fin && cover ? byName.get(cover) : null;
  if (cov) vis = vis.filter(p => p !== cov);
  let h = "";
  const byDoor = F.fin && door.size > 0 && fin.size <= MAX;  /* Türchen-Ansicht: Reihenfolge wie im Kalender, Tauschen verschiebt die Bilder sichtbar */
  if (byDoor) {  /* das Titelbild kann zugleich ein Türchen sein: dann steht es oben und im Raster */
    vis.sort((a, b) => (door.get(a.f) || 99) - (door.get(b.f) || 99));
    const grid = cov && door.has(cov.f) ? vis.concat(cov).sort((a, b) => door.get(a.f) - door.get(b.f)) : vis;
    h = "<h2>" + L("Türchen", "Doors") + '<span class="n">' + grid.length + L(" von ", " of ") + MAX + "</span></h2><div class='grid'>" + grid.map(p => tile(p)).join("") + "</div>";
  }
  else if (F.sort === "t") {
    let k = ""; const nm = {}; vis.forEach(p => { const m = ym(p); nm[m] = (nm[m] || 0) + 1; });
    vis.forEach(p => { const m = ym(p); if (m !== k) { h += (k ? "</div>" : "") + "<h2>" + moName(m) + '<span class="n">' + nm[m] + (nm[m] === 1 ? L(" Bild", " photo") : L(" Bilder", " photos")) + '</span><span class="hs" data-hs="' + m + '"></span></h2><div class=\'grid\'>'; k = m; } h += tile(p); });
    if (k) h += "</div>";
  } else h = '<h2>' + (F.sort === "r" ? L("Empfohlen", "Recommended") : L("Nach Qualität", "By quality")) + '<span class="n">' + vis.length + (vis.length === 1 ? L(" Bild", " photo") : L(" Bilder", " photos")) + "</span></h2><div class='grid'>" + vis.map(p => tile(p)).join("") + "</div>";
  if (byDoor && door.size > 1 && !isWall()) h = '<p class="hint" id="swaphint">' + L("Die Türchen stehen in Kalender-Reihenfolge. Zieh ein Türchen auf ein anderes, dann tauschen die beiden ihre Plätze. Ohne Tausch gilt das Datum.", "The doors are in calendar order. Drag a door onto another to swap their places. Without a swap, the date decides.") + (Object.keys(S.pin).length ? ' <button id="unpin">' + L("Wieder nach Datum ordnen", "Order by date again") + "</button>" : "") + "</p>" + h;
  if (cov) { h = "<h2>" + L("Titelbild", "Cover") + "</h2><div class='grid'>" + tile(cov) + "</div>" + h; vis.unshift(cov); }
  $("main").innerHTML = h || "<p class='hint'>" + (!D.photos.length ? (window.DATA
    ? L("Keine Bilder gefunden. Prüfe PHOTOS und START und starte process.py, arc.py und build.py noch einmal (siehe README).", "No photos found. Check PHOTOS and START, then run process.py, arc.py and build.py again (see README).")
    : L("Noch keine Daten. Starte zuerst process.py, arc.py und build.py (siehe README) und lade die Seite dann neu.", "No data yet. Run process.py, arc.py and build.py first (see README), then reload this page."))
    : L("Keine Bilder für diesen Filter.", "No photos for this filter.")) + "</p>";
  if (F.fin && door.size) document.querySelectorAll("#main .t.fin").forEach(el => { el.draggable = true; el.title += L(" · Auf ein anderes Türchen ziehen, um die Nummern zu tauschen", " · Drag onto another door to swap the numbers"); });
  $("first").hidden = fin.size > 0 || !D.photos.length || isWall();
  markGc();
  showTileStep(); fitTiles();
  head();
}
/* Einzeilige Chip-Zeilen: Inhalt ersetzen, ohne die Scroll-Position zu verlieren */
function setRow(id, html) { const el = $(id), x = el.scrollLeft; el.innerHTML = html; el.scrollLeft = x; }
/* Einzeilige Zeilen: seitlich wischen oder scrollen. Passt nicht alles hinein, bleibt rechts der Knopf "Alle" stehen (Liste mit Suche). */
function openMore(id, btn) {
  const mp = $("mp");
  mp.dataset.row = id; $("mpq").value = ""; fillMore();
  const r = btn.getBoundingClientRect();
  mp.style.top = (r.bottom + 6) + "px"; mp.style.right = "auto"; mp.style.left = Math.max(8, Math.min(r.left, innerWidth - 374)) + "px"; mp.hidden = false; $("mpq").focus();
}
function fillMore() {
  const q = $("mpq").value.trim().toLowerCase();
  $("mplist").innerHTML = [...$($("mp").dataset.row).querySelectorAll(".chip")].filter(c => !q || c.textContent.toLowerCase().includes(q)).map(c => c.outerHTML).join("") || '<span class="hint">' + L("Nichts gefunden.", "Nothing found.") + "</span>";
}
function head() {
  calcDoors();
  if (isWall()) document.querySelectorAll(".t .door").forEach(el => { const p = P[+el.parentNode.dataset.i], at = wallWhere(p.f); el.textContent = at ? pageShort(at.m) : "+"; el.classList.remove("pin"); el.classList.add("cal"); el.classList.toggle("off", !at); el.parentNode.classList.toggle("fin", !!at); });
  else document.querySelectorAll(".t.sel .door").forEach(el => { const p = P[+el.parentNode.dataset.i]; el.textContent = door.has(p.f) ? door.get(p.f) : fin.has(p.f) ? "✓" : "+"; el.classList.toggle("pin", !!S.pin[p.f]); if (S.pin[p.f] && !el.title.includes("·")) el.title = L("Nummer festgelegt · ", "Number fixed · ") + el.title; });
  const n = fin.size, viewAll = !F.only && !F.fin;
  $("h1").textContent = isWall() ? L("Wandkalender ", "Wall calendar ") + WALL_YEAR : L("Adventkalender", "Advent calendar"); $("sProj").value = ACTIVE;
  $("bFin").firstElementChild.textContent = isWall() ? L("Seiten", "Pages") : L("Türchen", "Doors"); $("bNoAdv").hidden = $("bOnlyAdv").hidden = !isWall();
  $("nAll").textContent = viewAll ? vis.length : ""; $("nPre").textContent = sel.size; if (isWall()) { const w = wp(), np = w ? w.pages.reduce((a, pg) => a + pg.slots.slice(0, pg.n).filter(Boolean).length, 0) : 0, nt = w ? w.pages.reduce((a, pg) => a + pg.n, 0) : 0; $("nFin").textContent = np + "/" + nt; } else $("nFin").textContent = n + "/" + MAX + (n > MAX ? L(" · " + (n - MAX) + " zu viel", " · " + (n - MAX) + " too many") : "") + (cover ? L(" +Titel", " +cover") : ""); $("nFin").className = n > MAX ? "over" : "";
  $("bAll").className = viewAll ? "on" : ""; $("bFin").title = L("Nur die " + MAX + " Türchen und das Titelbild zeigen. Titelbild: " + (cover ? "gewählt" : "fehlt noch"), "Show only the " + MAX + " doors and the cover. Cover: " + (cover ? "chosen" : "missing"));
  const per = {}, pre = {}; fin.forEach(f => { const k = ym(byName.get(f)); per[k] = (per[k] || 0) + 1; }); sel.forEach(f => { const k = ym(byName.get(f)); pre[k] = (pre[k] || 0) + 1; });
  const wpg = isWall() ? wp() : null, wpUsed = m => wpg.pages[m].slots.slice(0, wpg.pages[m].n).filter(Boolean).length;
  $("months").innerHTML = '<button class="mo' + (F.month === "" ? " on" : "") + '" data-m="">' + L("Alle<small>Monate</small>", "All<small>months</small>") + '</button>' +
    months.map(k => '<button class="mo' + (F.month === k ? " on" : "") + '" data-m="' + k + '" title="' + (wpg ? wpUsed(+k.slice(5)) + L(" von ", " of ") + wpg.pages[+k.slice(5)].n + L(" Fotos auf ", " photos on ") + pageName(+k.slice(5)) + ", " : (per[k] || 0) + L(" Türchen, ", " doors, ")) + (pre[k] || 0) + L(" in der Vorauswahl", " on the shortlist") + '">' + (wpg ? '<b class="' + (wpUsed(+k.slice(5)) >= wpg.pages[+k.slice(5)].n ? "full" : "") + '"><i class="cal"></i>' + wpUsed(+k.slice(5)) + "/" + wpg.pages[+k.slice(5)].n + "</b>" : '<b class="' + ((per[k] || 0) >= 2 ? "full" : "") + '"><i class="dr"></i>' + (per[k] || 0) + '</b>') + '<span class="st">★ ' + (pre[k] || 0) + "</span><small>" + moName(k) + "</small></button>").join("");
  setRow("persons", D.persons.length ? '<span class="hint">' + L("Personen:", "People:") + '</span>' + '<button class="chip nope' + (F.nope ? " on" : "") + '" data-nope="1" title="' + L("Nur Bilder, auf denen kein Gesicht erkannt wurde", "Only photos where no face was found") + '"><span>' + L("Ohne Gesichter", "No faces") + "</span><i>" + P.filter(p => !hasFace(p) && (F.out || sel.has(p.f) || !isOut(p))).length + "</i></button>" + EP.filter(q => !S.hide.includes(q.id)).map(q => '<button class="chip' + (F.person === String(q.id) ? " on" : "") + '" data-p="' + q.id + '"><img src="faces/p' + q.id + '_0.jpg" alt=""><span>' + esc(pname(q.id)) + "</span><i>" + q.c + "</i></button>").join("") : "");
  $("pvBtn").parentNode.hidden = !D.persons.length;
  const shown = EPL.filter(e => !e.other);
  setRow("places", EPL.length > 1 ? '<span class="hint">' + L("Orte:", "Places:") + '</span>' + shown.map(e => '<button class="chip' + (F.place === String(e.id) ? " on" : "") + '" data-o="' + e.id + '">' + (e.best ? '<img loading="lazy" src="' + url("thumbs", e.best) + '" alt="">' : "") + "<span>" + esc(plabel(e.id)) + "</span><i>" + e.c + "</i></button>").join("") +
    (OTHER.length ? '<button class="chip nope' + (F.place === "x" ? " on" : "") + '" data-o="x" title="' + OTHER.length + L(" Orte mit weniger als ", " places with fewer than ") + OTHER_MIN + L(" Bildern", " photos") + '"><span>' + L("Sonstige", "Other") + "</span><i>" + OTHER.reduce((a, e) => a + e.c, 0) + "</i></button>" : "") : "");
  $("plBtn").parentNode.hidden = EPL.length < 2;
  document.querySelectorAll("[data-hs]").forEach(el => { const c = per[el.dataset.hs] || 0, v = pre[el.dataset.hs] || 0; if (wpg) { const m = +el.dataset.hs.slice(5); el.textContent = v + L(" ★ Vorauswahl · ", " ★ shortlist · ") + wpUsed(m) + L(" von ", " of ") + wpg.pages[m].n + L(" auf der Seite", " on the page"); } else el.textContent = v || c ? v + L(" ★ Vorauswahl · ", " ★ shortlist · ") + nDoors(c) : ""; });
  const act = [];
  if (F.place !== "") act.push(["place", L("Ort: ", "Place: ") + plabel(F.place === "x" ? "x" : +F.place)]);
  if (F.ori) act.push(["ori", F.ori === "q" ? L("Querformat", "Landscape") : L("Hochformat", "Portrait")]);
  if (F.src) act.push(["src", L("Quelle: ", "Source: ") + srcLabel(F.src)]);
  if (F.look) act.push(["look", L("Blick zur Kamera", "Looking at the camera")]);
  if (F.unseen) act.push(["unseen", L("Nur ungesehene", "Unseen only")]);
  if (F.nope) act.push(["nope", L("Ohne Gesichter", "No faces")]);
  if (F.person !== "") act.push(["person", L("Person: ", "Person: ") + pname(+F.person)]);
  if (F.out) act.push(["out", L("mit Aussortierten", "with sorted-out photos")]);
  if (F.rej) act.push(["rej", L("mit Abgelehnten", "with rejected")]);
  if (F.sort === "s") act.push(["sort", L("nach Qualität", "by quality")]);
  if (F.sort === "r") act.push(["sort", L("empfohlen", "recommended")]);
  if (F.noadv) act.push(["noadv", L("nicht im Adventkalender", "not in the Advent calendar")]);
  if (F.onlyadv) act.push(["onlyadv", L("nur Adventkalender", "Advent calendar only")]);
  $("active").innerHTML = act.map(a => '<button class="af" data-af="' + a[0] + '" title="' + L("Filter entfernen", "Remove filter") + '">' + esc(a[1]) + " ✕</button>").join("");
  const nf = act.filter(a => ["place", "ori", "src", "look", "unseen", "nope", "noadv", "onlyadv"].includes(a[0])).length;
  $("bFilter").textContent = "Filter" + (nf ? " (" + nf + ")" : "") + " ▾"; $("bFilter").className = nf ? "on" : "";
  $("sPlace").value = F.place; $("sOri").value = F.ori; $("sSrc").value = F.src; $("sSort").value = F.sort;
  const cand = P.filter(p => !isOut(p)).length;
  /* Fußleiste: nur das Wichtigste, der Rest steht im Tooltip */
  const sx = L(P.length + " Bilder · " + cand + " Kandidaten · " + (P.length - cand) + " automatisch aussortiert · Stand " + (D.gen || ""), P.length + " photos · " + cand + " candidates · " + (P.length - cand) + " sorted out automatically · data from " + (D.gen || ""));
  $("stat").innerHTML = '<span class="st">' + esc(L(vis.length + (vis.length === 1 ? " Bild angezeigt" : " Bilder angezeigt") + (seen.size ? " · " + seen.size + " gesehen" : ""), vis.length + (vis.length === 1 ? " photo shown" : " photos shown") + (seen.size ? " · " + seen.size + " seen" : ""))) + '<span class="sx"> · ' + esc(sx) + "</span></span>" +
    (seen.size ? '<u data-resetseen="1">' + L("(zurücksetzen)", "(reset)") + "</u>" : "");
  $("stat").title = sx + L(" · Antippen zeigt alles", " · tap to show all");
  writeHash();
  $("bNoAdv").className = F.noadv ? "on" : ""; $("bOnlyAdv").className = F.onlyadv ? "on" : ""; $("bOnly").className = F.only ? "on" : ""; $("bOut").className = F.out ? "on" : ""; $("bRej").className = F.rej ? "on" : ""; $("bFin").className = F.fin ? "on" : ""; $("bLook").className = F.look ? "on" : ""; $("bNew").className = F.unseen ? "on" : ""; $("bNoPe").className = F.nope ? "on" : "";
  if (isWall()) { $("nFin").className = ""; $("bFin").title = L("Die Seiten des Wandkalenders zeigen", "Show the pages of the wall calendar"); }
}
function refreshTiles(p) {
  document.querySelectorAll('.t[data-i="' + p.i + '"]').forEach(el => {
    el.classList.toggle("sel", sel.has(p.f)); el.classList.toggle("fin", isWall() ? !!wallWhere(p.f) : fin.has(p.f)); el.classList.toggle("rej", rej.has(p.f));
    const s = el.querySelector(".star"); if (s) s.textContent = "★";
  });
}
function changed(p) { save(); calcDoors(); if (F.fin && !cur) render(); else refreshTiles(p); head(); if (cur) lbInfo(); if (!$("ex").hidden) openEx(); }
function lostRole(p) { const t = [fin.has(p.f) ? L("aus den Türchen", "from the doors") : "", cover === p.f ? L("als Titelbild", "from the cover") : ""].filter(Boolean); if (t.length) toast(L("Auch ", "Also removed ") + t.join(L(" und ", " and ")) + L(" entfernt.", ".")); }
function toggleSel(p) { if (sel.has(p.f)) { if (adventGuard(p)) return; lostRole(p); sel.delete(p.f); fin.delete(p.f); delete S.pin[p.f]; if (cover === p.f) cover = ""; } else { sel.add(p.f); rej.delete(p.f); } changed(p); }
function toggleFin(p) {
  if (isWall()) { wallToggle(p); return; }
  if (fin.has(p.f)) { fin.delete(p.f); delete S.pin[p.f]; }
  else { fin.add(p.f); sel.add(p.f); rej.delete(p.f); if (fin.size === MAX + 1) toast(L("Mehr als " + MAX + " im Finale. Das geht, die Türchennummern kommen, sobald du wieder auf " + MAX + " gekürzt hast.", "More than " + MAX + " in the final round. That is fine; the door numbers return once you are back at " + MAX + ".")); }
  changed(p);
}
function toggleCover(p) { if (isWall()) { wallToggle(p, 0); return; } if (cover === p.f) cover = ""; else { if (cover) toast(L("Das bisherige Titelbild ist ersetzt.", "The previous cover is replaced.")); cover = p.f; sel.add(p.f); rej.delete(p.f); } changed(p); if (cur) lbStrip(); else render(); }
function toggleRej(p) { if (rej.has(p.f)) rej.delete(p.f); else { if (adventGuard(p)) return; lostRole(p); rej.add(p.f); sel.delete(p.f); fin.delete(p.f); delete S.pin[p.f]; if (cover === p.f) cover = ""; } changed(p); }

/* ---------- Position merken (URL-Anker): Filter, Scroll-Stelle und offenes Bild überleben ein Neuladen ---------- */
let anchor = "", scrollTimer = 0;
function writeHash() {
  const q = new URLSearchParams();
  if (F.month) q.set("m", F.month); if (F.place !== "") q.set("o", F.place); if (F.person !== "") q.set("p", F.person);
  ["out", "only", "rej", "look", "unseen", "nope", "fin", "noadv", "onlyadv"].forEach(k => { if (F[k]) q.set(k, "1"); });
  if (F.ori) q.set("f", F.ori);
  if (F.src) q.set("q", F.src);
  if (F.sort !== "t") q.set("s", F.sort);
  if (cur) q.set("bild", cur.f); else if (anchor) q.set("bei", anchor);
  const h = "#" + q.toString();
  if (h === (location.hash || "#")) return;
  try { history.replaceState(null, "", h); } catch (e) { try { location.replace(h); } catch (e2) {} }
}
function readHash() {
  const q = new URLSearchParams((location.hash || "").slice(1));
  F.month = q.get("m") || ""; F.place = q.get("o") || ""; F.person = q.get("p") || "";
  ["out", "only", "rej", "look", "unseen", "nope", "fin", "noadv", "onlyadv"].forEach(k => F[k] = q.get(k) === "1"); if (F.noadv && F.onlyadv) F.noadv = false; F.ori = ["q", "h"].includes(q.get("f")) ? q.get("f") : ""; F.sort = ["s", "r"].includes(q.get("s")) ? q.get("s") : "t";
  F.src = q.get("q") || ""; if (F.src && F.src !== "wa" && F.src !== "s:" && !EXTRA.includes(F.src.slice(2))) F.src = "";
  if (F.month && !months.includes(F.month)) F.month = "";
  if (F.place !== "" && F.place !== "x" && !D.places[+F.place]) F.place = "";
  anchor = q.get("bei") || ""; return q.get("bild") || "";
}
function topTile() {
  const ts = document.querySelectorAll("#main .t"); if (!ts.length) return "";
  const y = $("hd").getBoundingClientRect().bottom; let lo = 0, hi = ts.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (ts[mid].getBoundingClientRect().bottom > y) hi = mid; else lo = mid + 1; }
  return P[+ts[lo].dataset.i].f;
}
function scrollToFile(f, onlyIfHidden) {
  const p = byName.get(f), el = p && document.querySelector('#main .t[data-i="' + p.i + '"]'); if (!el) return;
  const r = el.getBoundingClientRect(), hb = $("hd").offsetHeight;
  if (onlyIfHidden && r.top >= hb && r.bottom <= window.innerHeight) return;
  window.scrollTo(0, Math.max(0, r.top + window.scrollY - hb - 6));
}
window.addEventListener("scroll", () => { clearTimeout(scrollTimer); scrollTimer = setTimeout(() => { if (!cur && $("pv").hidden && $("ex").hidden) { anchor = window.scrollY > 10 ? topTile() : ""; writeHash(); } }, 200); });

/* ---------- Tastatur in der Galerie: Markierung (gc) bewegen, nächstes ungesehenes Bild ---------- */
let gc = null;
function markGc() {
  document.querySelectorAll("#main .t.kc").forEach(el => el.classList.remove("kc"));
  const el = gc && document.querySelector('#main .t[data-i="' + gc.i + '"]'); if (el) el.classList.add("kc");
}
function moveGc(dx, dy) {
  if (!vis.length) return;
  if (!gc || !vis.includes(gc)) { const f = topTile(); gc = (f && byName.get(f)) || vis[0]; }
  else if (dx) { const k = vis.indexOf(gc) + dx; if (k >= 0 && k < vis.length) gc = vis[k]; }
  else {
    const els = [...document.querySelectorAll("#main .t")], i = els.findIndex(el => +el.dataset.i === gc.i);
    if (i >= 0) {
      const r0 = els[i].getBoundingClientRect(); let best = null, rowTop = null;
      for (let j = i + dy; j >= 0 && j < els.length; j += dy) {
        const r = els[j].getBoundingClientRect(); if (Math.abs(r.top - r0.top) < 5) continue;
        if (rowTop === null) rowTop = r.top; if (Math.abs(r.top - rowTop) > 5) break;
        const dist = Math.abs(r.left - r0.left); if (!best || dist < best.d) best = {d: dist, el: els[j]};
      }
      if (best) gc = P[+best.el.dataset.i];
    }
  }
  markGc(); scrollToFile(gc.f, true);
}
function nextUnseen() {
  const from = cur || gc, start = from && vis.includes(from) ? vis.indexOf(from) + 1 : 0;
  const p = vis.slice(start).find(q => !seen.has(q.f)) || vis.slice(0, start).find(q => !seen.has(q.f));
  if (p) openLb(p); else toast(L("In dieser Ansicht hast du alle Bilder schon gesehen.", "You have seen every photo in this view."));
}

/* ---------- Kachelgröße: Regler in der Fußleiste, Tasten + / − / 0 ---------- */
/* Fünf Stufen; die Spaltenzahl folgt der Fensterbreite. Große Kacheln laden über srcset prev/ statt thumbs/, sonst werden sie auf Retina-Bildschirmen weich. */
const TILE_STEPS = [110, 140, 170, 230, 320], TILE_KEY = "advent24-tile", TILE_DEF = matchMedia("(max-width:800px)").matches ? 0 : 2;
let tileStep = TILE_DEF;
try { const k = localStorage.getItem(TILE_KEY); if (k !== null && TILE_STEPS[+k]) tileStep = +k; } catch (e) {}
let tileW = TILE_STEPS[tileStep];
/* srcset-Breiten nach der kurzen Kante: die Kachel ist quadratisch und schneidet mit object-fit:cover zu, also zählt die kurze Kante */
function tileSrcset(p) {
  const r = Math.min(p.w, p.h) / Math.max(p.w, p.h) || 1, lg = Math.max(p.w, p.h) || 1600;
  return url("thumbs", p) + " " + Math.round(Math.min(360, lg) * r) + "w, " + url("prev", p) + " " + Math.round(Math.min(1600, lg) * r) + "w";
}
function tileMax() {  /* ab dieser Stufe ändert sich nichts mehr, weil mindestens zwei Spalten bleiben */
  const g = document.querySelector("#main .grid"), cap = ((g ? g.clientWidth : $("main").clientWidth) - 6) / 2;
  const i = TILE_STEPS.findIndex(x => x >= cap); return i < 0 ? TILE_STEPS.length - 1 : i;
}
function fitTiles() {  /* sizes an die echte Kachelbreite anpassen, damit der Browser die passende Datei wählt */
  const t = document.querySelector("#main .t"); if (!t) return;
  const w = Math.ceil(t.clientWidth); if (w === tileW && t.querySelector("img").sizes === w + "px") return; tileW = w;
  document.querySelectorAll("#main .t img[srcset]").forEach(i => { i.sizes = w + "px"; });
}
function showTileStep() {
  const k = Math.min(tileStep, tileMax()), mx = tileMax();
  document.documentElement.style.setProperty("--tile", TILE_STEPS[k] + "px");
  const r = $("tszR"); r.max = mx; r.value = k; r.setAttribute("aria-valuetext", TILE_STEPS[k] + " px");
  $("tszDn").setAttribute("aria-disabled", k === 0); $("tszUp").setAttribute("aria-disabled", k >= mx);
}
function setTileStep(k) {
  const mx = tileMax(), cur = Math.min(tileStep, mx); k = Math.max(0, Math.min(mx, k)); if (k === cur) return;
  /* Position halten: die markierte Kachel, sonst die oberste sichtbare, bleibt an ihrem Platz */
  const hb = $("hd").getBoundingClientRect().bottom, vis1 = el => el && el.getBoundingClientRect().bottom > hb && el.getBoundingClientRect().top < window.innerHeight;
  let a = gc && document.querySelector('#main .t[data-i="' + gc.i + '"]');
  if (!vis1(a)) { const f = window.scrollY > 10 && topTile(), p = f && byName.get(f); a = p && document.querySelector('#main .t[data-i="' + p.i + '"]'); }
  const y0 = a ? a.getBoundingClientRect().top : 0;
  tileStep = k; showTileStep(); fitTiles();
  if (a) window.scrollBy(0, a.getBoundingClientRect().top - y0);
  try { localStorage.setItem(TILE_KEY, String(k)); } catch (e) {}
  const g = document.querySelector("#main .grid"), n = g ? getComputedStyle(g).gridTemplateColumns.split(" ").length : 0;
  if (n) toast(L("Kacheln: " + n + " pro Reihe", "Tiles: " + n + " per row"));
}
$("tszR").oninput = e => setTileStep(+e.target.value);
$("tszR").onpointerup = e => e.target.blur();  /* nach dem Ziehen mit der Maus bewegen die Pfeiltasten wieder die Markierung; per Tastatur bleibt der Fokus */
$("tszDn").onclick = () => setTileStep(Math.min(tileStep, tileMax()) - 1);
$("tszUp").onclick = () => setTileStep(Math.min(tileStep, tileMax()) + 1);
$("stat").onclick = e => { if (!e.target.closest("[data-resetseen]")) $("foot").classList.toggle("full"); };  /* Antippen zeigt alle Zahlen, auch ohne Tooltip am Handy */
let tileRT = 0; window.addEventListener("resize", () => { clearTimeout(tileRT); tileRT = setTimeout(() => { showTileStep(); fitTiles(); }, 150); });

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
  /* Stern und Türchen sind Knöpfe ohne eigenen Tab-Halt: die Kachel selbst ist der Tab-Halt (roving tabindex, siehe markGc),
     Leertaste und F schalten dort Vorauswahl und Türchen. Screenreader lesen die Kachel über aria-label. */
  return '<div class="' + c.join(" ") + '" data-i="' + p.i + '" role="group" tabindex="-1" aria-label="' + esc(tileLabel(p)) + '" title="' + esc(fmt(p)) + L(" · Qualität ", " · quality ") + p.s + '"><img loading="lazy" src="' + url("thumbs", p) + '"' + (extra === undefined ? ' srcset="' + tileSrcset(p) + '" sizes="' + tileW + 'px"' : "") + ' alt=""><button type="button" class="star" data-star="1" tabindex="-1" aria-pressed="' + sel.has(p.f) + '" title="' + starTitle(p) + '" aria-label="' + L("Vorauswahl", "Shortlist") + '">★</button><button type="button" class="door' + (isWall() ? " cal" + (wa ? "" : " off") : "") + '" data-door="1" tabindex="-1" aria-pressed="' + onFin + '" title="' + doorTitle(p) + '" aria-label="' + (isWall() ? L("Auf der Seite", "On a page") : L("Türchen", "Door")) + '">' + (isWall() ? (wa ? pageShort(wa.m) : "+") : fin.has(p.f) ? door.get(p.f) || "✓" : "+") + '</button><div class="bd">' + b + "</div></div>";
}
const starTitle = p => sel.has(p.f) ? L("In der Vorauswahl, anklicken zum Entfernen", "On the shortlist, click to remove") : L("In die Vorauswahl", "Add to the shortlist");
const doorTitle = p => isWall() ? (wallWhere(p.f) ? L("Auf der Seite ", "On the page ") + pageName(wallWhere(p.f).m) + L(", anklicken zum Herunternehmen", ", click to remove") : L("Auf die Seite ", "Put on the page ") + pageName(photoMonth(p)) + L(" legen", "")) : fin.has(p.f) ? (door.has(p.f) ? L("Türchen ", "Door ") + door.get(p.f) : L("Im Finale", "In the final round")) + L(", anklicken, um das Türchen zu entfernen", ", click to remove the door") : L("Zum Türchen machen", "Make it a door");
function tileLabel(p) {
  const st = [];
  if (isWall()) { const at = wallWhere(p.f); if (at) st.push(pageName(at.m)); else if (sel.has(p.f)) st.push(L("Vorauswahl", "shortlist")); }
  else if (fin.has(p.f)) st.push(door.has(p.f) ? L("Türchen ", "door ") + door.get(p.f) : L("Türchen", "door")); else if (sel.has(p.f)) st.push(L("Vorauswahl", "shortlist"));
  if (p.f === cover) st.push(L("Titelbild", "cover"));
  if (rej.has(p.f)) st.push(L("abgelehnt", "rejected"));
  if (seen.has(p.f)) st.push(L("gesehen", "seen"));
  return L("Foto vom ", "Photo from ") + fmt(p) + (st.length ? ", " + st.join(", ") : "");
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
  const hadFocus = $("main").contains(document.activeElement);  /* neu gezeichnete Kacheln verlieren den Fokus: wieder setzen */
  $("main").innerHTML = h || "<p class='hint'>" + (!D.photos.length ? (window.DATA
    ? L("Keine Bilder gefunden. Prüfe PHOTOS und START und starte process.py, arc.py und build.py noch einmal (siehe README).", "No photos found. Check PHOTOS and START, then run process.py, arc.py and build.py again (see README).")
    : L("Noch keine Daten. Starte zuerst process.py, arc.py und build.py (siehe README) und lade die Seite dann neu.", "No data yet. Run process.py, arc.py and build.py first (see README), then reload this page."))
    : L("Keine Bilder für diesen Filter.", "No photos for this filter.")) + "</p>";
  if (F.fin && door.size) document.querySelectorAll("#main .t.fin").forEach(el => { el.draggable = true; el.title += L(" · Auf ein anderes Türchen ziehen, um die Nummern zu tauschen", " · Drag onto another door to swap the numbers"); });
  $("first").hidden = fin.size > 0 || !D.photos.length || isWall();
  if (hadFocus && gc && !vis.includes(gc)) gc = nearestVis(gc);  /* die Kachel mit Fokus ist weg (etwa Türchen entfernt): die nächste nehmen */
  markGc(hadFocus);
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
/* Kopf: die 24 Türchen als kleine Bilder in Kalender-Reihenfolge, dazu das Titelbild. Ein Klick zeigt die Türchen-Ansicht. */
function calBar() {
  $("cal").classList.toggle("wall", isWall()); if (isWall()) { wallBar(); return; }
  const n = fin.size, byNo = [];
  if (door.size) door.forEach((k, f) => { byNo[k - 1] = byName.get(f); });
  else [...fin].map(f => byName.get(f)).sort((a, b) => a.t - b.t).slice(0, MAX).forEach((p, k) => { byNo[k] = p; });
  const cv = cover && byName.get(cover);
  $("cal").innerHTML = '<span class="slots">' + Array.from({length: MAX}, (_, k) => byNo[k] ? '<button type="button" tabindex="-1" class="slot full" data-lbf="' + esc(byNo[k].f) + '" aria-label="' + L("Türchen ", "Door ") + (k + 1) + '"><img loading="lazy" src="' + url("thumbs", byNo[k]) + '" alt="">' + (door.size ? "<b>" + (k + 1) + "</b>" : "") + "</button>" : '<span class="slot"></span>').join("") + "</span>" +
    (cv ? '<button type="button" tabindex="-1" class="cover" data-lbf="' + esc(cv.f) + '" aria-label="' + L("Titelbild", "Cover") + '"><img src="' + url("thumbs", cv) + '" alt=""><span>' + L("Titelbild", "Cover") + "</span></button>" : '<span class="cover none"><span>' + L("Titelbild", "Cover") + "</span></span>") +
    '<button type="button" class="calnum' + (n > MAX ? " over" : "") + '" data-calview="1">' + n + "<small>" + (n > MAX ? L((n - MAX) + " zu viel", (n - MAX) + " too many") : L("von " + MAX + " Türchen", "of " + MAX + " doors")) + "</small></button>" +
    '<span class="bar"><span class="bh"><span><b>' + n + "/" + MAX + "</b> " + L("Türchen", "doors") + "</span><span>" + (cv ? L("Titelbild ✓", "cover ✓") : L("kein Titelbild", "no cover")) + '</span></span><span class="bg">' + Array.from({length: MAX}, (_, k) => "<u" + (k < n ? ' class="f"' : "") + "></u>").join("") + "</span></span>";
  $("cal").querySelector(".calnum").setAttribute("aria-label", L("Türchen zeigen: " + n + " von " + MAX + ", Titelbild " + (cv ? "gewählt" : "fehlt"), "Show the doors: " + n + " of " + MAX + ", cover " + (cv ? "chosen" : "missing")));
}
/* Wandkalender: oben die 13 Seiten (Titel und Monate), je mit dem ersten Foto und wie viele Plätze voll sind */
function wallBar() {
  const w = wp(), pages = w ? w.pages : [], used = pg => pg ? pg.slots.slice(0, pg.n).filter(Boolean) : [];
  const np = pages.reduce((a, pg) => a + used(pg).length, 0), nt = pages.reduce((a, pg) => a + (pg ? pg.n : 0), 0);
  $("cal").innerHTML = '<span class="slots wall">' + pages.map(pg => { const u = used(pg), p = u[0] && byName.get(u[0].f); return '<button type="button" tabindex="-1" class="slot' + (u.length >= pg.n ? " full" : "") + '" data-page="' + pg.m + '" title="' + esc(pageName(pg.m)) + ": " + u.length + "/" + pg.n + '">' + (p ? '<img loading="lazy" src="' + url("thumbs", p) + '" alt="">' : "") + "<b>" + esc(pageShort(pg.m)) + "</b></button>"; }).join("") + "</span>" +
    '<button type="button" class="calnum" data-calview="1">' + np + "<small>" + L("von " + nt + " Fotos", "of " + nt + " photos") + "</small></button>" +
    '<span class="bar"><span class="bh"><span><b>' + np + "/" + nt + "</b> " + L("Fotos", "photos") + '</span></span><span class="bg">' + pages.map(pg => "<u" + (used(pg).length >= (pg ? pg.n : 1) ? ' class="f"' : "") + "></u>").join("") + "</span></span>";
  $("cal").querySelector(".calnum").setAttribute("aria-label", L("Seiten zeigen: " + np + " von " + nt + " Fotos", "Show the pages: " + np + " of " + nt + " photos"));
}
/* Export: gold, sobald 24 Türchen und ein Titelbild da sind, sonst nur umrandet mit dem, was noch fehlt. Öffnen geht immer. */
function exportBtn() {
  if (isWall()) { $("bEx").className = ""; $("bEx").textContent = L("Export …", "Export …"); return; }
  const n = fin.size, miss = [n < MAX ? L("noch " + (MAX - n) + " Türchen", (MAX - n) + " doors to go") : n > MAX ? L((n - MAX) + " Türchen zu viel", (n - MAX) + " doors too many") : "", cover ? "" : L("Titelbild fehlt", "no cover yet")].filter(Boolean);
  $("bEx").className = miss.length ? "wait" : "pri";
  $("bEx").innerHTML = L("Export …", "Export …") + (miss.length ? "<small>" + esc(miss.join(" · ")) + "</small>" : "");
}
function head() {
  calcDoors();
  if (isWall()) document.querySelectorAll(".t .door").forEach(el => { const p = P[+el.parentNode.dataset.i], at = wallWhere(p.f); el.textContent = at ? pageShort(at.m) : "+"; el.classList.remove("pin"); el.classList.add("cal"); el.classList.toggle("off", !at); el.parentNode.classList.toggle("fin", !!at); });
  else document.querySelectorAll(".t.sel .door").forEach(el => { const p = P[+el.parentNode.dataset.i]; el.textContent = door.has(p.f) ? door.get(p.f) : fin.has(p.f) ? "✓" : "+"; el.classList.toggle("pin", !!S.pin[p.f]); if (!S.pin[p.f]) el.title = doorTitle(p); if (S.pin[p.f] && !el.title.includes("·")) el.title = L("Nummer festgelegt · ", "Number fixed · ") + el.title; });
  const n = fin.size, viewAll = !F.only && !F.fin;
  $("h1").textContent = isWall() ? L("Wandkalender ", "Wall calendar ") + WALL_YEAR : L("Adventkalender", "Advent calendar"); $("sProj").value = ACTIVE;
  $("bFin").querySelector("span").textContent = isWall() ? L("Seiten", "Pages") : L("Türchen", "Doors"); $("bNoAdv").hidden = $("bOnlyAdv").hidden = !isWall();
  $("nAll").textContent = P.filter(p => sel.has(p.f) || (!isOut(p) && !rej.has(p.f))).length; $("nPre").textContent = sel.size; if (isWall()) { const w = wp(), np = w ? w.pages.reduce((a, pg) => a + pg.slots.slice(0, pg.n).filter(Boolean).length, 0) : 0, nt = w ? w.pages.reduce((a, pg) => a + pg.n, 0) : 0; $("nFin").textContent = np + "/" + nt; } else $("nFin").textContent = n + "/" + MAX; $("nFin").className = n > MAX ? "over" : "";
  $("bAll").className = viewAll ? "on" : ""; $("bFin").title = L("Nur die " + MAX + " Türchen und das Titelbild zeigen. Titelbild: " + (cover ? "gewählt" : "fehlt noch"), "Show only the " + MAX + " doors and the cover. Cover: " + (cover ? "chosen" : "missing"));
  const per = {}, pre = {}; fin.forEach(f => { const k = ym(byName.get(f)); per[k] = (per[k] || 0) + 1; }); sel.forEach(f => { const k = ym(byName.get(f)); pre[k] = (pre[k] || 0) + 1; });
  calBar(); exportBtn();
  /* Seitenleiste: Monate mit Vorauswahl-Zahl und den Türchen dieses Monats als kleine Bilder; leere Monate blass */
  const wpg = isWall() ? wp() : null, wpUsed = m => wpg.pages[m].slots.slice(0, wpg.pages[m].n).filter(Boolean).length;
  const mDoors = {}; if (wpg) wpg.pages.forEach(pg => { if (pg && pg.m > 0) { const k = months.find(x => +x.slice(5) === pg.m); if (k) pg.slots.slice(0, pg.n).filter(Boolean).forEach(s => { const p = byName.get(s.f); if (p) (mDoors[k] = mDoors[k] || []).push(p); }); } });
  else fin.forEach(f => { const p = byName.get(f), k = ym(p); (mDoors[k] = mDoors[k] || []).push(p); });
  /* Türchen bzw. Seitenfotos eines Monats als kleine Bilder in derselben Zeile (Advent höchstens 3, Wandkalender 2, dann +N): jede Zeile bleibt gleich hoch, die Liste springt nicht */
  const dmax = wpg ? 2 : 3, dts = d => d.length ? '<span class="dts">' + d.slice(0, d.length > dmax ? dmax - 1 : dmax).map(p => '<img loading="lazy" src="' + url("thumbs", p) + '" alt="">').join("") + (d.length > dmax ? "<i>+" + (d.length - dmax + 1) + "</i>" : "") + "</span>" : "";
  $("months").innerHTML = /* "Alle Monate" steht immer oben, damit nichts verrutscht: ein zweiter Klick auf dieselbe Stelle hebt die Wahl wieder auf */
    '<button class="mo all' + (F.month ? "" : " on") + '" data-m="">' + L("Alle Monate", "All months") + "</button>" +
    months.map(k => { const d = (mDoors[k] || []).sort((a, b) => (door.get(a.f) || 99) - (door.get(b.f) || 99) || a.t - b.t);
      return '<button class="mo' + (F.month === k ? " on" : "") + (d.length || pre[k] ? "" : " dim") + '" data-m="' + k + '" aria-label="' + moName(k) + ": " + (pre[k] || 0) + L(" in der Vorauswahl, ", " on the shortlist, ") + nDoors(d.length) + '" title="' + (per[k] || 0) + L(" Türchen, ", " doors, ") + (pre[k] || 0) + L(" in der Vorauswahl", " on the shortlist") + '"><span class="top"><span class="mn">' + moName(k) + '</span>' + dts(d) + '<span class="st">' + (wpg ? wpUsed(+k.slice(5)) + "/" + wpg.pages[+k.slice(5)].n + " · " : "") + "★ " + (pre[k] || 0) + "</span></span></button>"; }).join("");
  /* Seiten-Editor: die Seitenleiste zeigt statt der Monate die 13 Seiten mit Füllstand (Klick springt zur Seite); ☰ im Seitenkopf klappt sie ein */
  const ed = !!wpg && F.fin; document.querySelector("#side .mh").textContent = ed ? L("Seiten ", "Pages ") + WALL_YEAR : L("Monate", "Months");
  document.body.classList.toggle("sideoff", ed && !!(V2 && V2.ui && V2.ui.wside === false));
  if (ed) $("months").innerHTML = wpg.pages.map(pg => { const u = pg.slots.slice(0, pg.n).filter(Boolean).length; return '<button class="mo' + (pg.m === WE.m && !WE.ov ? " on" : "") + (u ? "" : " dim") + '" data-wpgs="' + pg.m + '" aria-label="' + esc(pageName(pg.m)) + ": " + u + L(" von ", " of ") + pg.n + '"><span class="top"><span class="mn">' + esc(pageName(pg.m).replace(" " + WALL_YEAR, "")) + '</span><span class="st">' + u + "/" + pg.n + "</span></span></button>"; }).join("");
  setRow("persons", D.persons.length ? '<span class="lab">' + L("Wer ist drauf?", "Who is in it?") + '</span>' + EP.filter(q => !S.hide.includes(q.id)).map(q => '<button class="chip' + (F.person === String(q.id) ? " on" : "") + '" data-p="' + q.id + '"><img src="faces/p' + q.id + '_0.jpg" alt=""><span>' + esc(pname(q.id)) + "</span><i>" + q.c + "</i></button>").join("") + '<button class="chip nope' + (F.nope ? " on" : "") + '" data-nope="1" title="' + L("Nur Bilder, auf denen kein Gesicht erkannt wurde", "Only photos where no face was found") + '"><span>' + L("Ohne Gesichter", "No faces") + "</span><i>" + P.filter(p => !hasFace(p) && (F.out || sel.has(p.f) || !isOut(p))).length + "</i></button>" : "");
  $("pvBtn").parentNode.hidden = !D.persons.length;
  const shown = EPL.filter(e => !e.other);
  $("places").innerHTML = EPL.length > 1 ? '<button class="pl all' + (F.place === "" ? " on" : "") + '" data-o="">' + L("Alle Orte", "All places") + "</button>" + shown.map(e => '<button class="pl' + (F.place === String(e.id) ? " on" : "") + '" data-o="' + e.id + '"><span>' + esc(plabel(e.id)) + "</span><i>" + e.c + "</i></button>").join("") +
    (OTHER.length ? '<button class="pl nope' + (F.place === "x" ? " on" : "") + '" data-o="x" title="' + OTHER.length + L(" Orte mit weniger als ", " places with fewer than ") + OTHER_MIN + L(" Bildern", " photos") + '"><span>' + L("Sonstige", "Other") + "</span><i>" + OTHER.reduce((a, e) => a + e.c, 0) + "</i></button>" : "") : "";
  $("plsec").hidden = EPL.length < 2;
  document.querySelectorAll("[data-hs]").forEach(el => { const c = per[el.dataset.hs] || 0, v = pre[el.dataset.hs] || 0; if (wpg) { const m = +el.dataset.hs.slice(5); el.textContent = v + L(" ★ Vorauswahl · ", " ★ shortlist · ") + wpUsed(m) + L(" von ", " of ") + wpg.pages[m].n + L(" auf der Seite", " on the page"); return; } el.textContent = v || c ? v + L(" ★ Vorauswahl · ", " ★ shortlist · ") + nDoors(c) : ""; });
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
    const s = el.querySelector(".star"); if (s) { s.setAttribute("aria-pressed", sel.has(p.f)); s.title = starTitle(p); }
    const d = el.querySelector(".door"); if (d) { d.setAttribute("aria-pressed", isWall() ? !!wallWhere(p.f) : fin.has(p.f)); d.title = doorTitle(p); }
    el.setAttribute("aria-label", tileLabel(p));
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
let anchor = "", scrollTimer = 0, hashW = null;
function writeHash() {
  const q = new URLSearchParams();
  if (F.month) q.set("m", F.month); if (F.place !== "") q.set("o", F.place); if (F.person !== "") q.set("p", F.person);
  ["out", "only", "rej", "look", "unseen", "nope", "fin", "noadv", "onlyadv"].forEach(k => { if (F[k]) q.set(k, "1"); });
  if (F.ori) q.set("f", F.ori);
  if (F.src) q.set("q", F.src);
  if (F.sort !== "t") q.set("s", F.sort);
  if (cur) q.set("bild", cur.f); else if (anchor) q.set("bei", anchor);
  /* Wandkalender: Projekt, Seite im Editor (oder Übersicht) und Durchblättern gehören auch in die Adresse */
  if (typeof WE !== "undefined" && isWall()) {
    q.set("pj", ACTIVE);
    if (F.fin && WE.ov) q.set("seite", "alle"); else if (F.fin && WE.m !== null) q.set("seite", WE.m);
    if (WS.on) q.set("blatt", WS.m);
  }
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
  anchor = q.get("bei") || ""; hashW = {pj: q.get("pj"), seite: q.get("seite"), blatt: q.get("blatt")};
  return q.get("bild") || "";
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
/* Roving tabindex: genau eine Kachel der Galerie ist per Tab erreichbar, die markierte oder sonst die erste. Bewegen die
   Pfeiltasten die Markierung, wandert auch der Fokus mit (focus = true). */
function markGc(focus) {
  document.querySelectorAll("#main .t.kc").forEach(el => el.classList.remove("kc"));
  document.querySelectorAll('#main .t[tabindex="0"]').forEach(el => el.tabIndex = -1);
  const el = gc && document.querySelector('#main .t[data-i="' + gc.i + '"]'); if (el) el.classList.add("kc");
  const t = el || document.querySelector("#main .t"); if (t) t.tabIndex = 0;
  if (focus && el) el.focus({preventScroll: true});
}
$("main").addEventListener("focusin", e => { const t = e.target.closest && e.target.closest("#main .t"); if (t && e.target === t && (!gc || gc.i !== +t.dataset.i)) { gc = P[+t.dataset.i]; markGc(); } });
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
  const a = document.activeElement; markGc(a === document.body || $("main").contains(a)); scrollToFile(gc.f, true);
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

/* Handy: keine Fußleiste. Die Kachelgröße ändern zwei Finger (auseinander = größer), Regler und Zahlen stehen im ⚙-Menü. */
const phone = matchMedia("(max-width: 800px)");
function placeFoot() { if (phone.matches) { $("gpFoot").prepend($("stat"), $("undoBox")); $("gpFoot").append($("tsz")); } else $("foot").append($("stat"), $("undoBox"), $("tsz")); $("gpFoot").hidden = !phone.matches; showTileStep(); }
phone.addEventListener("change", placeFoot); placeFoot();
let pinch = null;
const fingers = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
$("main").addEventListener("touchstart", e => { pinch = e.touches.length === 2 ? {d: fingers(e.touches), k: Math.min(tileStep, tileMax())} : null; }, {passive: true});
$("main").addEventListener("touchmove", e => {
  if (!pinch || e.touches.length !== 2) return;
  const k = pinch.k + Math.round(Math.log(fingers(e.touches) / pinch.d) / Math.log(1.35));  /* etwa ein Drittel mehr Abstand = eine Stufe */
  if (k !== Math.min(tileStep, tileMax())) setTileStep(k);
}, {passive: true});
$("main").addEventListener("touchend", e => { if (e.touches.length < 2) pinch = null; }, {passive: true});

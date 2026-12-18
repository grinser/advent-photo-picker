"use strict";
/* Export-Befehl */
/* ---------- Export ---------- */
/* Windows (cmd) takes plain double quotes. The Mac and Linux shells get single quotes, which also keep ! $ ` as they
   are (in double quotes an interactive shell would expand ! from its history) */
const WIN = D.sep === "\\";
function shq(s) { return WIN ? '"' + s + '"' : "'" + s.replace(/'/g, "'\\''") + "'"; }
function expName(p, prefix) { return prefix + "_" + dt(p).toISOString().slice(0, 10) + "_" + p.f.split("/").pop().replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "_") + ".jpg"; }
function openEx() {
  const wall = isWall(); $("exAll").hidden = true;
  if (wall) { openExWall(); return; }
  const list = [...fin].map(f => byName.get(f)).sort((a, b) => (door.get(a.f) || 99) - (door.get(b.f) || 99) || a.t - b.t), cov = cover ? byName.get(cover) : null, dir = D.out + (D.sep || "/") + "calendar-photos";
  $("exh").textContent = "Export: " + list.length + L(" von ", " of ") + MAX + L(" Türchen", " doors") + (list.length === MAX ? " ✓" : "") + L(" · Titelbild ", " · cover ") + (cov ? "✓ (" + (isQuer(cov) ? L("Querformat", "landscape") : L("Hochformat", "portrait")) + ")" : L("fehlt", "missing")) + L(" · Vorauswahl ", " · shortlist ") + sel.size;
  $("excmd").hidden = $("exCopy").hidden = $("exdir").parentNode.hidden = false; $("exdir").textContent = dir;
  const over = list.length > MAX, miss = [over ? L("Das sind " + (list.length - MAX) + " Bilder zu viel. Entferne sie aus den Türchen, dann gibt es hier den Befehl.", "That is " + (list.length - MAX) + " photos too many. Remove them from the doors, and the command appears here.") : list.length < MAX ? L("Es fehlen noch ", "Still missing: ") + (MAX - list.length) + L(" Türchen.", " doors.") : "", cov ? "" : L("Das Titelbild fehlt.", "The cover is missing.")].filter(Boolean);
  if (D.key) miss.push(L("Das ist die Demo. Der Befehl zeigt nur, wie er aussieht, und wird nicht ausgeführt.", "This is the demo. The command only shows what it looks like and does not run."));
  $("exwarn").textContent = miss.join(" "); $("exwarn").hidden = !miss.length;
  const crop = (t, p, k) => { const c = (S.cp[p.f] || {})[k]; return c && (c[0] !== .5 || c[1] !== .5) ? [shq("--crop=" + t + "=" + c.map(v => clamp01(Number(v) || 0).toFixed(3)).join(","))] : []; };
  const one = (p, pre, k) => { const t = expName(p, pre); return [shq(t + "=" + p.f)].concat(crop(t, p, k)); };
  const args = (cov ? one(cov, "00_cover", isQuer(cov) ? "q" : "h") : []).concat(...list.map((p, k) => one(p, String(door.get(p.f) || k + 1).padStart(2, "0"), "d")));
  $("excmd").value = over ? "" : list.length || cov ? [shq(D.py || "python3"), shq(D.out + (D.sep || "/") + "export.py")].concat(args).join(" ") : L("Noch kein Türchen. Öffne ein Bild der Vorauswahl und wähle „Zum Türchen machen“, oder klicke in der Galerie auf das „+“ unter dem Stern.", "No door yet. Open a shortlisted photo and choose “Make it a door”, or click the “+” under the star in the gallery.");
  $("exAll").hidden = !(sel.size > 0 && sel.size <= MAX && fin.size < sel.size);
  $("exgrid").innerHTML = (cov ? tile(cov, "x") : "") + list.map(p => tile(p, "x")).join("");
  $("ex").hidden = false;
}
/* Wandkalender: ein --slot je gelegtem Foto mit Rahmen (Anteile der Seite) und Ausschnitt (x, y in %, z wie auf der
   Seite). Fotos, die nicht ins Layout passen oder nicht mehr in data.js stehen, gehen nicht mit; die Meldung nennt sie. */
function openExWall() {
  const w = wp(), dir = D.out + (D.sep || "/") + "calendar-photos" + (D.sep || "/") + "wall-" + WALL_YEAR;
  if (!w) { $("exh").textContent = L("Wandkalender ", "Wall calendar ") + WALL_YEAR; $("exwarn").textContent = lockedMsg(); $("exwarn").hidden = false; $("excmd").hidden = $("exCopy").hidden = $("exdir").parentNode.hidden = true; $("exgrid").innerHTML = ""; $("ex").hidden = false; return; }
  const args = [], tiles = [], empty = [], over = [], gone = [], low = [];
  let pages = 0;
  for (const pg of w.pages) {
    let on = 0;
    for (let k = 0; k < WALL_MAX; k++) {
      const s = pg.slots[k]; if (!s) { if (k < pg.n) empty.push(pageShort(pg.m)); continue; }
      const p = byName.get(s.f);
      if (k >= pg.n) { over.push(pageShort(pg.m)); continue; }
      if (!p) { gone.push(pageShort(pg.m)); continue; }
      const r = LAYOUTS[pg.lay].r[k], d = effDpi(p, r, s);
      if (d && dpiLevel(d) === 0) low.push(pageShort(pg.m));
      args.push(shq("--slot=" + String(pg.m).padStart(2, "0") + "." + (k + 1) + "=" + r.join(",") + "=" + [cx(s), cy(s), slotZ(s)].join(",") + "=" + p.f));
      tiles.push(tile(p, "x")); on++;
    }
    if (on) pages++;
  }
  const uniq = a => [...new Set(a)].join(", ");
  $("exh").textContent = L("Wandkalender ", "Wall calendar ") + WALL_YEAR + ": " + tiles.length + L(" Fotos auf ", " photos on ") + pages + L(" von 13 Seiten", " of 13 pages") + (pages === 13 && !empty.length ? " ✓" : "");
  const miss = [empty.length ? L("Leere Rahmen auf: ", "Empty frames on: ") + uniq(empty) + "." : "",
    over.length ? L("Passt nicht ins Layout und kommt nicht mit: ", "Doesn't fit the layout and is left out: ") + uniq(over) + "." : "",
    gone.length ? L("Foto nicht mehr in den Daten, kommt nicht mit: ", "Photo no longer in the data, left out: ") + uniq(gone) + "." : "",
    low.length ? L("Zu wenig dpi für den Druck: ", "Too few dpi to print well: ") + uniq(low) + "." : "",
    D.key ? L("Das ist die Demo. Der Befehl zeigt nur, wie er aussieht, und wird nicht ausgeführt.", "This is the demo. The command only shows what it looks like and does not run.") : ""].filter(Boolean);
  $("exwarn").textContent = miss.join(" "); $("exwarn").hidden = !miss.length;
  $("excmd").hidden = $("exCopy").hidden = $("exdir").parentNode.hidden = false; $("exdir").textContent = dir;
  $("excmd").value = args.length ? [shq(D.py || "python3"), shq(D.out + (D.sep || "/") + "export.py"), shq("--wall=" + WALL_YEAR), shq("--page-mm=" + PAGE_MM.join(","))].concat(args).join(" ") : L("Noch kein Foto auf einer Seite. Lege Fotos in der Ansicht „Seiten“ in die Rahmen.", "No photo on a page yet. Place photos in the frames in the Pages view.");
  if (WIN && $("excmd").value.length > 8000) { $("exwarn").textContent += (miss.length ? " " : "") + L("Der Befehl ist für die Eingabeaufforderung zu lang (höchstens 8191 Zeichen). Verschiebe den Bilderordner an einen kürzeren Pfad.", "The command is too long for Command Prompt (8191 characters at most). Move the photo folder to a shorter path."); $("exwarn").hidden = false; }
  $("exgrid").innerHTML = tiles.join(""); $("ex").hidden = false;
}

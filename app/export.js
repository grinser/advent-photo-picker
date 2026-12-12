"use strict";
/* Export-Befehl */
/* ---------- Export ---------- */
/* Windows (cmd) takes plain double quotes; the Mac and Linux shells also need $ and ` escaped */
const WIN = D.sep === "\\";
function shq(s) { return '"' + (WIN ? s : s.replace(/(["\\$`])/g, "\\$1")) + '"'; }
function expName(p, prefix) { return prefix + "_" + dt(p).toISOString().slice(0, 10) + "_" + p.f.split("/").pop().replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "_") + ".jpg"; }
function openEx() {
  const wall = isWall(); $("excmd").hidden = wall; $("exCopy").hidden = wall; $("exdir").parentNode.hidden = wall;
  if (wall) {  /* Wandkalender: noch kein Export der Seiten, aber die Sicherung als Datei (alle Projekte) */
    $("exh").textContent = L("Wandkalender ", "Wall calendar ") + WALL_YEAR;
    $("exwarn").textContent = L("Der Export der Seiten kommt im nächsten Schritt. Hier sicherst du deine Auswahl mit allen Projekten als Datei oder lädst eine Sicherung.", "Exporting the pages comes in the next step. Here you save your selection with all projects as a file, or load a backup."); $("exwarn").hidden = false;
    $("exAll").hidden = true; $("exgrid").innerHTML = ""; $("ex").hidden = false; return;
  }
  const list = [...fin].map(f => byName.get(f)).sort((a, b) => (door.get(a.f) || 99) - (door.get(b.f) || 99) || a.t - b.t), cov = cover ? byName.get(cover) : null, dir = D.out + (D.sep || "/") + "calendar-photos";
  $("exh").textContent = "Export: " + list.length + L(" von ", " of ") + MAX + L(" Türchen", " doors") + (list.length === MAX ? " ✓" : "") + L(" · Titelbild ", " · cover ") + (cov ? "✓ (" + (isQuer(cov) ? L("Querformat", "landscape") : L("Hochformat", "portrait")) + ")" : L("fehlt", "missing")) + L(" · Vorauswahl ", " · shortlist ") + sel.size;
  $("exdir").textContent = dir;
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

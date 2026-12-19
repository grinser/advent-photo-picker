#!/usr/bin/env python3
"""Put the picker's wall calendar export into a wall calendar project you saved empty in your photo service's software.
Unofficial, use at your own risk. The project format is not documented; this script follows what saved projects
showed and may break with an update of the software. Check every page in the software's preview before you order.

Usage: python contrib/fill_wall_project.py <wall-YEAR folder> <empty calendar .mcfx>
  wall-YEAR folder    calendar-photos/wall-<year>/ with pages.json and originals/, written by export.py
  empty calendar      a 12-month wall calendar of the same page size, saved empty in the software
It writes wall-calendar-<year>.mcfx next to pages.json (-2, -3 ... if that exists) and never changes the empty calendar.

What it does: on each page of the export it removes the template's photo frames and its automatic layout and adds one
frame per entry in pages.json, at the position in mm and with the crop from the picker. Pages without photos keep
their frames, emptied. Calendar grid, texts, cliparts and background stay as they are; a text field with text that a
photo covers is moved below the photo. The calendar starts on 1 January of the export's year. Any photos in the
template are removed from the new file. The new file also records where each photo lies on this computer
(file://...), including the name of your user folder, and that goes along with an order.

Format as observed: the .mcfx file is SQLite with a table Files(Filename, Data, LastModified). data.mcf is the
project XML, padded with "\\n\\x00" and 0xFB bytes to its original size. Pages pagenr 0 (cover) to 12 (December).
Positions are in 1/10 mm from the trimmed page edge. <cutout scale> is units per photo pixel, left/top is the offset
of the photo in its frame in units (<= 0). A photo is stored as its file in Files and referenced as
<image filename="safecontainer:/NAME">."""
import sys, os, re, json, html, shutil, sqlite3, tempfile, time, random, string
from xml.sax.saxutils import escape
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import common   # noqa: F401  switches the network off, like the other scripts

OVER = 0.25   # observed: frames the software fills itself overhang by about 0.25 units, so crops don't leave a gap
fmt = lambda v: ("%.4f" % v).rstrip("0").rstrip(".") if abs(v) >= 5e-5 else "0"


def fail(msg): sys.exit("Stopped: " + msg + ". Nothing was written.")


def cutout(iw, ih, W, H, crop):
    """Scale and offset so that crop (fractions of the photo) fills a W x H frame, centred on the crop."""
    cl, ct, cw, ch = crop
    if not (cw > 0 and ch > 0): fail("a crop without width or height: %s" % crop)
    sc = max((W + OVER) / (cw * iw), (H + OVER) / (ch * ih))
    left = min(0.0, max(W - iw * sc, W / 2 - (cl + cw / 2) * iw * sc))
    top = min(0.0, max(H - ih * sc, H / 2 - (ct + ch / 2) * ih * sc))
    return sc, left, top


def image_area(cont, x, y, w, h, z, sc, left, top):
    return ('<area areatype="imagearea" extraConstraints="ABILITY_REMOVE">\n'
            '            <position height="%s" left="%s" rotation="0" top="%s" width="%s" zposition="%d"/>\n'
            '            <decoration/>\n'
            '            <image filename="safecontainer:/%s" useABK="1">\n'
            '                <cutout left="%s" scale="%s" top="%s"/>\n'
            '                <quality jpeg="1" noise="1" precheck="not_checked" resolution="1" sharpness="1" '
            'summarized="1" texture="1"/>\n'
            '            </image>\n'
            '        </area>') % (fmt(h), fmt(x), fmt(y), fmt(w), z, cont, fmt(left), fmt(sc), fmt(top))


def area_block(pg, start):
    """The whole <area ...>...</area> block from start, with the indentation before it and the line end."""
    end = pg.index("</area>", start) + len("</area>")
    if "<area" in pg[start + 1:end]: fail("the template has nested areas")
    s = pg.rfind("\n", 0, start) + 1
    if pg[s:start].strip(): s = start
    return s, end + (1 if pg[end:end + 1] == "\n" else 0)


def has_text(area):
    """Empty text fields hold only formatting; the software leaves them out, so they stay where they are."""
    t = html.unescape("".join(re.findall(r"<text\b[^>]*>(.*?)</text>", area, flags=re.S)))
    t = t.replace("<![CDATA[", "").replace("]]>", "")
    return bool(re.sub(r"<[^>]+>|\s+", "", re.sub(r"<style.*?</style>", "", t, flags=re.S)))


def main():
    if len(sys.argv) != 3: sys.exit(__doc__)
    exp, tpl = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
    if not os.path.isfile(os.path.join(exp, "pages.json")): fail("no pages.json in " + exp)
    if not os.path.isfile(tpl): fail("no file " + tpl)
    plan = json.load(open(os.path.join(exp, "pages.json"), encoding="utf-8"))
    year = int(plan["year"]); pw, ph = plan["page_mm"]
    d = tempfile.mkdtemp()   # working copy, which may hold the template's photos: removed in any case
    try:
        tmp = os.path.join(d, "work.mcfx")
        fill(exp, tpl, tmp, plan, year, pw, ph)
        n = 1
        while True:   # "xb" never opens an existing file, so nothing is overwritten, not even through a link
            out = os.path.join(exp, "wall-calendar-%d%s.mcfx" % (year, "" if n == 1 else "-%d" % n))
            try:
                dst = open(out, "xb")
                break
            except FileExistsError:
                n += 1
        try:
            with dst, open(tmp, "rb") as src: shutil.copyfileobj(src, dst)
        except BaseException:
            os.remove(out)   # no half-written project under the final name
            raise
        print("Written: " + out)
    finally:
        shutil.rmtree(d, ignore_errors=True)


def fill(exp, tpl, tmp, plan, year, pw, ph):
    shutil.copyfile(tpl, tmp); db = sqlite3.connect(tmp)
    try:
        fill_db(db, exp, tpl, plan, year, pw, ph)
    finally:
        db.close()   # an open handle would keep the working copy from being removed on Windows


def fill_db(db, exp, tpl, plan, year, pw, ph):
    sizes = dict(db.execute("select Filename, length(Data) from Files where Filename in ('data.mcf', 'data.mcf~')"))
    row = db.execute("select Data from Files where Filename='data.mcf'").fetchone()
    if not row: fail("the template has no data.mcf")
    raw = row[0].split(b"\0", 1)[0]   # the document ends at the first NUL; older saves may follow it
    if raw.rfind(b"</fotobook>") < 0: fail("data.mcf of the template is incomplete")
    xml = raw[:raw.rfind(b"</fotobook>") + 11].decode("utf8")
    template_photos = set(re.findall(r'safecontainer:/([^"]+)"', xml))
    hm = re.search(r"<fotobook [^>]*>", xml)
    if not hm: fail("data.mcf of the template has no <fotobook> element")
    head = hm.group(0)
    head2, k = re.subn(r'startdatecalendarium="[^"]*"', 'startdatecalendarium="01.01.%d"' % year, head)
    if k != 1: fail("the template has no start date for the calendar")
    xml = xml.replace(head, head2, 1)

    want = {p["page"]: p for p in plan["pages"]}; seen = []
    now = int(time.time() * 1000); rels = []; blobs = []
    print("Export %s, page %g x %g mm -> template %s" % (exp, pw, ph, os.path.basename(tpl)))
    pages = list(re.finditer(r'<page pagenr="(\d+)" [^>]*type="(\w+)".*?</page>', xml, flags=re.S))
    for m in pages[::-1]:   # from the back, so earlier positions stay valid
        nr, kind, pg = int(m.group(1)), m.group(2), m.group(0); seen.append(nr)
        bs = re.search(r'<bundlesize height="([\d.]+)" width="([\d.]+)"/>', pg)
        if not bs or abs(float(bs.group(2)) - pw * 10) > 1 or abs(float(bs.group(1)) - ph * 10) > 1:
            fail("the page size of page %d does not match the export" % nr)
        old = [a.start() for a in re.finditer(r'<area areatype="(?:imagearea|smartlayoutarea)"', pg)]
        zs = [int(z) for z in re.findall(r'areatype="imagearea".*?zposition="(\d+)"', pg, flags=re.S)]
        if nr not in want:
            pg2 = re.sub(r'<image\b[^>]*\bfilename="[^"]*"[^>]*?(?:/>|>.*?</image>)', "<image/>", pg, flags=re.S)
            print("Page %2d (%s): not in the export, %d frames emptied" % (nr, kind, len(zs)))
        else:
            frames = want[nr]["frames"]
            cut = [area_block(pg, s) for s in old]
            if any(a[1] > b[0] for a, b in zip(cut, cut[1:])): fail("overlapping areas on page %d" % nr)
            first = cut[0][0] if cut else pg.index("</page>")
            for s, e in cut[::-1]: pg = pg[:s] + pg[e:]
            pg = pg[:first] + "\x00NEW\x00" + pg[first:]   # mark the place before zposition numbers change length
            if not zs: fail("page %d of the template has no photo frame" % nr)
            z0 = min(zs)
            others = [int(z) for z in re.findall(r'zposition="(\d+)"', pg) if int(z) > z0]
            if others and z0 + len(frames) - 1 >= min(others):   # make room in the stacking order
                d = z0 + len(frames) - min(others)
                pg = re.sub(r'zposition="(\d+)"', lambda q: 'zposition="%d"'
                            % (int(q.group(1)) + d if int(q.group(1)) > z0 else int(q.group(1))), pg)
            rects = [[v * 10 for v in f["mm"]] for f in frames]
            grid = []   # calendar areas and narrow design strips; full-page design layers are background
            for t, p in re.findall(r'<area areatype="(calendariumarea|svgarea)"[^>]*>\s*<position ([^>]*)/>', pg):
                r = tuple(float(re.search(k + r'="([-\d.e]+)"', p).group(1))
                          for k in ("left", "top", "width", "height"))
                if t != "svgarea" or (r[3] < ph * 10 * 0.9 and r[2] > pw * 10 * 0.5): grid.append(r)

            def move_text(q):   # a text field a photo covers goes below the photos; its text stays
                pos = q.group(2)
                g = lambda k: float(re.search(r'\b' + k + r'="([-\d.e]+)"', pos).group(1))
                tx, ty, tw, th = g("left"), g("top"), g("width"), g("height")
                hit = [r for r in rects if r[0] < tx + tw and tx < r[0] + r[2] and r[1] < ty + th and ty < r[1] + r[3]]
                if not hit: return q.group(0)
                top = max(r[1] + r[3] for r in hit) + 35
                if top + th > ph * 10: fail("no room for the text field below the photo on page %d" % nr)
                print("  Page %d: text field moved from %.1f-%.1f mm to %.1f-%.1f mm, below the photo; check it"
                      % (nr, ty / 10, (ty + th) / 10, top / 10, (top + th) / 10))
                if any(tx < cx + cw and cx < tx + tw and top < cy + chh and cy < top + th for cx, cy, cw, chh in grid):
                    print("  WARNING page %d: the moved text field now covers the calendar grid" % nr)
                return q.group(1) + re.sub(r'\btop="[^"]*"', 'top="%s"' % fmt(top), pos) + q.group(3)

            def per_text(q):
                a = q.group(0)
                if not has_text(a): print("  Page %d: text field is empty, left as it is" % nr); return a
                a2, k = re.subn(r'(<area areatype="textarea"[^>]*>\s*<position )([^>]*)(/>)', move_text, a, count=1)
                if not k: print("  Page %d: a text field could not be read and stays where it is; check it" % nr)
                return a2
            pg = re.sub(r'<area areatype="textarea".*?</area>', per_text, pg, flags=re.S)
            new = []
            for i, f in enumerate(frames):
                x, y, w, h = (v * 10 for v in f["mm"])
                for cx, cy, cw, chh in grid:
                    if x < cx + cw and cx < x + w and y < cy + chh and cy < y + h:
                        print("  WARNING page %d frame %d covers the calendar grid "
                              "(frame %.1f-%.1f mm, grid %.1f-%.1f mm)"
                              % (nr, f["frame"], y / 10, (y + h) / 10, cy / 10, (cy + chh) / 10))
                src = os.path.realpath(os.path.join(exp, f["photo"]))
                if not src.startswith(os.path.realpath(os.path.join(exp, "originals")) + os.sep):
                    fail("page %d frame %d: the photo is not in originals/" % (nr, f["frame"]))
                with Image.open(src) as im:   # reads the header only
                    if im.getexif().get(274, 1) != 1:   # export.py writes photos upright; others are not checked
                        fail(os.path.basename(src) + " is stored sideways; export it again with export.py")
                    iw, ih = im.size
                sc, left, top = cutout(iw, ih, w, h, f["crop"])
                base = re.sub(r"[^a-z0-9.]", "", os.path.basename(src).lower().replace("_", ""))
                cont = "".join(random.choice(string.ascii_lowercase + string.digits) for _ in range(8)) + "_1_" + base
                new.append("        " + image_area(cont, x, y, w, h, z0 + i, sc, left, top) + "\n")
                rels.append('        <foto id="file://%s">\n            <foto id="safecontainer:/%s" '
                            'nature="RELATIONSHIP_ONE_TO_ONE_COPY"/>\n        </foto>\n'
                            % (escape(src, {'"': "&quot;"}), cont))
                blobs.append((cont, src))
                print("Page %2d (%s) frame %d: %5.0f %5.0f %5.0f x %5.0f  photo %dx%d  "
                      "scale %.5f left %.1f top %.1f  %d dpi"
                      % (nr, kind, f["frame"], x, y, w, h, iw, ih, sc, left, top, f.get("dpi", 0)))
            pg2 = pg.replace("\x00NEW\x00", "".join(new), 1)
        xml = xml[:m.start()] + pg2 + xml[m.end():]

    if sorted(seen) != list(range(13)): fail("the template does not have exactly the pages 0 to 12 (%s)" % sorted(seen))
    if set(want) - set(seen): fail("pages %s of the export are missing in the template" % sorted(set(want) - set(seen)))
    rel = "<fotoRelationships>\n" + "".join(rels) + "    </fotoRelationships>" if rels else "<fotoRelationships/>"
    xml, k = re.subn(r"<fotoRelationships>.*?</fotoRelationships>|<fotoRelationships/>", lambda _: rel, xml,
                     count=1, flags=re.S)
    if k != 1: fail("the template has no fotoRelationships")
    if set(re.findall(r'safecontainer:/([^"]+)"', xml)) - {c for c, _ in blobs}:
        fail("the template still refers to old photos")
    if xml.count("file://") != len(rels): fail("the template still refers to old file paths")

    data = xml.encode("utf8") + b"\n\x00"
    if len(data) > min(sizes.values()): fail("the XML no longer fits into data.mcf")
    keep = {"data.mcf", "data.mcf~", "folderid.xml"}
    gone = [r[0] for r in db.execute("select Filename from Files") if r[0] not in keep]
    other = sorted(set(gone) - template_photos)
    if other: print("Also removed from the copy (not referenced as a photo): " + ", ".join(other))
    db.executemany("delete from Files where Filename=?", [(g,) for g in gone])
    for name, size in sizes.items():   # the backup copy gets the same content, each padded to its own size
        db.execute("update Files set Data=? where Filename=?", (data + b"\xfb" * (size - len(data)), name))
    for cont, src in blobs:
        with open(src, "rb") as fh:
            db.execute("insert into Files(Filename,Data,LastModified) values(?,?,?)", (cont, fh.read(), now))
    db.commit(); db.execute("vacuum")
    print("%d old files removed, %d photos added." % (len(gone), len(blobs)))


if __name__ == "__main__": main()

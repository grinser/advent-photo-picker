"""Spike: learn from old photo calendar and photo book projects (.mcf, .mcfx, .xmcf).

Reads only the project structure and the photos' metadata (EXIF date, size). It prints numbers only:
no paths, no file names, no texts from the projects. The per-photo details it needs for a later step
(which originals made it into a calendar) go to work/learn/ next to the repo, which git ignores.

    python spike/learn-from-projects/learn.py ~/Pictures            # report
    python spike/learn-from-projects/learn.py ~/Pictures --schema   # plus the XML structure (tags and attribute names)

Standard library plus Pillow (already in requirements.txt). No network.
"""
import argparse, collections, datetime, hashlib, io, json, os, re, sqlite3, statistics, sys, zipfile
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import common   # noqa: E402  (blocks the network on import)

try:
    from PIL import Image
    try:
        import pillow_heif
        pillow_heif.register_heif_opener()
    except Exception:
        pass
except ImportError:
    Image = None

EXTS = (".mcf", ".mcfx", ".xmcf")
SKIP_DIRS = (".photoslibrary", ".photolibrary", ".aplibrary", ".lrdata", ".git", "node_modules")
SAFE_ATTRS = re.compile(r"product|version|format|articleconfig|type", re.I)   # attribute values we may print
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "work", "learn")


# ---------- finding and opening projects ----------

DENIED = []


def find_projects(roots):
    for root in roots:
        for d, dirs, files in os.walk(os.path.expanduser(root), onerror=DENIED.append):
            dirs[:] = [x for x in dirs if not x.endswith(SKIP_DIRS) and not x.endswith("_mcf-Dateien") and not x.startswith(".")]
            for f in files:
                if f.lower().endswith(EXTS) and not f.startswith("._"):
                    yield os.path.join(d, f)


def open_project(path):
    """Returns (xml_bytes, container) where container maps a stored file name to a callable that gives its bytes."""
    low = path.lower()
    with open(path, "rb") as fh:
        head = fh.read(16)
    if head.startswith(b"SQLite format 3"):
        return open_sqlite(path)
    if zipfile.is_zipfile(path):
        return open_zip(path)
    if low.endswith(".mcf") or head.lstrip().startswith(b"<"):
        data = open(path, "rb").read()
        folder = path[:-4] + "_mcf-Dateien"
        cont = {}
        if os.path.isdir(folder):
            for f in os.listdir(folder):
                cont[f] = (lambda p=os.path.join(folder, f): p)
        return data, cont
    raise ValueError("unknown container")


def open_sqlite(path):
    """CEWE splits big files into several rows (4 MiB each): the parts of one name are joined in order."""
    db = sqlite3.connect("file:" + path + "?mode=ro&immutable=1", uri=True)
    parts = collections.defaultdict(list)   # (table, blob column, name) -> [(order, rowid)]
    for (table,) in db.execute("select name from sqlite_master where type='table'"):
        cols = [r[1] for r in db.execute(f'pragma table_info("{table}")')]
        for row in db.execute(f'select rowid, * from "{table}"'):
            rowid, vals = row[0], row[1:]
            name = next((v for v in vals if isinstance(v, str) and "." in v[-6:]), None)
            blob_i = next((i for i, v in enumerate(vals) if isinstance(v, (bytes, memoryview))), None)
            if name is None or blob_i is None:
                continue
            ints = tuple(v for v in vals if isinstance(v, int))
            parts[(table, cols[blob_i], name)].append((ints, rowid))

    def ordered(rows):
        # an integer column whose values differ within the group is the part number; else the row order
        for k in range(len(rows[0][0])):
            vals = [r[0][k] if k < len(r[0]) else None for r in rows]
            if len(rows) > 1 and None not in vals and len(set(vals)) == len(rows):
                return [r[1] for r in sorted(rows, key=lambda r: r[0][k])]
        return sorted(r[1] for r in rows)

    def joined(table, col, rowids):
        return b"".join(bytes(db.execute(f'select "{col}" from "{table}" where rowid=?', (r,)).fetchone()[0])
                        for r in rowids)

    xml, cont = None, {}
    for (table, col, name), rows in parts.items():
        rowids = ordered(rows)
        if name.lower().endswith(".mcf"):
            xml = xml or []
            xml.append(joined(table, col, rowids))
        else:
            cont[os.path.basename(name)] = (lambda t=table, c=col, r=rowids: joined(t, c, r))
    if xml is None:
        raise ValueError("no .mcf inside")
    shape = []
    for (table,) in db.execute("select name from sqlite_master where type='table'"):
        cols = [f"{r[1]}:{r[2]}" for r in db.execute(f'pragma table_info("{table}")')]
        n = db.execute(f'select count(*) from "{table}"').fetchone()[0]
        shape.append(f"{table}({', '.join(cols)}) {n} Zeilen")
    SHAPE[path] = "; ".join(shape) + f"; .mcf-Teile {[len(v) for (t, c, nm), v in parts.items() if nm.lower().endswith('.mcf')]}"
    return xml, cont


SHAPE = {}


def as_xml(data):
    """Unpacks and cleans the stored .mcf bytes. Several candidates: the first that parses wins."""
    import gzip, zlib
    cands = data if isinstance(data, list) else [data]
    errors = []
    for raw in sorted(cands, key=len, reverse=True):
        for step in (lambda b: b, gzip.decompress, zlib.decompress, lambda b: zlib.decompress(b, -15)):
            try:
                b = step(raw)
            except Exception:
                continue
            if b[:2] in (b"\xff\xfe", b"\xfe\xff"):
                b = b.decode("utf-16").encode("utf-8")
            i = b.find(b"<")
            if i < 0:
                continue
            # the document ends at the first NUL; after it can follow the rest of an older, longer save
            b = b[i:].split(b"\x00", 1)[0].rstrip(b" \r\n\t")
            try:
                return ET.fromstring(b)
            except ET.ParseError as e:
                err = e
            # some files are padded to a fixed size, and the padding can hide the rest of an older, longer save:
            # cut after the FIRST closing tag of the root element
            m = re.search(rb"<([A-Za-z_][\w.:-]*)[\s>/]", re.sub(rb"<\?.*?\?>|<!--.*?-->", b"", b[:4096], flags=re.S))
            end = b.find(b"</" + m.group(1) + b">") if m else -1
            if end > 0:
                b = b[:end + len(m.group(1)) + 3]
                try:
                    return ET.fromstring(b)
                except ET.ParseError as e2:
                    err = e2
                # last resort: drop bytes XML does not allow (control characters, broken UTF-8)
                text = b.decode("utf-8", errors="replace")
                text = re.sub("[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", "", text)
                try:
                    root = ET.fromstring(text.encode("utf-8"))
                    REPAIRED.append(1)
                    return root
                except ET.ParseError as e3:
                    err = e3
            tail = b[len(b) - 16:].hex() if len(b) > 16 else ""
            errors.append(f"{err} | Anfang {raw[:4].hex()} Länge {len(raw)} | Ende-Tag {'ja' if end > 0 else 'nein'} "
                          f"| letzte 16 Bytes {tail}")
    DIAG.extend(errors[:1] or [f"kein XML | Anfang {cands[0][:4].hex()} Länge {len(cands[0])}"])
    raise ET.ParseError("no parsable .mcf")


DIAG = []
REPAIRED = []


def open_zip(path):
    z = zipfile.ZipFile(path)
    names = z.namelist()
    mcf = next((n for n in names if n.lower().endswith(".mcf")), None)
    if mcf is None:
        raise ValueError("no .mcf inside")
    cont = {os.path.basename(n): (lambda n=n: z.read(n)) for n in names if not n.endswith("/") and n != mcf}
    return z.read(mcf), cont


# ---------- reading the XML ----------

def num(el, key):
    try:
        return float(el.get(key))
    except (TypeError, ValueError):
        return None


def local(tag):
    return tag.split("}")[-1].lower()


def walk_pages(root):
    """Yields (page_element, [area elements]). Falls back to the root as one page if there is no <page>."""
    pages = [e for e in root.iter() if local(e.tag) == "page"]
    if not pages:
        pages = [root]
    for p in pages:
        yield p, [e for e in p.iter() if local(e.tag) == "area"]


def area_info(area):
    info = {"type": (area.get("areatype") or area.get("type") or "?").lower()}
    for e in area.iter():
        t = local(e.tag)
        if t == "position" and "pos" not in info:
            info["pos"] = {k: num(e, k) for k in ("left", "top", "width", "height", "rotation")}
        elif t == "cutout" and "cut" not in info:
            info["cut"] = {k: num(e, k) for k in ("left", "top", "scale")}
        if e.get("filename") and "file" not in info:
            info["file"] = e.get("filename")
            info["file_tag"] = t
        for k, v in e.attrib.items():   # an absolute path anywhere in the area is a link to an original
            if isinstance(v, str) and (v.startswith(("/", "file:")) or re.match(r"^[A-Za-z]:[\\/]", v)) and "orig" not in info:
                info["orig"], info["orig_attr"] = v, t + "@" + k
    if info["type"] == "?" and "file" in info:
        info["type"] = "imagearea"
    return info


# ---------- photo metadata ----------

def photo_meta(src):
    """src: a path or bytes. Returns dict with w, h (as shown, EXIF rotation applied), date, key."""
    if Image is None:
        return None
    try:
        fh = open(src, "rb") if isinstance(src, str) else io.BytesIO(src)
        with fh:
            head = fh.read(1 << 16)
            fh.seek(0)
            im = Image.open(fh)
            w, h = im.size
            ex = im.getexif()
            if ex.get(0x0112) in (5, 6, 7, 8):
                w, h = h, w
            sub = ex.get_ifd(0x8769) if hasattr(ex, "get_ifd") else {}
            raw = sub.get(0x9003) or ex.get(0x0132)
        date = None
        if raw:
            try:
                date = datetime.datetime.strptime(str(raw).strip()[:19], "%Y:%m:%d %H:%M:%S")
            except ValueError:
                pass
        key = (str(raw) + f"|{w}x{h}") if raw else hashlib.sha1(head).hexdigest()
        return {"w": w, "h": h, "date": date, "key": key}
    except Exception:
        return None


def resolve(info, cont, project_dir, imagedir=None):
    """Finds the photo for an area: the linked original first, then the copy in the project."""
    if info.get("orig"):
        p = info["orig"][7:] if info["orig"].startswith("file://") else info["orig"]
        if os.path.isfile(p):
            return "original", p
    f = info.get("file")
    if f:
        base = os.path.basename(f.replace("\\", "/").split(":", 1)[-1])
        if f.startswith("/") and os.path.isfile(f):
            return "original", f
        rel = os.path.join(project_dir, f)
        if not f.startswith(("safecontainer:", "/")) and os.path.isfile(rel):
            return "original", rel
        if imagedir:   # <fotobook imagedir="..."> names the folder of the originals
            d = imagedir[7:] if imagedir.startswith("file://") else imagedir
            d = d if os.path.isabs(d) else os.path.join(project_dir, d)
            cand = os.path.join(d, base)
            if os.path.isfile(cand):
                return "original", cand
        if base in cont:
            src = cont[base]()
            return "copy", src
    return None, None


# ---------- analysis ----------

def orient(w, h):
    if not w or not h:
        return "?"
    r = w / h
    return "quer" if r > 1.05 else "hoch" if r < 0.95 else "quadrat"


def project_date(root):
    """Creation date stored in the project (savetime or creationDate), if any."""
    for e in root.iter():
        for k in ("creationDate", "savetime"):
            v = e.get(k)
            if not v:
                continue
            if v.isdigit():
                try:
                    return datetime.datetime.fromtimestamp(int(v) / (1000 if len(v) > 11 else 1))
                except (ValueError, OSError):
                    continue
            for fmt in ("%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S", "%d.%m.%Y %H:%M:%S", "%Y-%m-%d"):
                try:
                    return datetime.datetime.strptime(v[:19], fmt)
                except ValueError:
                    pass
    return None


def analyse(path, schema):
    xml, cont = open_project(path)
    root = as_xml(xml)
    for e in root.iter():
        schema[local(e.tag)].update(e.attrib.keys())
    proj = {
        "root": local(root.tag),
        "product": {k: v for k, v in root.attrib.items() if SAFE_ATTRS.search(k)},
        "saved": project_date(root) or datetime.datetime.fromtimestamp(os.path.getmtime(path)),
        "pages": [],
        "contained": len(cont),
    }
    for page, areas in walk_pages(root):
        pg = {"nr": page.get("pagenr"), "type": page.get("type"), "images": [], "texts": 0, "other": 0}
        for a in areas:
            info = area_info(a)
            if "text" in info["type"]:
                pg["texts"] += 1
                continue
            if "image" not in info["type"] and "file" not in info:
                pg["other"] += 1
                continue
            kind, src = resolve(info, cont, os.path.dirname(path), root.get("imagedir"))
            meta = photo_meta(src) if src is not None else None
            img = {"area": info, "source": kind, "meta": meta,
                   "path": src if kind == "original" else None}
            pg["images"].append(img)
        proj["pages"].append(pg)
    return proj


def crop_numbers(img):
    """Visible share of the photo and crop centre (0..1), assuming CEWE units: photo px * scale = frame units."""
    pos, cut, m = img["area"].get("pos"), img["area"].get("cut"), img["meta"]
    if not (pos and cut and m and cut.get("scale") and pos.get("width") and pos.get("height")):
        return None
    s = cut["scale"]
    pw, ph = m["w"] * s, m["h"] * s
    vis = (pos["width"] * pos["height"]) / (pw * ph)
    cx = (-(cut.get("left") or 0) + pos["width"] / 2) / pw
    cy = (-(cut.get("top") or 0) + pos["height"] / 2) / ph
    return vis, cx, cy


def pct(n, d):
    return f"{100 * n / d:.0f} %" if d else "-"


def med(xs):
    return f"{statistics.median(xs):.2f}" if xs else "-"


def report(projects, schema, show_schema):
    P = print
    P(f"\n{len(projects)} Projekte gelesen\n")
    seen = collections.defaultdict(set)   # photo key -> project labels
    for p in projects:
        imgs = [i for pg in p["pages"] for i in pg["images"]]
        for i in imgs:
            if i["meta"]:
                seen[i["meta"]["key"]].add(p["label"])

    for p in projects:
        pages = p["pages"]
        imgs = [i for pg in pages for i in pg["images"]]
        prod = ", ".join(f"{k}={v}" for k, v in p["product"].items()) or "(kein Produktname)"
        P(f"== {p['label']}  gespeichert {p['saved']:%Y-%m}  {prod}")
        P(f"   Seiten {len(pages)}, Bildrahmen {len(imgs)}, Textrahmen {sum(pg['texts'] for pg in pages)}, "
          f"Bilder im Projekt {p['contained']}")
        hist = collections.Counter(len(pg["images"]) for pg in pages)
        P("   Bilder pro Seite: " + ", ".join(f"{k}×{v}" for k, v in sorted(hist.items())))
        types = collections.Counter(pg["type"] or "?" for pg in pages)
        P("   Seitentypen: " + ", ".join(f"{k} {v}" for k, v in types.most_common()))
        src = collections.Counter(i["source"] or "nicht gefunden" for i in imgs)
        P("   Fotoquelle: " + ", ".join(f"{k} {v}" for k, v in src.most_common()))
        fo = collections.Counter(orient(i["area"].get("pos", {}).get("width"), i["area"].get("pos", {}).get("height")) for i in imgs)
        P("   Rahmen: " + ", ".join(f"{k} {v}" for k, v in fo.most_common()))
        pairs = [(orient(i["meta"]["w"], i["meta"]["h"]), orient(i["area"]["pos"]["width"], i["area"]["pos"]["height"]))
                 for i in imgs if i["meta"] and i["area"].get("pos")]
        P(f"   Foto passt zur Rahmenform: {pct(sum(a == b for a, b in pairs), len(pairs))} von {len(pairs)}")
        crops = [c for c in (crop_numbers(i) for i in imgs) if c]
        if crops:
            vis = [c[0] for c in crops]
            odd = sum(v > 1.05 for v in vis)
            P(f"   Ausschnitt: sichtbar (Median) {med(vis)} des Fotos, Mitte x {med([c[1] for c in crops])} "
              f"y {med([c[2] for c in crops])}" + (f"  ({odd} unplausibel, Einheiten prüfen)" if odd else ""))
        dates = [i["meta"]["date"] for i in imgs if i["meta"] and i["meta"]["date"]]
        if dates:
            age = [(p["saved"] - d).days / 30.4 for d in dates]
            P(f"   Aufnahmedatum: {min(dates):%Y-%m} bis {max(dates):%Y-%m}, Alter beim Speichern Median {med(age)} Monate")
            # page order vs. photo month (for calendars: does page k show month k?)
            normal = [pg for pg in pages if pg["images"] and "cover" not in (pg["type"] or "")]
            diffs = collections.Counter()
            for k, pg in enumerate(normal):
                for i in pg["images"]:
                    if i["meta"] and i["meta"]["date"]:
                        diffs[(i["meta"]["date"].month - 1 - k) % 12] += 1
            P("   Aufnahmemonat minus Seitenposition (0 = Foto aus dem Monat der Seite, Titel nicht gezählt): "
              + ", ".join(f"{k:+d}:{v}" for k, v in sorted(diffs.items())))
        rep = sum(1 for i in imgs if i["meta"] and len(seen[i["meta"]["key"]]) > 1)
        P(f"   Fotos, die auch in einem anderen Projekt vorkommen: {rep}")
        P("")

    if show_schema:
        P("== XML-Struktur (Tags und Attributnamen, ohne Werte)")
        for tag, attrs in sorted(schema.items()):
            P(f"   <{tag}> " + " ".join(sorted(attrs)))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("roots", nargs="*", default=["~/Pictures"])
    ap.add_argument("--schema", action="store_true", help="also print the XML structure (no values)")
    ap.add_argument("--out", default=OUT, help="folder for the per-photo details (never printed)")
    a = ap.parse_args()
    for r in a.roots:
        common.outside_photos(a.out, os.path.expanduser(r))
    if Image is None:
        print("Pillow fehlt: ohne Fotodaten gibt es nur Layout-Zahlen.", file=sys.stderr)

    paths = sorted(set(find_projects(a.roots)), key=os.path.getmtime)
    schema = collections.defaultdict(set)
    projects, failed = [], collections.Counter()
    for path in paths:
        try:
            p = analyse(path, schema)
        except Exception as e:
            failed[type(e).__name__] += 1
            if path in SHAPE:
                DIAG.append("Tabellen: " + SHAPE[path])
            continue
        p["label"] = f"P{len(projects) + 1:02d}"
        p["ext"] = os.path.splitext(path)[1].lower()
        p["file"] = path
        projects.append(p)
    exts = collections.Counter(os.path.splitext(x)[1].lower() for x in paths)
    print("Gefunden: " + (", ".join(f"{k} {v}" for k, v in exts.items()) or "nichts"))
    for d in DIAG:
        print("   Grund: " + d)
    if REPAIRED:
        print(f"Repariert (ungültige Zeichen entfernt): {len(REPAIRED)}")
    if DENIED:
        print(f"Ordner ohne Zugriff: {len(DENIED)} (macOS: dem Terminal Zugriff auf den Bilder-Ordner geben)")
    if failed:
        print("Nicht lesbar: " + ", ".join(f"{k} {v}" for k, v in failed.items()))
    report(projects, schema, a.schema)

    os.makedirs(a.out, exist_ok=True)
    rows = []
    for p in projects:
        for n, pg in enumerate(p["pages"]):
            for i in pg["images"]:
                m = i["meta"] or {}
                rows.append({"project": p["label"], "project_file": p["file"], "page": n, "page_type": pg["type"],
                             "images_on_page": len(pg["images"]), "source": i["source"], "original": i["path"],
                             "w": m.get("w"), "h": m.get("h"), "date": m["date"].isoformat() if m.get("date") else None,
                             "key": m.get("key"), "frame": i["area"].get("pos"), "cutout": i["area"].get("cut")})
    out = os.path.join(a.out, "used_photos.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(rows, fh, ensure_ascii=False, indent=1)
    print(f"Details für den nächsten Schritt: {len(rows)} Einträge in work/learn/used_photos.json (bleibt lokal)")


if __name__ == "__main__":
    main()

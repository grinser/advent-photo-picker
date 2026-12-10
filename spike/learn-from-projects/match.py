"""Spike, step 2: find the original of every photo used in an old project, by image similarity.

The projects only hold copies of the photos. This script hashes each copy and every photo in the given
folders (perceptual hash, ImageHash) and pairs them. It prints numbers only. The pairs go to
work/learn/matches.json for the next step; the hashes are cached in work/learn/hash_cache.json, so a
second run is fast.

    python spike/learn-from-projects/match.py ~/Pictures

Projects are searched in the same folders. Needs Pillow, ImageHash and numpy (all in requirements.txt).
"""
import argparse, collections, datetime, io, json, multiprocessing, os, sys, time
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import learn   # noqa: E402  (also imports common, which blocks the network)

import numpy as np   # noqa: E402
import imagehash   # noqa: E402
from PIL import Image, ImageOps   # noqa: E402

PHOTO_EXTS = (".jpg", ".jpeg", ".heic", ".heif", ".png", ".tif", ".tiff", ".webp")
NEAR = 8   # max. differing bits of 64 for "same photo"


def hash_photo(src):
    """src: path or bytes. Returns (hash as int, date iso or None, w, h) or None."""
    try:
        im = Image.open(src if isinstance(src, str) else io.BytesIO(src))
        w, h = im.size
        ex = im.getexif()
        if ex.get(0x0112) in (5, 6, 7, 8):
            w, h = h, w
        sub = ex.get_ifd(0x8769) if hasattr(ex, "get_ifd") else {}
        raw = sub.get(0x9003) or ex.get(0x0132)
        date = None
        if raw:
            try:
                date = datetime.datetime.strptime(str(raw).strip()[:19], "%Y:%m:%d %H:%M:%S").isoformat()
            except ValueError:
                pass
        if im.format == "JPEG":
            im.draft("RGB", (256, 256))
        im = ImageOps.exif_transpose(im)
        return int(str(imagehash.phash(im)), 16), date, w, h
    except Exception:
        return None


def _hash_job(path):
    return path, hash_photo(path)


def library(roots):
    for root in roots:
        for d, dirs, files in os.walk(os.path.expanduser(root), onerror=learn.DENIED.append):
            dirs[:] = [x for x in dirs if not x.endswith(learn.SKIP_DIRS) and not x.endswith("_mcf-Dateien")
                       and not x.startswith(".")]
            for f in files:
                if f.lower().endswith(PHOTO_EXTS) and not f.startswith("._"):
                    yield os.path.join(d, f)


def hash_library(paths, cache_file):
    cache = json.load(open(cache_file)) if os.path.exists(cache_file) else {}
    todo, out = [], {}
    for p in paths:
        try:
            st = os.stat(p)
        except OSError:
            continue
        sig = [st.st_mtime, st.st_size]
        c = cache.get(p)
        if c and c[:2] == sig:
            if c[2] is not None:
                out[p] = c[2:]
        else:
            todo.append((p, sig))
    print(f"Fotos im Ordner: {len(paths)}, neu zu berechnen: {len(todo)}", flush=True)
    t0, sigs = time.time(), dict(todo)
    with multiprocessing.Pool() as pool:
        for n, (p, r) in enumerate(pool.imap_unordered(_hash_job, [t[0] for t in todo], chunksize=16), 1):
            cache[p] = sigs[p] + (list(r) if r else [None])
            if r:
                out[p] = list(r)
            if n % 1000 == 0:
                print(f"  {n} von {len(todo)} ({time.time() - t0:.0f} s)", flush=True)
                json.dump(cache, open(cache_file, "w"))
    json.dump(cache, open(cache_file, "w"))
    return out


def popcount(x):
    return np.unpackbits(x.view(np.uint8).reshape(-1, 8), axis=1).sum(axis=1)


def copies(roots):
    """Yields (label, product, page index, page type, hash-tuple) for every photo copy in every project."""
    paths = sorted(set(learn.find_projects(roots)), key=os.path.getmtime)
    n = 0
    for path in paths:
        try:
            xml, cont = learn.open_project(path)
            root = learn.as_xml(xml)
        except Exception:
            continue
        n += 1
        label = f"P{n:02d}"
        product = root.get("productname") or "?"
        for k, (page, areas) in enumerate(learn.walk_pages(root)):
            for a in areas:
                info = learn.area_info(a)
                if "image" not in info["type"] and "file" not in info:
                    continue
                kind, src = learn.resolve(info, cont, os.path.dirname(path), root.get("imagedir"))
                h = hash_photo(src) if src is not None else None
                name = os.path.basename((info.get("file") or "").replace("\\", "/").split(":", 1)[-1])
                yield label, product, k, page.get("type"), h, name


def wider_search(rows, per_proj, lib, folders, done_roots):
    """Missing originals: find files with the copy's name (or stem) elsewhere, accept them if the hash agrees."""
    missing = [r for r in rows if not r["original"] and r.get("copy_name")]
    if not missing:
        return
    want = collections.defaultdict(list)
    for r in missing:
        n = r["copy_name"].lower()
        want[n].append(r)
        want[os.path.splitext(n)[0]].append(r)
    home = os.path.realpath(os.path.expanduser("~"))
    skip_top = {os.path.join(home, "Library")}
    found, where, looked = 0, collections.Counter(), 0
    for folder in folders:
        for d, dirs, files in os.walk(os.path.expanduser(folder), onerror=learn.DENIED.append):
            rd = os.path.realpath(d)
            dirs[:] = [x for x in dirs if not x.startswith(".") and not x.endswith(learn.SKIP_DIRS)
                       and os.path.join(rd, x) not in skip_top]
            for f in files:
                fl = f.lower()
                hits = want.get(fl, []) + want.get(os.path.splitext(fl)[0], [])
                hits = list({id(r): r for r in hits if not r["original"]}.values())
                if not hits or not fl.endswith(PHOTO_EXTS):
                    continue
                p = os.path.join(d, f)
                looked += 1
                h = hash_photo(p)
                if not h:
                    continue
                for r in hits:
                    if r["copy_hash"] is None:   # copy missing in the project: the name is all we have
                        if p not in r.setdefault("name_only", []):
                            r["name_only"].append(p)
                        continue
                    if bin(h[0] ^ r["copy_hash"]).count("1") <= NEAR and not r["original"]:
                        r.update(original=p, distance=bin(h[0] ^ r["copy_hash"]).count("1"), candidates=1, wider=1)
                        lib[p] = list(h)
                        per_proj[r["project"]]["kein Original gefunden"] -= 1
                        per_proj[r["project"]]["Original gefunden (erweiterte Suche)"] += 1
                        found += 1
                        rel = os.path.relpath(rd, home)
                        where["Laufwerk" if rd.startswith("/Volumes/") else "~/" + rel.split(os.sep)[0] if not rel.startswith("..") else "anderswo"] += 1
    name_only = [r for r in missing if r.get("name_only")]
    for r in name_only:
        if len(r["name_only"]) == 1:   # unique name: use it, but mark it as uncertain
            r.update(original=r["name_only"][0], uncertain=1)
            lib[r["original"]] = list(hash_photo(r["original"]) or [0, None, None, None])
    print(f"Ohne Kopie im Projekt: {sum(1 for r in missing if r['copy_hash'] is None)}, Name eindeutig gefunden "
          f"{sum(1 for r in name_only if len(r['name_only']) == 1)}, mehrdeutig {sum(1 for r in name_only if len(r['name_only']) > 1)}"
          " (nur Name, unsicher, fürs Lernen nicht verwendet)")
    print(f"Erweiterte Suche: {len(missing)} fehlende, {looked} Dateien mit passendem Namen geprüft, {found} gefunden"
          + (" (" + ", ".join(f"{k} {v}" for k, v in where.most_common()) + ")" if where else ""))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("roots", nargs="*", default=["~/Pictures"])
    ap.add_argument("--out", default=learn.OUT)
    ap.add_argument("--wider", nargs="*", default=None, metavar="FOLDER",
                    help="look for missing originals by file name in these folders too (default with no folder: ~ and /Volumes)")
    a = ap.parse_args()
    for r in a.roots:
        learn.common.outside_photos(a.out, os.path.expanduser(r))
    os.makedirs(a.out, exist_ok=True)

    used = list(copies(a.roots))
    print(f"Fotos in Projekten: {len(used)}, davon lesbar: {sum(1 for u in used if u[4])}", flush=True)
    lib = hash_library(sorted(set(library(a.roots))), os.path.join(a.out, "hash_cache.json"))
    if learn.DENIED:
        print(f"Ordner ohne Zugriff: {len(learn.DENIED)}")
    lib_paths = list(lib)
    lib_h = np.array([lib[p][0] for p in lib_paths], dtype=np.uint64) if lib_paths else np.zeros(0, np.uint64)

    # pair each copy with its original
    rows, per_proj = [], collections.defaultdict(collections.Counter)
    products = {}
    for label, product, k, ptype, h, cname in used:
        products[label] = product
        c = per_proj[label]
        c["Fotos"] += 1
        if not h:
            c["Kopie nicht lesbar"] += 1
            rows.append({"project": label, "page": k, "page_type": ptype, "original": None, "copy_hash": None,
                         "copy_name": cname})
            continue
        d = popcount(lib_h ^ np.uint64(h[0])) if len(lib_h) else np.zeros(0)
        cand = np.nonzero(d <= NEAR)[0]
        if not len(cand):
            c["kein Original gefunden"] += 1
            rows.append({"project": label, "page": k, "page_type": ptype, "original": None, "copy_hash": h[0],
                         "copy_name": cname})
            continue
        best = max(cand, key=lambda i: (lib[lib_paths[i]][2] or 0) * (lib[lib_paths[i]][3] or 0))
        c["Original gefunden"] += 1
        if len(cand) > 1:
            c["mehrere Kandidaten"] += 1
        rows.append({"project": label, "page": k, "page_type": ptype, "original": lib_paths[best],
                     "distance": int(d[best]), "candidates": int(len(cand)), "copy_hash": h[0], "copy_name": cname})

    if a.wider is not None:
        wider_search(rows, per_proj, lib, a.wider or ["~", "/Volumes"], a.roots)

    print(f"\n{len(per_proj)} Projekte\n")
    for label, c in per_proj.items():
        print(f"== {label} {products[label]}: " + ", ".join(f"{k} {v}" for k, v in c.items() if v))

    # repeats between projects, from the copies themselves
    hs = [(r["project"], r["copy_hash"]) for r in rows if r["copy_hash"] is not None]
    pairs = collections.Counter()
    for i in range(len(hs)):
        for j in range(i + 1, len(hs)):
            if hs[i][0] != hs[j][0] and bin(hs[i][1] ^ hs[j][1]).count("1") <= NEAR:
                pairs[tuple(sorted((hs[i][0], hs[j][0])))] += 1
    print("\nGleiche Fotos in zwei Projekten: " + (", ".join(f"{a}+{b} {n}" for (a, b), n in sorted(pairs.items())) or "keine"))

    # chosen vs. everything from the same time, per project
    print("\nGewählt im Vergleich zu allen Fotos desselben Zeitraums:")
    lib_dates = {p: v[1] for p, v in lib.items() if v[1]}
    for label in per_proj:
        mine = [r for r in rows if r["project"] == label and r["original"] and not r.get("uncertain")]
        dates = sorted(lib[r["original"]][1] for r in mine if lib[r["original"]][1])
        if len(dates) < 5:
            continue
        lo, hi = dates[len(dates) // 20], dates[-1 - len(dates) // 20]   # ignore stray old photos
        pool = [p for p, dt in lib_dates.items() if lo <= dt <= hi]
        chosen = {r["original"] for r in mine}

        def portrait(ps):
            ps = [p for p in ps if lib[p][2] and lib[p][3]]
            return f"{100 * sum(lib[p][3] > lib[p][2] for p in ps) / len(ps):.0f} %" if ps else "-"
        print(f"   {label} {products[label]}: Zeitraum {lo[:7]} bis {hi[:7]}, {len(chosen)} von {len(pool)} Fotos gewählt "
              f"({100 * len(chosen) / max(len(pool), 1):.1f} %), Hochformat gewählt {portrait(chosen)} "
              f"gegenüber allen {portrait(pool)}")

    out = os.path.join(a.out, "matches.json")
    json.dump(rows, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\nPaare für den nächsten Schritt: work/learn/matches.json ({len(rows)} Einträge, bleibt lokal)")


if __name__ == "__main__":
    main()

"""Wall calendar part of export.py: one folder per page with each photo cut to its frame, the whole photos in
originals/, and pages.json for a script that fills the photo service's project file. export.py calls export_wall()."""
import os, sys, json, math, shutil, subprocess, unicodedata
from PIL import Image, ImageOps
from common import source_path

MONTHS = ["cover", "january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
          "november", "december"]
DPI_GOOD, DPI_OK = 210, 120   # the same limits as the page (WALL_DPI in app/wall.js)
Z_MAX = 3                     # the largest zoom the page allows (app/wallpage.js)


def read_args(args):
    """Year, page size in mm and the slots from the command line. Exits with a message on anything it can't read."""
    def bad(a):
        sys.exit("Can't read " + a + ". Copy the whole command from the page's export dialog. Nothing was changed.")
    year, page, slots = None, None, []
    for a in args:
        if a.startswith("--wall="):
            year = a[len("--wall="):]
            if not (len(year) == 4 and year.isascii() and year.isdigit()): bad(a)
        elif a.startswith("--page-mm="):
            try:
                page = [float(v) for v in a[len("--page-mm="):].split(",")]
            except ValueError:
                bad(a)
            if len(page) != 2 or not all(math.isfinite(v) and v > 0 for v in page): bad(a)
        elif a.startswith("--slot="):
            try:
                where, rect, crop, name = a[len("--slot="):].split("=", 3)
                pp, k = where.split(".")
                pp, k = int(pp), int(k)
                rect = [float(v) for v in rect.split(",")]
                x, y, z = (float(v) for v in crop.split(","))
            except ValueError:
                bad(a)
            if not (0 <= pp <= 12 and 1 <= k <= 9 and len(rect) == 4 and name and all(0 <= v <= 1 for v in rect)
                    and min(rect[2:]) > 0 and all(math.isfinite(v) for v in (x, y, z))): bad(a)
            slots.append({"page": pp, "frame": k, "rect": rect, "x": min(100.0, max(0.0, x)),
                          "y": min(100.0, max(0.0, y)), "z": min(float(Z_MAX), max(1.0, z)), "name": name})
        else:
            bad(a)
    if not year or not page: sys.exit("The command misses --wall or --page-mm. Copy the whole command from the page's "
                                      "export dialog. Nothing was changed.")
    if not slots: sys.exit("Nothing to export: no photo lies on a page yet.")
    seen = set()
    for s in slots:
        if (s["page"], s["frame"]) in seen: sys.exit("Frame %d on page %02d appears twice. Nothing was changed." % (s["frame"], s["page"]))
        seen.add((s["page"], s["frame"]))
    return year, page, sorted(slots, key=lambda s: (s["page"], s["frame"]))


def crop_box(W, H, frame_ar, x, y, z):
    """The part of a W x H photo the frame shows, as fractions [left, top, width, height]. The page fills the frame
    (object-fit: cover), moves the photo with object-position x% y% and zooms by z around that same point, so the
    visible part is (cover share / z) wide and its left edge sits at x% of the rest."""
    b = W / H
    cw, ch = (frame_ar / b, 1.0) if b > frame_ar else (1.0, b / frame_ar)
    w, h = cw / z, ch / z
    return [(1 - w) * x / 100, (1 - h) * y / 100, w, h]


def stem(name):
    base = unicodedata.normalize("NFC", os.path.splitext(name.split("/")[-1])[0])
    return "".join(c if c.isalnum() or c in "-_" else "_" for c in base)


def inside(path, folder):
    p, f = os.path.realpath(path), os.path.realpath(folder)
    return p == f or p.startswith(f.rstrip(os.sep) + os.sep)


def found(name, src, extra):
    try:
        return os.path.exists(source_path(name, src, extra))
    except (KeyError, ValueError):   # "@label/..." with a label that is not in EXTRA
        return False


def export_wall(args, out, src, extra):
    year, page_mm, slots = read_args(args)
    missing = [s["name"] for s in slots if not found(s["name"], src, extra)]
    if missing: sys.exit("Not found in the photo folders: " + ", ".join(missing[:3]) + ". Nothing was changed.")
    target = os.path.join(out, "wall-" + year)
    work = target + ".tmp"   # written first, so a photo that fails to open leaves the earlier export as it was
    for d in [src] + list(extra.values()):
        if inside(d, target) or inside(d, work):
            sys.exit("Your photo folder " + d + " is inside " + target + ", which the export replaces. Move it "
                     "somewhere else. Nothing was changed.")
    if os.path.isdir(work): shutil.rmtree(work)
    os.makedirs(os.path.join(work, "originals"))
    pages, low = {}, []
    for s in slots:
        folder = "%02d_%s" % (s["page"], MONTHS[s["page"]])
        file = "%d_%s.jpg" % (s["frame"], stem(s["name"]))
        im = Image.open(source_path(s["name"], src, extra))
        icc = im.info.get("icc_profile") if im.mode == "RGB" else None   # a Gray or CMYK profile no longer fits after convert
        im = ImageOps.exif_transpose(im).convert("RGB")
        W, H = im.size
        l, t, fw, fh = s["rect"]
        wmm, hmm = fw * page_mm[0], fh * page_mm[1]
        mm = [round(l * page_mm[0], 1), round(t * page_mm[1], 1), round(wmm, 1), round(hmm, 1)]
        box = crop_box(W, H, wmm / hmm, s["x"], s["y"], s["z"])
        dpi = round(min(W * box[2] / (wmm / 25.4), H * box[3] / (hmm / 25.4)))
        original = folder + "_" + file
        im.save(os.path.join(work, "originals", original), "JPEG", quality=92, icc_profile=icc)
        px = (round(box[0] * W), round(box[1] * H), round((box[0] + box[2]) * W), round((box[1] + box[3]) * H))
        os.makedirs(os.path.join(work, folder), exist_ok=True)
        im.crop(px).save(os.path.join(work, folder, file), "JPEG", quality=92, icc_profile=icc, dpi=(dpi, dpi))
        pages.setdefault(s["page"], {"page": s["page"], "folder": folder, "frames": []})["frames"].append({
            "frame": s["frame"], "mm": mm, "photo": "originals/" + original, "cut": folder + "/" + file,
            "crop": [round(v, 4) for v in box], "zoom": s["z"], "dpi": dpi,
        })
        if dpi < DPI_GOOD: low.append("%s/%s: %d dpi%s" % (folder, file, dpi, " (too low to print well)" if dpi < DPI_OK else ""))
        print("ok", folder + "/" + file, flush=True)
    plan = {"year": int(year), "page_mm": page_mm, "dpi_good": DPI_GOOD, "dpi_ok": DPI_OK,
            "about": "mm = frame [left, top, width, height] on the page; crop = the part of the whole photo in the frame "
                     "[left, top, width, height] as fractions of the photo; dpi = resolution of the cut in print",
            "pages": [pages[k] for k in sorted(pages)]}
    with open(os.path.join(work, "pages.json"), "w", encoding="utf-8") as f:
        json.dump(plan, f, indent=1)
    # Replace only what an export writes; anything else in the folder (such as a saved project file) stays
    os.makedirs(target, exist_ok=True)
    for old in os.listdir(target):
        p = os.path.join(target, old)
        if old in ("originals", "pages.json") or old[:2].isdigit() and old[2:3] == "_" and old[3:] in MONTHS:
            shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
    for new in os.listdir(work): os.replace(os.path.join(work, new), os.path.join(target, new))
    os.rmdir(work)
    print(len(slots), "photos on", len(pages), "pages in", target)
    if low: print("Check the resolution of:\n  " + "\n  ".join(low))
    try:   # showing the folder is a convenience; the photos are written either way
        if sys.platform == "win32": os.startfile(target)
        elif sys.platform == "darwin": subprocess.run(["open", target])
        else: subprocess.run(["xdg-open", target])
    except OSError:
        pass

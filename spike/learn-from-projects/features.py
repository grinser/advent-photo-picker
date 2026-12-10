"""Spike, step 3: what sets the photos you chose for a calendar apart from the ones you did not?

Takes the pairs from match.py (work/learn/matches.json) and the photo list from its cache
(work/learn/hash_cache.json). For every project it compares the chosen originals with a random sample of
the other photos from the same time span: sharpness, brightness, faces, people, format, bursts. It prints
numbers only (medians, AUC, weights of a small logistic regression). People are counted as anonymous groups
("Person A"). Writes no previews. Per-photo values go to work/learn/features.jsonl (stays local).

    python spike/learn-from-projects/features.py            # 10 other photos per chosen one
    python spike/learn-from-projects/features.py --ratio 20

Needs the models from download_models.py (YuNet, SFace) and requirements.txt.
"""
import argparse, collections, datetime, json, math, multiprocessing, os, random, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.join(HERE, "..", "..")
sys.path.insert(0, HERE)
import learn   # noqa: E402  (imports common: network blocked)

os.environ.setdefault("OPENCV_LOG_LEVEL", "ERROR")
import numpy as np, cv2   # noqa: E402
from PIL import Image, ImageOps   # noqa: E402
try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:
    pass

FEATURES = ["hoch", "megapixel", "schaerfe", "schaerfe_max", "helligkeit", "dunkel", "ueberbelichtet", "gesichter",
            "gesichter_schwach", "groesstes_gesicht", "gesicht_mitte", "gps", "kamera", "stunde_tag", "serie",
            "wochenende"]
det = rec = None


def init():
    global det, rec
    cv2.setNumThreads(1)
    m = os.path.join(REPO, "models")
    det = cv2.FaceDetectorYN.create(os.path.join(m, "yunet.onnx"), "", (320, 320), 0.5, 0.3, 50)
    rec = cv2.FaceRecognizerSF.create(os.path.join(m, "sface.onnx"), "")


def measure(path):
    """Same measures as process.py, without previews. Returns dict or None."""
    try:
        im = Image.open(path)
        ex = im.getexif()
        r = {"kamera": 1 if ex.get(271) else 0}
        try:
            g = ex.get_ifd(0x8825)
            r["gps"] = 1 if g.get(2) and g.get(4) else 0
        except Exception:
            r["gps"] = 0
        if im.format == "JPEG":
            im.draft("RGB", (2400, 2400))
        im = ImageOps.exif_transpose(im).convert("RGB")
        w, h = im.size
        im.thumbnail((1600, 1600), Image.LANCZOS)
        bgr = cv2.cvtColor(np.asarray(im), cv2.COLOR_RGB2BGR)
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        s = 640 / max(gray.shape)
        gs = cv2.resize(gray, None, fx=s, fy=s, interpolation=cv2.INTER_AREA) if s < 1 else gray
        lap = cv2.Laplacian(gs, cv2.CV_64F)
        H, W = lap.shape
        tiles = [lap[y * H // 4:(y + 1) * H // 4, x * W // 4:(x + 1) * W // 4].var() for y in range(4) for x in range(4)]
        r.update(hoch=1 if h > w else 0, schaerfe=math.log1p(lap.var()), schaerfe_max=math.log1p(max(tiles)),
                 helligkeit=float(gs.mean()), dunkel=float((gs < 20).mean()), ueberbelichtet=float((gs > 245).mean()))
        det.setInputSize((bgr.shape[1], bgr.shape[0]))
        _, fs = det.detect(bgr)
        fs = [] if fs is None else list(fs)
        strong = [f for f in fs if f[14] >= 0.8]
        r["gesichter"], r["gesichter_schwach"] = len(strong), len(fs)
        r["groesstes_gesicht"], r["gesicht_mitte"], r["emb"] = 0.0, 1.0, []
        if strong:
            big = max(strong, key=lambda f: f[2] * f[3])
            r["groesstes_gesicht"] = float(big[2] * big[3]) / (bgr.shape[0] * bgr.shape[1])
            cx, cy = (big[0] + big[2] / 2) / bgr.shape[1], (big[1] + big[3] / 2) / bgr.shape[0]
            r["gesicht_mitte"] = math.hypot(cx - 0.5, cy - 0.5)
            for f in strong[:12]:
                if min(f[2], f[3]) >= 56:
                    e = rec.feature(rec.alignCrop(bgr, f)).flatten()
                    r["emb"].append((e / (np.linalg.norm(e) + 1e-9)).astype(np.float32).tolist())
        return r
    except Exception:
        return None


def _job(p):
    return p, measure(p)


def auc(pos, neg):
    """Probability that a chosen photo has the higher value than another one (0.5 = no difference)."""
    allv = np.concatenate([pos, neg])
    ranks = allv.argsort().argsort() + 1.0
    # ties: average ranks
    for v in np.unique(allv):
        m = allv == v
        if m.sum() > 1:
            ranks[m] = ranks[m].mean()
    rp = ranks[:len(pos)].sum()
    return (rp - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg))


def logreg(X, y, l2=1.0, it=500, lr=0.1):
    w, b = np.zeros(X.shape[1]), 0.0
    for _ in range(it):
        p = 1 / (1 + np.exp(-(X @ w + b)))
        g = p - y
        w -= lr * (X.T @ g / len(y) + l2 * w / len(y))
        b -= lr * g.mean()
    return w, b


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ratio", type=int, default=10, help="other photos per chosen photo (default 10)")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--out", default=learn.OUT)
    a = ap.parse_args()
    learn.common.need_models("yunet.onnx", "sface.onnx")
    rows = json.load(open(os.path.join(a.out, "matches.json")))
    cache = json.load(open(os.path.join(a.out, "hash_cache.json")))
    lib = {p: v for p, v in cache.items() if v[2] is not None}   # path -> [mtime, size, hash, date, w, h]
    for r in rows:   # originals found in wider folders are not in the cache
        if r.get("original") and r["original"] not in lib and not r.get("uncertain"):
            lib[r["original"]] = [0, 0, r["copy_hash"], None, None, None]

    # chosen originals per project; a project that is mostly an earlier version of a later one is skipped
    chosen = collections.defaultdict(set)
    for r in rows:
        if r.get("original") and not r.get("uncertain"):
            chosen[r["project"]].add(r["original"])
    labels = sorted(chosen)
    skipped = []
    for i, la in enumerate(labels):
        for lb in labels[i + 1:]:
            if len(chosen[la] & chosen[lb]) > 0.5 * len(chosen[la]):
                skipped.append(la)
                break
    for la in skipped:
        del chosen[la]
    print(f"Projekte: {len(labels)}, davon als frühere Fassung übersprungen: {len(skipped)}")

    dated = {p: v[3] for p, v in lib.items() if v[3]}
    times = sorted((d, p) for p, d in dated.items())
    tkeys = [datetime.datetime.fromisoformat(d).timestamp() for d, _ in times]

    def burst(p):   # photos within 30 s
        d = dated.get(p)
        if not d:
            return 0
        t = datetime.datetime.fromisoformat(d).timestamp()
        lo, hi = np.searchsorted(tkeys, t - 30), np.searchsorted(tkeys, t + 30, side="right")
        return int(hi - lo - 1)

    rnd = random.Random(a.seed)
    sample = {}   # path -> (project, chosen?)
    all_chosen = set().union(*chosen.values()) if chosen else set()
    for la, ch in sorted(chosen.items()):
        ds = sorted(dated[p] for p in ch if p in dated)
        if len(ds) < 5:
            continue
        lo, hi = ds[len(ds) // 20], ds[-1 - len(ds) // 20]
        pool = [p for d, p in times if lo <= d <= hi and p not in all_chosen]
        for p in ch:
            sample[p] = (la, 1)
        for p in rnd.sample(pool, min(len(pool), a.ratio * len(ch))):
            sample.setdefault(p, (la, 0))
    print(f"Zu messen: {sum(v[1] for v in sample.values())} gewählte, {sum(1 - v[1] for v in sample.values())} andere Fotos",
          flush=True)

    res, t0 = {}, time.time()
    with multiprocessing.Pool(initializer=init) as pool:
        for n, (p, m) in enumerate(pool.imap_unordered(_job, list(sample), chunksize=8), 1):
            if m:
                res[p] = m
            if n % 500 == 0:
                print(f"  {n} von {len(sample)} ({time.time() - t0:.0f} s)", flush=True)
    for p, m in res.items():
        m["serie"] = burst(p)
        d = dated.get(p)
        dt = datetime.datetime.fromisoformat(d) if d else None
        m["stunde_tag"] = abs((dt.hour + dt.minute / 60) - 13) if dt else 6.0   # distance from early afternoon
        m["wochenende"] = 1 if dt and dt.weekday() >= 5 else 0
        m["megapixel"] = (lib[p][4] or 0) * (lib[p][5] or 0) / 1e6 if p in lib else 0

    paths = [p for p in res]
    y = np.array([sample[p][1] for p in paths], dtype=float)
    X = np.array([[res[p][f] for f in FEATURES] for p in paths], dtype=float)
    print(f"Gemessen: {int(y.sum())} gewählte, {int(len(y) - y.sum())} andere\n")

    print(f"{'Merkmal':<20}{'gewählt':>10}{'andere':>10}{'AUC':>7}   (AUC 0,5 = kein Unterschied, >0,5 = bei gewählten höher)")
    for j, f in enumerate(FEATURES):
        pos, neg = X[y == 1, j], X[y == 0, j]
        print(f"{f:<20}{np.median(pos):>10.3f}{np.median(neg):>10.3f}{auc(pos, neg):>7.2f}")

    # logistic regression, standardised, with 5-fold cross validation
    mu, sd = X.mean(0), X.std(0) + 1e-9
    Z = (X - mu) / sd
    idx = np.arange(len(y))
    np.random.default_rng(a.seed).shuffle(idx)
    scores = np.zeros(len(y))
    for k in range(5):
        te = idx[k::5]
        tr = np.setdiff1d(idx, te)
        w, b = logreg(Z[tr], y[tr])
        scores[te] = Z[te] @ w + b
    w, b = logreg(Z, y)
    print(f"\nKombiniert (logistische Regression, 5-fach kreuzvalidiert): AUC {auc(scores[y == 1], scores[y == 0]):.2f}")
    print("Gewichte (pro Standardabweichung, + = spricht für Auswahl):")
    for f, v in sorted(zip(FEATURES, w), key=lambda t: -abs(t[1])):
        print(f"   {f:<20}{v:+.2f}")

    # people: anonymous groups from face embeddings (greedy, cosine to group mean >= 0.45)
    cents, members = [], []
    for p in paths:
        for e in res[p]["emb"]:
            e = np.array(e)
            if cents:
                sims = np.array([c @ e / (np.linalg.norm(c) + 1e-9) for c in cents])
                k = int(sims.argmax())
                if sims[k] >= 0.45:
                    cents[k] += e
                    members[k].add(p)
                    continue
            cents.append(e.copy())
            members.append({p})
    order = sorted(range(len(members)), key=lambda k: -len(members[k]))[:8]
    n_pos, n_neg = y.sum(), len(y) - y.sum()
    print("\nPersonen (anonyme Gruppen, nach Häufigkeit): Anteil der Fotos, auf denen sie vorkommen")
    for i, k in enumerate(order):
        pos = sum(1 for p in members[k] if sample[p][1])
        print(f"   Person {chr(65 + i)}: gewählt {100 * pos / n_pos:.0f} %, andere {100 * (len(members[k]) - pos) / n_neg:.0f} %")
    nobody_pos = sum(1 for p in paths if sample[p][1] and not res[p]["gesichter"])
    nobody_neg = sum(1 for p in paths if not sample[p][1] and not res[p]["gesichter"])
    print(f"   ohne erkanntes Gesicht: gewählt {100 * nobody_pos / n_pos:.0f} %, andere {100 * nobody_neg / n_neg:.0f} %")

    with open(os.path.join(a.out, "features.jsonl"), "w", encoding="utf-8") as fh:
        for p in paths:
            m = {k: v for k, v in res[p].items() if k != "emb"}
            fh.write(json.dumps({"path": p, "project": sample[p][0], "chosen": sample[p][1], **m}) + "\n")
    print("\nWerte pro Foto: work/learn/features.jsonl (bleibt lokal)")


if __name__ == "__main__":
    main()

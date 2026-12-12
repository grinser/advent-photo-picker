"""common.py: paths from the environment, the photo folder guard and the network block.
common.py is loaded from a copy of the code, so its fallbacks (work/photos.txt, work/extra.json) never point at the
repository folder, and the network block it switches on at import is undone after these tests."""
import importlib.util, os, socket, subprocess, sys
import pytest
from tests.conftest import copy_code


@pytest.fixture(scope="module")
def common(tmp_path_factory):
    code = copy_code(str(tmp_path_factory.mktemp("code")))
    saved = {k: getattr(socket, k) for k in ("create_connection", "getaddrinfo")}
    saved_sock = {k: getattr(socket.socket, k) for k in ("connect", "connect_ex")}
    spec = importlib.util.spec_from_file_location("common_under_test", os.path.join(code, "common.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    mod.CODE = code
    yield mod
    for k, v in saved.items(): setattr(socket, k, v)
    for k, v in saved_sock.items(): setattr(socket.socket, k, v)


@pytest.fixture(autouse=True)
def clean_env(monkeypatch):
    for k in ("PHOTOS", "EXTRA"): monkeypatch.delenv(k, raising=False)


@pytest.mark.parametrize("typed, mac", [
    ('"/a/b c"', "/a/b c"),
    ("'/a/b c' ", "/a/b c"),
    ("/a/b\\ c/\\(1\\)", "/a/b c/(1)"),
    ("/Users/x/it\\'s", "/Users/x/it's"),
])
def test_clean_path(common, monkeypatch, typed, mac):
    monkeypatch.setattr(common, "WIN", False)
    assert common.clean_path(typed) == mac


def test_clean_path_keeps_backslashes_on_windows(common, monkeypatch):
    monkeypatch.setattr(common, "WIN", True)
    assert common.clean_path('"C:\\Users\\x\\My Pictures"') == "C:\\Users\\x\\My Pictures"


def test_source_path(common, tmp_path):
    src, other = str(tmp_path / "mine"), str(tmp_path / "partner")
    assert common.source_path("2026/a.jpg", src, {}) == os.path.join(src, "2026", "a.jpg")
    assert common.source_path("@partner/x/b.heic", src, {"partner": other}) == os.path.join(other, "x", "b.heic")


def test_extra_dirs(common, monkeypatch, tmp_path):
    a, b = tmp_path / "a", tmp_path / "b"
    a.mkdir(); b.mkdir()
    monkeypatch.setenv("EXTRA", f" Partner = {a} ;kid-2={b}; ")
    assert common.extra_dirs() == {"partner": str(a), "kid-2": str(b)}


def test_extra_dirs_falls_back_to_the_last_run(common):
    assert common.SAVED_EXTRA.startswith(common.CODE)
    assert common.extra_dirs() == {}


@pytest.mark.parametrize("value, message", [
    ("nolabel", "EXTRA must look like"),
    ("=/tmp", "needs a short name"),
    ("x=/does/not/exist/anywhere", "No folder at"),
])
def test_extra_dirs_errors(common, monkeypatch, value, message):
    monkeypatch.setenv("EXTRA", value)
    with pytest.raises(SystemExit, match=message):
        common.extra_dirs()


def test_photos_dir_strips_quotes(common, monkeypatch, tmp_path):
    monkeypatch.setenv("PHOTOS", f'"{tmp_path}"')
    assert common.photos_dir() == str(tmp_path)


def test_photos_dir_missing(common, monkeypatch, tmp_path):
    monkeypatch.setenv("PHOTOS", str(tmp_path / "nope"))
    with pytest.raises(SystemExit, match="No folder at"):
        common.photos_dir()


def test_outside_photos(common, tmp_path):
    photos = tmp_path / "photos"
    (photos / "sub").mkdir(parents=True)
    common.outside_photos(str(tmp_path / "picker"), str(photos))          # next to it: fine
    common.outside_photos(str(tmp_path / "photos-2"), str(photos))        # same prefix, other folder: fine
    for inside in (photos, photos / "sub"):
        with pytest.raises(SystemExit, match="inside your photo folder"):
            common.outside_photos(str(inside), str(photos))


def test_need_models(common, monkeypatch, tmp_path):
    monkeypatch.setattr(common, "HERE", str(tmp_path))
    with pytest.raises(SystemExit, match="download_models.py"):
        common.need_models("yunet.onnx")
    (tmp_path / "models").mkdir()
    (tmp_path / "models" / "yunet.onnx").write_bytes(b"")
    common.need_models("yunet.onnx")


NET_CHECK = """
import socket, sys
sys.path.insert(0, sys.argv[1])
__import__(sys.argv[2])
for f in (lambda: socket.create_connection(("example.com", 443), timeout=1),
          lambda: socket.getaddrinfo("example.com", 443),
          lambda: socket.socket(socket.AF_INET, socket.SOCK_STREAM).connect(("127.0.0.1", 9))):
    try: f()
    except OSError as e:
        if "network access is switched off" not in str(e): sys.exit("other error: " + str(e))
    else: sys.exit("connected")
print("blocked")
"""


def test_network_is_blocked(common):
    """In a separate process: importing common blocks every internet connection."""
    r = subprocess.run([sys.executable, "-c", NET_CHECK, common.CODE, "common"], capture_output=True, text=True)
    assert r.stdout.strip() == "blocked", r.stdout + r.stderr


@pytest.mark.parametrize("script", ["process.py", "arc.py", "build.py", "export.py", "look2.py"])
def test_photo_scripts_import_common_first(common, script):
    """Every script that reads photos imports common (the network block) before it opens anything."""
    src = open(os.path.join(common.CODE, script), encoding="utf-8").read()
    assert "from common import" in src or "import common" in src
    first_open = min([i for i in (src.find("open("), src.find("Image.open"), src.find("cv2.imread")) if i >= 0] or [len(src)])
    assert src.find("common") < first_open

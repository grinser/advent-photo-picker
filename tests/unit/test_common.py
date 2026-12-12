"""common.py: paths from the environment, the photo folder guard and the network block."""
import os, socket, sys
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
import common   # noqa: E402  (switches the network off for this test process, which is fine for unit tests)


@pytest.mark.parametrize("typed, mac", [
    ('"/a/b c"', "/a/b c"),
    ("'/a/b c' ", "/a/b c"),
    ("/a/b\\ c/\\(1\\)", "/a/b c/(1)"),
    ("/Users/x/it\\'s", "/Users/x/it's"),
])
def test_clean_path(monkeypatch, typed, mac):
    monkeypatch.setattr(common, "WIN", False)
    assert common.clean_path(typed) == mac


def test_clean_path_keeps_backslashes_on_windows(monkeypatch):
    monkeypatch.setattr(common, "WIN", True)
    assert common.clean_path('"C:\\Users\\x\\My Pictures"') == "C:\\Users\\x\\My Pictures"


def test_source_path(tmp_path):
    src, other = str(tmp_path / "mine"), str(tmp_path / "partner")
    assert common.source_path("2026/a.jpg", src, {}) == os.path.join(src, "2026", "a.jpg")
    assert common.source_path("@partner/x/b.heic", src, {"partner": other}) == os.path.join(other, "x", "b.heic")


def test_extra_dirs(monkeypatch, tmp_path):
    a, b = tmp_path / "a", tmp_path / "b"
    a.mkdir(); b.mkdir()
    monkeypatch.setenv("EXTRA", f" Partner = {a} ;kid-2={b}; ")
    assert common.extra_dirs() == {"partner": str(a), "kid-2": str(b)}


@pytest.mark.parametrize("value, message", [
    ("nolabel", "EXTRA must look like"),
    ("=/tmp", "needs a short name"),
    ("x=/does/not/exist/anywhere", "No folder at"),
])
def test_extra_dirs_errors(monkeypatch, value, message):
    monkeypatch.setenv("EXTRA", value)
    with pytest.raises(SystemExit, match=message):
        common.extra_dirs()


def test_photos_dir_strips_quotes(monkeypatch, tmp_path):
    monkeypatch.setenv("PHOTOS", f'"{tmp_path}"')
    assert common.photos_dir() == str(tmp_path)


def test_photos_dir_missing(monkeypatch, tmp_path):
    monkeypatch.setenv("PHOTOS", str(tmp_path / "nope"))
    with pytest.raises(SystemExit, match="No folder at"):
        common.photos_dir()


def test_outside_photos(tmp_path):
    photos = tmp_path / "photos"
    (photos / "sub").mkdir(parents=True)
    common.outside_photos(str(tmp_path / "picker"), str(photos))          # next to it: fine
    common.outside_photos(str(tmp_path / "photos-2"), str(photos))        # same prefix, other folder: fine
    for inside in (photos, photos / "sub"):
        with pytest.raises(SystemExit, match="inside your photo folder"):
            common.outside_photos(str(inside), str(photos))


def test_network_is_blocked():
    with pytest.raises(OSError, match="network access is switched off"):
        socket.create_connection(("example.com", 443), timeout=1)
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        with pytest.raises(OSError, match="network access is switched off"):
            s.connect(("127.0.0.1", 9))
    finally:
        s.close()


def test_need_models(monkeypatch, tmp_path):
    monkeypatch.setattr(common, "HERE", str(tmp_path))
    with pytest.raises(SystemExit, match="download_models.py"):
        common.need_models("yunet.onnx")
    (tmp_path / "models").mkdir()
    (tmp_path / "models" / "yunet.onnx").write_bytes(b"")
    common.need_models("yunet.onnx")

"""Shared fixtures. Every test works on a copy of the code in a temporary folder, never on the repository folder:
that keeps a real data.js, prev/, thumbs/ and faces/ next to index.html out of reach, and the tests out of them."""
import os, shutil, subprocess, sys
import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def copy_code(dest):
    """The page and the scripts, without anything a run on real photos writes."""
    os.makedirs(dest, exist_ok=True)
    for f in os.listdir(ROOT):
        if f.endswith(".py") or f == "index.html":
            shutil.copy2(os.path.join(ROOT, f), dest)
    shutil.copytree(os.path.join(ROOT, "app"), os.path.join(dest, "app"))
    return dest


@pytest.fixture(scope="session")
def demo_build(tmp_path_factory):
    """make_demo.py run once per test session in a copy of the code; returns the demo/ folder."""
    code = copy_code(str(tmp_path_factory.mktemp("code")))
    subprocess.run([sys.executable, "make_demo.py"], cwd=code, check=True, capture_output=True)
    return os.path.join(code, "demo")


@pytest.fixture
def demo(demo_build, tmp_path):
    """A fresh copy of the demo for one test, so a test may change data.js."""
    return shutil.copytree(demo_build, str(tmp_path / "demo"))


@pytest.fixture(scope="session")
def browser_type_launch_args(browser_type_launch_args, browser_name):
    """PLAYWRIGHT_CHROMIUM_PATH points at a Chromium that is already installed, for machines without the download."""
    path = os.environ.get("PLAYWRIGHT_CHROMIUM_PATH")
    if path and browser_name == "chromium":
        return {**browser_type_launch_args, "executable_path": path}
    return browser_type_launch_args

"""Fixtures for the page tests. The page opens as file:// like on the person's computer, so its Content Security
Policy is the real one. Every page error, console error and CSP report fails the test."""
import json, pathlib
import pytest

DEMO_KEY = "advent24-demo"   # localStorage key the demo uses, so it never touches a real selection


@pytest.fixture
def browser_context_args(browser_context_args):
    return {**browser_context_args, "viewport": {"width": 1280, "height": 900}, "locale": "de-AT"}


class Picker:
    """The demo page plus a few helpers to read its state."""

    def __init__(self, page, demo):
        self.page, self.demo = page, demo
        self.url = pathlib.Path(demo, "index.html").as_uri()
        self.problems = []
        page.on("pageerror", lambda e: self.problems.append("page error: " + str(e)))
        page.on("console", lambda m: self.problems.append("console " + m.type + ": " + m.text)
                if m.type == "error" or "Content Security" in m.text else None)
        # The page must not connect anywhere: only its own files (file:, data:, blob:) may load.
        page.context.route("**/*", self._only_local)

    def _only_local(self, route):
        if route.request.url.startswith(("file:", "data:", "blob:")):
            return route.continue_()
        self.problems.append("request: " + route.request.url)
        route.abort()

    def open(self, lang=None):
        self.page.goto(self.url)
        if lang:
            self.page.evaluate("l => localStorage.setItem('advent24-lang', l)", lang)
            self.page.reload()
        self.page.wait_for_selector("#main .t")
        return self

    def state(self):
        """What the page would save: the global state() of app/state.js."""
        return self.page.evaluate("() => state()")

    def saved(self):
        return json.loads(self.page.evaluate("k => localStorage.getItem(k)", DEMO_KEY) or "{}")

    def tiles(self):
        return self.page.locator("#main .t").count()

    def text(self, sel):
        return " ".join(self.page.locator(sel).inner_text().split())


@pytest.fixture
def picker(page, demo):
    p = Picker(page, demo)
    yield p
    assert not p.problems, "\n".join(p.problems)


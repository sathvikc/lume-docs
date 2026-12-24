#!/usr/bin/env python3
"""Reproduce a deliberately source-specific Requests RST migration, not an importer.

Only these hash-pinned files are read. Pandoc runs in sandbox mode on stdin,
without filters, Sphinx configuration, source imports, includes or image fetches.
"""
import collections
import hashlib
import html.parser
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

REPO = "psf/requests"
REF = "76dfda3dbbe33933fa68700320ad889a3b97aa6a"
REPO_ROOT = Path(__file__).resolve().parents[2]
PAGES = {
    "docs/index.rst": "e8564c1bd9bd215bf0bdd974d358390ec19e287f",
    "docs/user/install.rst": "7fa9a606d22ca46a101d5b976f5bad2905137f98",
    "docs/user/quickstart.rst": "cef9e088d8d1b4492e93af6f92dd2c7daa0b78d5",
    "docs/user/authentication.rst": "76be9cccafc0ce28a698672a128eac9d1f9bbe15",
}
BLOCKED = "docs/community/updates.rst"
PINS = PAGES | {BLOCKED: "c787c45bcf1bf1baa148dc2e6508c686bd08e47f",
              "LICENSE": "67db8588217f266eb561f75fae738656325deac9"}
UPSTREAM = "https://requests.readthedocs.io/en/latest/"
DIRECTIVES = {"image", "toctree", "module", "note", "warning", "admonition"}
ROLES = {"ref", "class", "meth", "attr", "exc"}
MAX_SOURCE = 64 * 1024
MAX_OUTPUT = 4 * 1024 * 1024
CLI = Path(os.environ["LUME_INSTALLED_CLI"]).resolve(strict=True)


def run(args, *, cwd=None, data=None, timeout=30, expect=0):
    result = subprocess.run(args, input=data, capture_output=True, cwd=cwd,
                            timeout=timeout, check=False)
    assert result.returncode == expect, (args, result.returncode, result.stderr.decode(errors="replace"))
    assert len(result.stdout) <= MAX_OUTPUT
    return result.stdout


def pinned(name):
    assert name in PINS
    fixture = os.environ.get("LUME_UPSTREAM_ROOT")
    if fixture:
        candidate = Path(fixture) / REPO / name
        assert not candidate.is_symlink()
        with candidate.open("rb") as stream:
            value = stream.read(MAX_SOURCE + 1)
    else:
        # A fixed public source list. This is not a remote-include mechanism.
        url = f"https://raw.githubusercontent.com/{REPO}/{REF}/{name}"
        with urllib.request.urlopen(url, timeout=60) as stream:
            assert stream.geturl() == url
            value = stream.read(MAX_SOURCE + 1)
    assert len(value) <= MAX_SOURCE
    assert hashlib.sha1(f"blob {len(value)}\0".encode() + value).hexdigest() == PINS[name], name
    return value.decode("utf-8", errors="strict")


def preflight(text):
    """Conservative scan before the reader; false refusals are preferable.

    This and the AST checks serve a pinned recipe, not a proof of safety for
    arbitrary RST. Hash pinning, size limits and the real reader sandbox remain
    necessary; no filters or project code are accepted.
    """
    if len(text.encode()) > MAX_SOURCE:
        raise ValueError("oversized source")
    for line in text.splitlines():
        directive = re.match(r"^\s*\.\.\s+(?:\|[^|]+\|\s+)?([\w:-]+)::", line)
        if directive and directive[1] not in DIRECTIVES:
            raise ValueError("unsupported directive: " + directive[1])
        option = re.match(r"^\s*:([\w-]+):(?!`)", line)
        if option and option[1] not in {"alt", "target", "maxdepth"}:
            raise ValueError("unsupported directive option: " + option[1])
    for role in re.findall(r":([\w:-]+):`", text):
        if role not in ROLES:
            raise ValueError("unsupported role: " + role)


def ast(text):
    preflight(text)
    return json.loads(run(["pandoc", "--sandbox", "--fail-if-warnings", "-f", "rst", "-t", "json"],
                          data=text.encode()))


def nodes(value, kind):
    if isinstance(value, dict):
        if value.get("t") == kind:
            yield value
        for child in value.values():
            yield from nodes(child, kind)
    elif isinstance(value, list):
        for child in value:
            yield from nodes(child, kind)


def n(tag, content=None):
    return {"t": tag} if content is None else {"t": tag, "c": content}


def text_inlines(text):
    # Pandoc Str nodes may contain spaces, but separate them so the writer
    # can escape text correctly without interpreting any source as Markdown.
    result = []
    for i, word in enumerate(text.split()):
        if i:
            result.append(n("Space"))
        result.append(n("Str", word))
    return result


EMPTY = ["", [], []]


def link(label, url):
    assert url.startswith("https://") or url.startswith("/") and not url.startswith("//"), url
    return n("Link", [EMPTY, label, [url, ""]])


def plain(inlines):
    result = []
    for item in inlines:
        if item["t"] == "Str":
            result.append(item["c"])
        elif item["t"] in {"Space", "SoftBreak"}:
            result.append(" ")
        else:
            raise ValueError("unexpected heading/title inline: " + item["t"])
    return "".join(result)


PAGE_TITLES = {
    "user/install": "Installation of Requests", "user/quickstart": "Quickstart",
    "user/authentication": "Authentication", "user/advanced": "Advanced Usage",
    "community/recommended": "Recommended", "community/faq": "FAQ",
    "community/out-there": "Out There", "community/support": "Support",
    "community/vulnerabilities": "Vulnerabilities", "community/release-process": "Release Process",
    "community/updates": "Community Updates", "api": "Developer Interface",
    "dev/contributing": "Contributing", "dev/authors": "Authors",
}
LOCAL = {"user/install", "user/quickstart", "user/authentication"}
REF_TARGETS = {
    "install": "/user/install.md#install",
    "authentication": "/user/authentication.md#authentication",
    "advanced": UPSTREAM + "user/advanced/#advanced",
    "updates": UPSTREAM + "community/updates/#updates",
    "tut-files": "https://docs.python.org/3/tutorial/inputoutput.html#tut-files",
}
SYMBOLS = {
    "requests.Response", "requests.Response.raise_for_status",
    "requests.cookies.RequestsCookieJar", "requests.Response.history",
    "requests.exceptions.ConnectionError", "requests.exceptions.HTTPError",
    "requests.exceptions.Timeout", "requests.exceptions.TooManyRedirects",
    "requests.exceptions.RequestException", "requests.auth.AuthBase",
}
ALLOWED = {"Header", "Str", "Space", "SoftBreak", "Para", "Plain", "Code", "CodeBlock",
           "Link", "Image", "Div", "Span", "BulletList", "OrderedList", "BlockQuote",
           "Emph", "Strong", "HorizontalRule"}


def adapt(value, stats):
    """Explicit AST adaptations for this particular frozen source subset."""
    if isinstance(value, list):
        return [adapt(child, stats) for child in value]
    if not isinstance(value, dict):
        return value
    kind = value.get("t")
    if kind not in ALLOWED:
        raise ValueError("unsupported AST node: " + str(kind))
    c = value.get("c")
    if kind == "Div":
        attr, body = c
        assert attr[0] == "" and len(attr[1]) == 1
        directive = attr[1][0]
        stats["directive:" + directive] += 1
        if directive == "toctree":
            assert len(body) == 1 and body[0]["t"] == "Para"
            assert len(attr[2]) == 1 and attr[2][0][0] == "maxdepth"
            entries = []
            for child in body[0]["c"]:
                if child["t"] == "Str":
                    entries.append(child["c"])
                elif child["t"] != "SoftBreak":
                    raise ValueError("unexpected toctree entry")
            assert all(e in PAGE_TITLES for e in entries)
            stats["toc-local"] += sum(e in LOCAL for e in entries)
            stats["toc-outbound"] += sum(e not in LOCAL for e in entries)
            return n("BulletList", [[n("Plain", [link(text_inlines(PAGE_TITLES[e]),
                "/" + e + ".md" if e in LOCAL else UPSTREAM + e + "/")])] for e in entries])
        if directive == "module":
            assert attr[2] == [] and len(body) == 1 and body[0]["t"] == "Para"
            assert plain(body[0]["c"]) == "requests.models"
            stats["module-inventory-not-built"] += 1
            return n("Para", text_inlines("Module context:") + [n("Space"), n("Code", [EMPTY, "requests.models"])])
        if directive in {"note", "warning", "admonition"}:
            assert attr[2] == []
            title, *rest = body
            if title["t"] == "Div":
                assert title["c"][0] == ["", ["title"], []] and title["c"][1][0]["t"] == "Para"
                label = title["c"][1][0]["c"]
            else:
                assert directive == "admonition" and title["t"] == "Para"
                label = title["c"]
            assert plain(label) in {"Note", "Warning"}
            return n("BlockQuote", [n("Para", [n("Strong", label)])] + adapt(rest, stats))
        raise ValueError("unsupported Div: " + directive)
    if kind == "Span":
        assert c[0] == ["", ["title-ref"], []]
        stats["title-ref-as-emphasis"] += 1
        return n("Emph", adapt(c[1], stats))
    if kind == "Code":
        attr, value = c
        if attr == EMPTY:
            return n(kind, c)
        assert attr[0] == "" and attr[1] == ["interpreted-text"] and len(attr[2]) == 1 and attr[2][0][0] == "role"
        role = attr[2][0][1]
        assert role in ROLES
        stats["role:" + role] += 1
        value = " ".join(value.split())
        explicit = re.fullmatch(r"(.+?)\s+<([^<>]+)>", value)
        label, target = explicit.groups() if explicit else (value, value)
        if role == "ref":
            if target not in REF_TARGETS:
                raise ValueError("unmapped Sphinx reference: " + target)
            return link(text_inlines(label), REF_TARGETS[target])
        if target.startswith("~"):
            target = target[1:]
            label = target.split(".")[-1]
        if target not in SYMBOLS:
            raise ValueError("unmapped symbol: " + target)
        return link([n("Code", [EMPTY, label])], UPSTREAM + "api/#" + target)
    if kind == "Link":
        assert c[0] == EMPTY
        target = c[2][0]
        if not target.startswith("https://"):
            raise ValueError("unmapped link: " + target)
        if len(c[1]) == 1 and c[1][0]["t"] == "Image":
            image = c[1][0]["c"]
            assert image[0] == EMPTY and image[2][0].startswith("https://")
            stats["remote-badge-not-embedded"] += 1
            # Both URLs and the alt label survive. No network image is loaded.
            return link(text_inlines(plain(image[1]) + " (badge destination)"), target)
        return n(kind, [c[0], adapt(c[1], stats), c[2]])
    if kind == "Image":
        raise ValueError("unmapped image")
    if kind == "Header":
        assert not c[1][1] and not c[1][2]
        # Preserve original RST IDs through Lume headingOverrides, not HTML.
        return n(kind, [c[0], EMPTY, adapt(c[2], stats)])
    if kind == "CodeBlock":
        assert c[0] == EMPTY
        return n(kind, c)
    if c is None:
        return n(kind)
    return n(kind, adapt(c, stats))


def convert(source, text):
    stats = collections.Counter()
    if source == "docs/index.rst":
        assert text.count("|version|") == 1
        text = text.replace("|version|", "2.34.2")  # reviewed published version, no substitution evaluation
        stats["version-substitution"] += 1
    parsed = ast(text)
    assert parsed["meta"] == {}
    original = parsed["blocks"]
    # Turn the exact linked badge source into a second explicit text link.
    # It is a source-specific choice, not a remote image import.
    badges = {}
    for node in nodes(original, "Link"):
        if len(node["c"][1]) == 1 and node["c"][1][0]["t"] == "Image":
            img = node["c"][1][0]["c"]
            label = plain(img[1]) + " (badge destination)"
            badges[label] = img[2][0]
    converted = adapt(original, stats)
    for para in nodes(converted, "Para"):
        if len(para["c"]) == 1 and para["c"][0]["t"] == "Link":
            label = plain(para["c"][0]["c"][1])
            if label in badges:
                para["c"] += [n("Space"), link(text_inlines("(image source; not embedded)"), badges.pop(label))]
    assert not badges
    heading_ids = [(plain(h["c"][2]), h["c"][1][0]) for h in nodes(original, "Header")]
    assert all(re.fullmatch(r"[A-Za-z0-9_-]+", slug) for _, slug in heading_ids)
    slugs = json.loads(run(["node", "--input-type=module", "-e",
        "import Slugger from 'github-slugger'; let s=new Slugger(); let a=''; for await (let b of process.stdin) a+=b; console.log(JSON.stringify(JSON.parse(a).map(t=>s.slug(t))));"],
        cwd=REPO_ROOT, data=json.dumps([heading for heading, _ in heading_ids]).encode()))
    overrides = {new: old for (_, old), new in zip(heading_ids, slugs) if old != new}
    code = [item["c"][1] for item in nodes(original, "CodeBlock")]
    assert code == [item["c"][1] for item in nodes(converted, "CodeBlock")]
    # Preserve the attribution in the derived page without distributing any
    # downloaded material from this repository.
    converted.append(n("Para", [
        link(text_inlines("Original source"), f"https://github.com/{REPO}/blob/{REF}/{source}"),
        n("Space"), n("Str", "·"), n("Space"),
        link(text_inlines("Apache-2.0 license"), f"https://github.com/{REPO}/blob/{REF}/LICENSE")]))
    adapted_json = json.dumps({"pandoc-api-version": parsed["pandoc-api-version"],
                               "meta": {}, "blocks": converted}).encode()
    markdown = run(["pandoc", "--sandbox", "--fail-if-warnings", "-f", "json",
                    "-t", "gfm-raw_html-tex_math_dollars-tex_math_gfm", "--wrap=none"],
                   data=adapted_json).decode()
    # Compare the complete visible text of the deliberately adapted AST with
    # Lume's rendered article, not only a working build.
    expected_text = " ".join(visible(converted).split())
    expect_links = [item["c"][2][0] for item in nodes(converted, "Link")]
    return markdown, heading_ids, overrides, code, expect_links, dict(stats), expected_text


def visible(value):
    if isinstance(value, list):
        return "".join(visible(child) for child in value)
    kind, c = value["t"], value.get("c")
    if kind == "Str":
        return c
    if kind in {"Space", "SoftBreak"}:
        return " "
    if kind in {"Code", "CodeBlock"}:
        return c[1] + ("\n" if kind == "CodeBlock" else "")
    if kind in {"Header", "Link"}:
        return visible(c[2] if kind == "Header" else c[1]) + ("\n" if kind == "Header" else "")
    if kind in {"Emph", "Strong"}:
        return visible(c)
    if kind in {"Para", "Plain", "BlockQuote", "BulletList"}:
        return visible(c) + "\n"
    if kind == "HorizontalRule":
        return "\n"
    raise ValueError("unsupported visible node: " + kind)


class Article(html.parser.HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.article = False
        self.in_pre = False
        self.code = []
        self.ids = []
        self.links = []
        self.imgs = []
        self.scripts = []
        self.text = []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "article":
            self.article = True
        if tag == "script" or tag == "iframe":
            self.scripts.append(tag)
        if not self.article:
            return
        if tag in {"h1", "h2", "h3", "h4", "h5", "h6", "p", "pre", "li", "blockquote", "div", "ul", "ol"}:
            self.text.append("\n")
        if tag == "pre":
            self.in_pre = True
            self.code.append("")
        if a.get("id") and (tag.startswith("h") or "page-anchor" in a.get("class", "")):
            self.ids.append(a["id"])
        if tag == "a":
            self.links.append(a.get("href"))
        if tag == "img":
            self.imgs.append(a.get("src"))

    def handle_endtag(self, tag):
        if self.article and tag in {"h1", "h2", "h3", "h4", "h5", "h6", "p", "pre", "li", "blockquote", "div", "ul", "ol"}:
            self.text.append("\n")
        if tag == "article":
            self.article = False
        if tag == "pre":
            self.in_pre = False

    def handle_data(self, data):
        if self.article:
            self.text.append(data)
            if self.in_pre:
                self.code[-1] += data

    def visible_text(self):
        return " ".join("".join(self.text).split())


def http_checks(project, base, paths):
    with socket.socket() as server:
        server.bind(("127.0.0.1", 0))
        port = server.getsockname()[1]
    child = subprocess.Popen(["node", str(CLI), "preview", str(port)], cwd=project,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    origin = f"http://127.0.0.1:{port}" + base.rstrip("/")
    try:
        deadline = time.monotonic() + 5
        while True:
            try:
                with urllib.request.urlopen(origin + "/", timeout=1):
                    break
            except OSError:
                if time.monotonic() > deadline or child.poll() is not None:
                    raise
                time.sleep(0.05)
        for route, html_file in paths.items():
            with urllib.request.urlopen(origin + route, timeout=5) as response:
                assert response.status == 200 and response.read() == html_file.read_bytes()
            with urllib.request.urlopen(urllib.request.Request(origin + route, method="HEAD"), timeout=5) as response:
                assert response.status == 200 and response.headers.get_content_type() == "text/html"
        try:
            urllib.request.urlopen(origin + "/not-found/", timeout=5)
            raise AssertionError("unexpected missing page success")
        except urllib.error.HTTPError as error:
            assert error.code == 404
    finally:
        child.terminate()
        child.wait(timeout=5)


def main():
    if not __debug__:
        raise RuntimeError("Verification requires Python assertions enabled")
    version = run(["pandoc", "--version"]).decode().splitlines()[0]
    print(version)
    assert version == "pandoc 3.1.11.1", "Use tested Pandoc version; new versions require fresh fidelity checks"
    assert run(["node", str(CLI), "--version"]).decode().strip() == "0.22.0"
    source = {name: pinned(name) for name in PINS}
    assert "Apache License" in source["LICENSE"]
    refusals = [
        source[BLOCKED],
        ".. include:: /outside",
        ".. include:: https://example.invalid/a",
        ".. raw:: html\n\n    <script>bad()</script>",
        ".. automodule:: anything",
        ".. literalinclude:: outside",
        ".. image:: x\n    :file: outside",
        ":unknown:`test`",
    ]
    for value in refusals:
        try:
            preflight(value)
            raise AssertionError("unsupported input accepted")
        except ValueError as error:
            print("refused before parser:", error)
    for unsupported in (
        n("RawBlock", ["html", "<script>bad()</script>"]),
        n("Div", [["", ["custom-role"], []], []]),
    ):
        try:
            adapt(unsupported, collections.Counter())
            raise AssertionError("unsupported AST accepted")
        except ValueError as error:
            print("refused in AST:", error)
    with tempfile.TemporaryDirectory(prefix="lume-rst-") as tmp:
        project = Path(tmp)
        docs = project / "docs"
        docs.mkdir()
        # Actual untouched .rst is explicitly unsupported, not renamed.
        (docs / "index.rst").write_text(source["docs/index.rst"])
        for base in ("/", "/test/"):
            (project / "lume.config.mjs").write_text("export default " + json.dumps({"base": base}) + ";\n")
            result = subprocess.run(["node", str(CLI), "check"], cwd=project, capture_output=True, text=True)
            assert result.returncode != 0 and "Unsupported content file: index.rst" in result.stderr
        (docs / "index.rst").unlink()
        converted = {}
        nav = []
        for name in PAGES:
            relative = name.removeprefix("docs/").removesuffix(".rst") + ".md"
            data = convert(name, source[name])
            converted[relative] = data
            file = docs / relative
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(data[0])
            nav.append({"file": relative} | ({"headingOverrides": data[2]} if data[2] else {}))
            print(relative, len(data[1]), "headings", len(data[3]), "code blocks", data[5])
        for base in ("/", "/test/"):
            config = {"base": base, "headingIds": "github", "title": "Requests (migration sample)",
                      "navigation": [{"title": "Selected pages", "pages": nav}]}
            (project / "lume.config.mjs").write_text("export default " + json.dumps(config) + ";\n")
            for command in ("check", "build"):
                print(base, command, run(["node", str(CLI), command], cwd=project).decode().strip())
            output = project / "dist-docs"
            paths = {}
            heading_count = code_count = local = outbound = 0
            for file, (_, headings, _, code, links, _, expected_text) in converted.items():
                route = "/" if file == "index.md" else "/" + file.removesuffix(".md") + "/"
                html_file = output / route.removeprefix("/") / "index.html"
                article = Article(html_file.read_text())
                assert article.ids == [slug for _, slug in headings], (file, article.ids, headings)
                assert len(article.code) == len(code), file
                assert [s.removesuffix("\n") for s in article.code] == code, file
                assert not article.imgs and not article.scripts, file
                actual_text = article.visible_text()
                if actual_text != expected_text:
                    first = next((i for i,(a,b) in enumerate(zip(actual_text,expected_text)) if a!=b), min(len(actual_text),len(expected_text)))
                    raise AssertionError((file,"visible text differs",first,actual_text[max(0,first-25):first+45],expected_text[max(0,first-25):first+45]))
                expected = []
                for target in links:
                    if target.startswith("/"):
                        path, _, fragment = target.partition("#")
                        target_route = path.removesuffix(".md") + "/"
                        expected.append(base.rstrip("/") + target_route + ("#" + fragment if fragment else ""))
                        local += 1
                    else:
                        parsed_url = urllib.parse.urlsplit(target)
                        expected.append(urllib.parse.urlunsplit(parsed_url._replace(path=parsed_url.path or "/")))
                        outbound += 1
                actual = collections.Counter(article.links)
                assert all(actual[url] >= count for url, count in collections.Counter(expected).items()), (file, expected, article.links)
                heading_count += len(headings)
                code_count += len(code)
                paths[route] = html_file
            http_checks(project, base, paths)
            print(base, f"{len(paths)} pages; {heading_count} IDs; {code_count} exact code blocks; {local} mapped local links; {outbound} outbound link occurrences; no images or scripts; GET/HEAD/404 passed")
    if os.environ.get("LUME_UPSTREAM_ROOT"):
        assert source == {name: pinned(name) for name in PINS}
    print("No upstream content copied into the repository or source executed.")


if __name__ == "__main__":
    main()

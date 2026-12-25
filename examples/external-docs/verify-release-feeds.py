"""Read verified public feed snapshots and test the existing link-only workflow.

No feed contents, HTML, remote URLs or source code are executed. The caller
downloads the public snapshots separately; build/preview only use local files.
"""
import datetime
import hashlib
import json
import re
import socket
import subprocess
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

source, feed_dir, root = map(lambda p: Path(p).resolve(), sys.argv[1:4])
pins = {
    "lume-js.md": "eb019678e39bd25d8c35fc8d676416a10adc0c52",
    "vite.md": "3ff1d33360c13fe28d12ceccddc10f9f2b332325",
    "stella.md": "fd3e658e077fa857e71eddfe20ea017d4a37b58d",
}
for name, expected in pins.items():
    data = (source / name).read_bytes()
    assert hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest() == expected
assert "## [2.8.0] - 2026-12-23" in (source / "lume-js.md").read_text(encoding="utf-8")
assert "(2026-12-24)" in (source / "vite.md").read_text(encoding="utf-8").splitlines()[0]
assert "https://github.com/stella/stella/releases.atom" in (source / "stella.md").read_text(encoding="utf-8")

ns = {"atom": "http://www.w3.org/2005/Atom"}
repos = {"lume-js": "sathvikc/lume-js", "vite": "vitejs/vite"}
feeds = {name: f"https://github.com/{repo}/releases.atom" for name, repo in repos.items()}
pinned_release = {"lume-js": "v2.8.0", "vite": "v8.4.6"}
feed_receipts = {}
def parse_time(value):
    assert value and re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})", value)
    assert datetime.datetime.fromisoformat(value.replace("Z", "+00:00")).tzinfo is not None

for name, repo in repos.items():
    data = (feed_dir / (name + ".atom")).read_bytes()
    assert 0 < len(data) <= 1024 * 1024
    # These are known HTTPS public GitHub feed snapshots, not an import
    # service. Reject declarations rather than accepting external entities.
    xml = data.decode("utf-8", errors="strict")
    assert not re.search(r"<!\s*(?:DOCTYPE|ENTITY)\b", xml, re.I)
    headers = (feed_dir / (name + ".headers")).read_text(encoding="latin-1")
    statuses = re.findall(r"^HTTP/(?:1\.1|2|3) (\d{3})(?:\s|$)", headers, re.M)
    assert statuses and statuses[-1] == "200"
    types = re.findall(r"^content-type:\s*([^\r\n]+)", headers, re.I | re.M)
    assert types and types[-1].split(";", 1)[0].strip().lower() == "application/atom+xml"
    tree = ET.fromstring(xml)
    assert tree.tag == "{" + ns["atom"] + "}feed"
    assert tree.findtext("atom:id", namespaces=ns)
    assert tree.findtext("atom:title", namespaces=ns)
    parse_time(tree.findtext("atom:updated", namespaces=ns))
    entries = tree.findall("atom:entry", ns)
    assert entries
    ids = set()
    row = []
    for entry in entries:
        identifier = entry.findtext("atom:id", namespaces=ns)
        title = entry.findtext("atom:title", namespaces=ns)
        updated = entry.findtext("atom:updated", namespaces=ns)
        assert identifier and identifier not in ids and title
        ids.add(identifier)
        parse_time(updated)
        link = next(link.attrib["href"] for link in entry.findall("atom:link", ns)
                    if link.get("rel") == "alternate")
        target = urlsplit(link)
        assert target.scheme == "https" and target.netloc == "github.com"
        assert target.path.startswith("/" + repo + "/releases/tag/") and not target.query and not target.fragment
        row.append({"title": title, "id": identifier, "updated": updated, "link": link})
    # A live feed is rolling, so future captures need not contain the
    # historical pinned version. Record overlap, do not fake a missing entry.
    feed_receipts[name] = {"sha256": hashlib.sha256(data).hexdigest(), "count": len(row),
                           "pinnedOverlap": [entry for entry in row if entry["title"] == pinned_release[name]],
                           "entries": row}

class Doc(HTMLParser):
    def __init__(self, body):
        super().__init__(convert_charrefs=True)
        self.anchors, self.head_links, self.scripts = [], [], 0
        self.feed(body)
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "a":
            self.anchors.append(a.get("href"))
        if tag == "link":
            self.head_links.append(a)
        if tag == "script":
            self.scripts += 1

def write(file, text):
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(text, encoding="utf-8")

config = root / "lume.config.mjs"
output = root / "dist-docs"
assert not config.exists() and not (root / "lume-js").exists() and not (root / "vite").exists()
for name, version in pinned_release.items():
    write(root / name / "index.md", f"# {name} documentation\n\n[Release notes](changes.md).\n")
    write(root / name / "changes.md", f"# Release notes\n\n## {version}\n\n[Pinned release](https://github.com/{repos[name]}/releases/tag/{version}).\n")

cli = root / "node_modules/lume-docs/src/cli.js"
def run(*args):
    return subprocess.check_output(["node", str(cli), *args], cwd=root, text=True)
assert run("--version").strip() == "0.33.1"
def fail(expected, *args):
    result = subprocess.run(["node", str(cli), *args], cwd=root, text=True, capture_output=True)
    assert result.returncode and expected in result.stderr, (args, result.stderr)
def hashes():
    return {str(file.relative_to(output)): hashlib.sha256(file.read_bytes()).hexdigest()
            for file in output.rglob("*") if file.is_file()}

def cfg(base, enabled=False):
    return {"base": base, "siteUrl": "https://docs.example.invalid" + base, "collections": [
        {"source": name, "entry": "/" + name + "/", "label": name, "versioned": False,
         **({"theme": {"links": [{"text": "Release feed", "href": feeds[name]}]}} if enabled else {})}
        for name in repos]}

def set_config(value):
    write(config, "export default " + json.dumps(value))

synthetic_atom = ('<?xml version="1.0" encoding="utf-8"?>\n'
                  '<feed xmlns="http://www.w3.org/2005/Atom">'
                  '<id>urn:uuid:6e70d279-3860-4bc8-9ac1-b8abcd1c0568</id>'
                  '<title>Fixture</title><updated>2026-12-25T00:00:00Z</updated>'
                  '<author><name>Fixture</name></author>'
                  '<link rel="self" href="https://docs.example.invalid/feed.xml"/>'
                  '</feed>\n')
mounts, requests, failures = [], 0, 0
for base in ["/", "/project/"]:
    set_config(cfg(base))
    run("check"); run("build")
    baseline = hashes()
    set_config(cfg(base, True))
    run("check"); run("build")
    linked = hashes()
    pages = {name + "/" + part + "index.html" for name in repos for part in ["", "changes/"]}
    assert baseline.keys() == linked.keys()
    changed = {f for f in baseline if baseline[f] != linked[f]}
    assert changed == pages
    for name in repos:
        for part in ["", "changes/"]:
            path = name + "/" + part
            doc = Doc((output / path / "index.html").read_text(encoding="utf-8"))
            assert doc.anchors.count(feeds[name]) == 1
            assert all(other == name or feeds[other] not in doc.anchors for other in repos)
            assert doc.scripts == 0
            assert [link["href"] for link in doc.head_links if link.get("rel") == "canonical"] == ["https://docs.example.invalid" + base + path]
            assert not any(link.get("type") in ["application/atom+xml", "application/rss+xml"] for link in doc.head_links)
    run("build")
    assert hashes() == linked
    # A source feed is not currently a supported XML asset; accepting arbitrary
    # XML would be different from generating a narrow trusted feed.
    source_xml = root / "lume-js" / "feed.xml"
    write(source_xml, synthetic_atom)
    fail("Unsupported content file: feed.xml", "check")
    fail("Unsupported content file: feed.xml", "build")
    assert hashes() == linked
    source_xml.unlink()
    failures += 2
    invalid = cfg(base)
    invalid["collections"][0]["theme"] = {"links": [{"text": "Local feed", "href": "/feed.xml"}]}
    set_config(invalid)
    fail("Theme link must be a site route or absolute HTTP(S) URL", "check")
    failures += 1
    set_config(cfg(base, True))
    # Demonstrate why dropping an XML document into the managed build output
    # is not a durable author workflow. This is only disposable test output.
    manual = output / "feed.xml"
    write(manual, synthetic_atom)
    run("build")
    assert not manual.exists() and hashes() == linked

    # Actual local preview serves the exact ordinary linked pages.
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    child = subprocess.Popen(["node", str(cli), "preview", str(port)], cwd=root,
                             stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    try:
        origin = f"http://127.0.0.1:{port}"
        deadline = time.monotonic() + 10
        while True:
            try:
                with urllib.request.urlopen(origin + base + "lume-js/", timeout=1):
                    break
            except OSError:
                assert child.poll() is None and time.monotonic() < deadline
                time.sleep(0.05)
        for page in sorted(pages):
            url = origin + base + page.removesuffix("index.html")
            with urllib.request.urlopen(url, timeout=5) as response:
                assert response.status == 200
                mime = response.headers["Content-Type"]
                assert mime.startswith("text/html")
                assert hashlib.sha256(response.read()).hexdigest() == linked[page]
            with urllib.request.urlopen(urllib.request.Request(url, method="HEAD"), timeout=5) as response:
                assert response.status == 200 and response.headers["Content-Type"] == mime and not response.read()
            requests += 1
    finally:
        child.terminate()
        child.communicate(timeout=5)
    set_config(cfg(base))
    run("build")
    assert hashes() == baseline
    mount = {"base": base, "files": len(baseline), "linkedPagesChanged": len(changed), "defaultHashes": baseline}
    mounts.append(mount)
    write(root / ("root-receipt.json" if base == "/" else "project-receipt.json"), json.dumps(linked, indent=2))
    config.unlink()

write(root / "feed-receipt.json", json.dumps({"feeds": feed_receipts, "mounts": mounts,
                                              "getHeadPairs": requests, "rejectedChecks": failures}, indent=2))
print(json.dumps({"feeds": [{name: {key: value[key] for key in ["count", "sha256", "pinnedOverlap"]}}
                          for name, value in feed_receipts.items()],
                  "mounts": [{key: value[key] for key in ["base", "files", "linkedPagesChanged"]} for value in mounts],
                  "getHeadPairs": requests, "rejectedChecks": failures}, indent=2))

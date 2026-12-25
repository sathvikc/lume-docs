"""Prepare a search-oriented projection of two immutable official Python doc archives."""
import hashlib
import json
import re
import string
import sys
import zipfile
from pathlib import Path
from lxml import etree, html

source, root = map(lambda p: Path(p).resolve(), sys.argv[1:3])
assert etree.LXML_VERSION[:3] == (6, 1, 1)
pins = {
    "3.13.0": "bfda676cc27992bdc1fec532fb8c826086a36cbf2a5ca95f34a224f10ff2cf9c",
    "3.14.0": "ca956069ba216b37002594d4c2756cea4e24a6dcf3540363c4a1fa172dbba451",
}
categories = {"library", "reference", "howto", "tutorial", "c-api", "extending",
              "using", "installing", "distributing", "faq", "whatsnew"}
# Body-mode workload uses all source paragraphs of these complete categories,
# not repeated synthetic pages or arbitrary paragraph truncation.
body_categories = {"reference", "howto", "tutorial"}
assert not (root / "python-3.13.0").exists() and not (root / "python-3.14.0").exists()
def squash(text):
    return re.sub(r"\s+", " ", text).strip()
def md(text):
    # Prevent copied text from becoming Markdown links, directives or HTML.
    return "".join(f"&#{ord(ch)};" if ch in string.punctuation else ch for ch in text)
def write(file, text):
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(text, encoding="utf-8")

inventory = {}
for version, digest in pins.items():
    archive = source / f"python-{version}.zip"
    assert hashlib.sha256(archive.read_bytes()).hexdigest() == digest
    folder = root / ("python-" + version)
    body_folder = root / ("guide-" + version)
    prefix = "python-" + version + "-docs-html/"
    counts = {"pages": 0, "headings": 0, "paragraphs": 0, "guidePages": 0, "guideHeadings": 0}
    parser = html.HTMLParser(encoding="utf-8", no_network=True)
    with zipfile.ZipFile(archive) as z:
        assert all(name.startswith(prefix) for name in z.namelist())
        for name in sorted(z.namelist()):
            relative = name.removeprefix(prefix)
            category = relative.split("/")[0]
            if not relative.endswith(".html") or category not in categories:
                continue
            assert re.fullmatch(r"[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)*\.html", relative)
            tree = html.fromstring(z.read(name), parser=parser)
            mains = tree.xpath('//*[@role="main"]')
            assert len(mains) == 1, relative
            main = mains[0]
            for node in main.xpath('.//nav|.//aside|.//script|.//style|.//template|.//pre|.//a[contains(concat(" ", normalize-space(@class), " "), " headerlink ")]'):
                if node.getparent() is not None:
                    node.drop_tree()
            rows = []
            title = None
            headings = paragraphs = 0
            for node in main.xpath('.//h1|.//h2|.//h3|.//h4|.//h5|.//h6|.//p|.//dt'):
                text = squash(node.text_content())
                if not text:
                    continue
                if node.tag.startswith("h"):
                    if title is None:
                        title = text
                    else:
                        rows.append("#" * max(2, int(node.tag[1])) + " " + md(text))
                        headings += 1
                else:
                    rows.append(md(text))
                    paragraphs += 1
            assert title, relative
            source_url = f"https://docs.python.org/release/{version}/{relative}"
            page = "# " + md(title) + "\n\n" + "\n\n".join(rows) + "\n\n"
            page += f"Search benchmark extract from [Python {version} documentation]({source_url}); headings and prose only. [Original copyright and license](/{'license.txt'}).\n"
            # Attributions are local to each collection.
            filename = relative.removesuffix(".html") + ".md"
            write(folder / filename, page)
            counts["pages"] += 1
            counts["headings"] += headings
            counts["paragraphs"] += paragraphs
            if category in body_categories:
                write(body_folder / filename, page)
                counts["guidePages"] += 1
                counts["guideHeadings"] += headings
        # Preserve complete text of the original license and copyright
        # pages, not the HTML, in the disposable benchmark collections.
        license_text = []
        for file in ["license.html", "copyright.html"]:
            doc = html.fromstring(z.read(prefix + file), parser=parser)
            main = doc.xpath('//*[@role="main"]')[0]
            license_text.append(main.text_content())
        for directory in [folder, body_folder]:
            write(directory / "license.txt", "\n".join(license_text))
            write(directory / "index.md", f"# Python {version} documentation extract\n\nSearch benchmark from official published documentation. Headings and prose only; no executable source. [Original copyright and license](license.txt).\n")
    inventory[version] = counts

def config(base, mode, guides=False):
    collections = []
    for version in reversed(list(pins)):
        slug = "py" + version.replace(".", "")
        collections.append({"source": ("guide-" if guides else "python-") + version,
                            "entry": "/" + slug + "/", "label": version, "lang": "en",
                            "search": mode, "theme": {"toc": False, "pager": False}})
    return {"base": base, "collections": collections}
configurations = {}
for base in ["/", "/project/"]:
    for mode in [True, "body", "body-words"]:
        for guides in ([False] if mode is True else [False, True]):
            label = ("root" if base == "/" else "project") + "-" + ("title" if mode is True else mode) + ("-guides" if guides else "")
            configurations[label] = config(base, mode, guides)
write(root / "search-configs.json", json.dumps(configurations, indent=2))
write(root / "search-inventory.json", json.dumps(inventory, indent=2))
print(json.dumps(inventory, indent=2))

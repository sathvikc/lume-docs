"""Independently check every generated search destination and anchor."""
import json
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit
from lxml import html

root = Path(sys.argv[1]).resolve()
config = json.loads((root / "search-configs.json").read_text())[sys.argv[2]]
out = root / "dist-docs"
ids = {}
results = {}
for collection in config["collections"]:
    base, entry = config["base"], collection["entry"]
    page = out / entry.strip("/") / "_search" / "index.html"
    tree = html.fromstring(page.read_bytes())
    links = tree.xpath('//*[@id="search-results"]/li/a/@href')
    fragments = 0
    for link in links:
        target = urlsplit(link)
        assert not target.scheme and not target.netloc and not target.query
        assert target.path.startswith(base + entry.lstrip("/"))
        relative = target.path.removeprefix(base)
        dest = out / relative / "index.html"
        assert dest.is_file(), link
        if dest not in ids:
            reading = html.fromstring(dest.read_bytes())
            assert not reading.xpath('//script'), link
            ids[dest] = set(reading.xpath('//@id'))
        if target.fragment:
            assert unquote(target.fragment) in ids[dest], link
            fragments += 1
    results[entry] = {"links": len(links), "fragments": fragments}
print(json.dumps(results, indent=2))

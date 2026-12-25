#!/usr/bin/env python3
"""Pinned multilingual SEO metadata check using the actual installed CLI."""
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

SOURCES = [
    dict(lang="en", label="English", direction="ltr", repo="rust-lang/book", ref="0dc9b6b273e51160f839868c1b8287a4e4221cec", prefix="src/", sha="a70b2db6d39201822c1e77379dca127d19e446d2", heading="Project Directory Setup", route="directory-setup", apache="38634daab005dcffd47d8a68bd958c809fe2b59a"),
    dict(lang="ar", label="العربية", direction="rtl", repo="Khaled-Ghallab/book-rust-ar", ref="f01222ab7c286f478053bd39b762f3c8603e85f3", prefix="src/", sha="219bcefab3ba95fb6f5ea5d9dec73ef5409a8445", heading="إعداد مجلد المشروع", route="dalil", apache="38634daab005dcffd47d8a68bd958c809fe2b59a"),
    dict(lang="fr", label="Français", direction="ltr", repo="jimskapt/rust-book-fr", ref="42bfcc8ccea02a1272e5fda936dd593b88361b80", prefix="FRENCH/src/", sha="eb663f8a994ac10d3e01e6236d63d48e686061dc", heading="Créer un dossier projet", route="dossier-projet", apache="16fe87b06e802f094b3fbb0894b137bca2b16ef1"),
]
MIT = "25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f"


def pinned(spec, file, sha):
    local = os.getenv("LUME_SEO_SOURCE")
    if local:
        data = (Path(local) / spec["lang"] / Path(file).name).read_bytes()
    else:
        url = f"https://raw.githubusercontent.com/{spec['repo']}/{spec['ref']}/{file}"
        data = subprocess.check_output(["curl", "-fsSL", "--max-time", "60", url])
    assert hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest() == sha, file
    return data.decode()


def make_fixture(root):
    collections, groups, article_routes = [], [], {}
    excerpts = {}
    for spec in SOURCES:
        file = spec["prefix"] + "ch01-02-hello-world.md"
        text = pinned(spec, file, spec["sha"])
        pinned(spec, "LICENSE-MIT", MIT)
        pinned(spec, "LICENSE-APACHE", spec["apache"])
        start = text.index("### " + spec["heading"] + "\n")
        if spec["lang"] == "fr":
            end = text.index("<!--\n### Writing and Running a Rust Program", start)
            # French source retains English originals in comments; keep only
            # the actual visible translated text, including its two code blocks.
            excerpt = re.sub(r"<!--.*?-->", "", text[start:end], flags=re.S).strip()
        else:
            end = text.index("<!-- Old headings.", start)
            excerpt = text[start:end].strip()
        excerpt = excerpt.replace("### ", "# ", 1)
        assert len(re.findall(r"^"+chr(96)*3+r"[a-z]+", excerpt, re.M)) == 2
        prefix = f"https://github.com/{spec['repo']}/blob/{spec['ref']}/"
        excerpts[spec["lang"]] = excerpt + "\n\n[Source](" + prefix + file + ") · [MIT](" + prefix + "LICENSE-MIT) · [Apache-2.0](" + prefix + "LICENSE-APACHE)\n"
    for version in ["current", "archive"]:
        group = []
        for spec in SOURCES:
            key = spec["lang"] + "-" + version
            entry = "/" + key + "/"
            route = entry + spec["route"] + "/"
            source = root / key
            source.mkdir()
            label = spec["label"] + (" 2" if version == "current" else " 1")
            (source / "index.md").write_text("# " + label + "\n\n[Topic](setup.md)\n")
            (source / "setup.md").write_text(excerpts[spec["lang"]])
            pages = [{"file": "index.md"}, {"file": "setup.md", "route": route}]
            if key == "en-current":
                (source / "unmapped.md").write_text("# Unmapped page\n\nNo declared translation.\n")
                pages.append({"file": "unmapped.md"})
            collections.append(dict(label=label, source=key, entry=entry, lang=spec["lang"], dir=spec["direction"], versioned=True, noindex=version=="archive", navigation=[dict(title=label,pages=pages)]))
            article_routes[route] = key
            group.append(route)
        groups.append(group)
    return collections, groups, article_routes


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.head = False
        self.canonical = []
        self.alternates = []
        self.body_alternates = []
        self.links = []
        self.ids = set()
        self.noindex = False
        self.language = None
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            assert a["id"] not in self.ids
            self.ids.add(a["id"])
        if tag == "html":
            self.language = a.get("lang")
        if tag == "head":
            self.head = True
        if tag == "link" and a.get("rel") == "canonical":
            assert self.head
            self.canonical.append(a["href"])
        if tag == "link" and a.get("rel") == "alternate":
            assert self.head
            assert set(a) == {"rel", "hreflang", "href"}
            self.alternates.append((a["hreflang"], a["href"]))
        if tag == "meta" and a.get("name") == "robots" and a.get("content") == "noindex":
            assert self.head
            self.noindex = True
        if tag == "a" and "href" in a:
            self.links.append(a["href"])
            if "hreflang" in a:
                self.body_alternates.append((a["hreflang"], a["href"]))

    def handle_endtag(self, tag):
        if tag == "head":
            self.head = False


def run(cli, root, *args):
    return subprocess.check_output(["node", str(cli), *args], cwd=root, text=True)


def snapshot(root):
    return {str(p.relative_to(root)): p.read_bytes() for p in sorted(root.rglob("*")) if p.is_file()}


def page_file(route):
    return route.strip("/") + "/index.html" if route != "/" else "index.html"


def configure(root, collections, groups, base, mode):
    cs = [dict(c) for c in collections]
    if mode == "mixed":
        next(c for c in cs if c["source"] == "fr-current")["noindex"] = True
    if mode == "singleton":
        for c in cs:
            if c["source"] in ("fr-current", "ar-current"):
                c["noindex"] = True
    if mode == "archive-indexable":
        for c in cs:
            c["noindex"] = False
    config = dict(title="Rust", entry="/en-current/", base=base, search=True, collections=cs,
                  redirects={"/old-topic/":"/en-current/directory-setup/"})
    if mode != "plain":
        config["translations"] = groups
    if mode != "local":
        config["siteUrl"] = "https://docs.example.invalid:8443" + base
        if mode != "no-sitemap":
            config["sitemap"] = True
    (root / "lume.config.mjs").write_text("export default "+json.dumps(config,ensure_ascii=False)+";\n")
    return config


def audit(files, config, article_routes, groups, candidate=False):
    base = config["base"]
    site = config.get("siteUrl")
    cs = {c["source"]: c for c in config["collections"]}
    expected_index = set()
    parsed = {f: Page(b.decode()) for f,b in files.items() if f.endswith(".html")}
    reading = json.loads(files["manifest.json"])
    route_pages = {p["route"]: parsed[page_file(p["route"])] for p in reading}
    route_owners = {}
    for p in reading:
        route = p["route"]
        owner = next(c for c in cs.values() if route.startswith(c["entry"]))
        route_owners[route] = owner
        page = route_pages[route]
        assert page.language == owner["lang"]
        assert page.noindex == owner["noindex"]
        assert page.canonical == ([site+route[1:]] if site else []), route
        if not owner["noindex"] and site:
            expected_index.add(site+route[1:])
    if "sitemap.xml" in files:
        xml = ET.fromstring(files["sitemap.xml"])
        ns = {"s":"http://www.sitemaps.org/schemas/sitemap/0.9"}
        assert xml.tag == "{http://www.sitemaps.org/schemas/sitemap/0.9}urlset"
        entries = [u.find("s:loc",ns).text for u in xml.findall("s:url",ns)]
        assert set(entries) == expected_index and len(entries)==len(expected_index)
        assert all(len(list(u))==1 for u in xml.findall("s:url",ns))
    else:
        assert not config.get("sitemap")
    expected = {}
    if config.get("translations"):
        for group in groups:
            # Visible navigation still includes every explicitly mapped page.
            visible = [(route_owners[r]["lang"],base+r[1:]) for r in group]
            eligible = [r for r in group if not route_owners[r]["noindex"]]
            alternates = [(route_owners[r]["lang"],site+r[1:]) for r in eligible] if site and len(eligible)>1 else []
            for r in group:
                assert route_pages[r].body_alternates == visible, r
                if candidate and r in eligible and alternates:
                    expected[r] = alternates
    alternate_count = 0
    for route, page in route_pages.items():
        assert page.alternates == expected.get(route,[]), (route, page.alternates, expected.get(route,[]))
        if page.alternates:
            assert (route_owners[route]["lang"],site+route[1:]) in page.alternates
            for lang,url in page.alternates:
                target = "/" + url[len(site):]
                assert route_pages[target].canonical == [url] and not route_pages[target].noindex
                assert route_pages[target].alternates == page.alternates
        alternate_count += len(page.alternates)
    for f,page in parsed.items():
        if f not in {page_file(r) for r in route_pages}:
            assert not page.alternates, f
    # Every local, base-prefixed navigation URL and declared fragment remains
    # resolvable; HTML graph ignores external source/license attribution.
    local_links = fragments = 0
    for f,page in parsed.items():
        current = "http://127.0.0.1"+base+f.removesuffix("index.html")
        for href in page.links:
            url = urllib.parse.urlsplit(urllib.parse.urljoin(current,href))
            if url.netloc != "127.0.0.1":
                continue
            assert url.path.startswith(base),(f,href)
            path = urllib.parse.unquote(url.path[len(base):])
            target = path+"index.html" if not path or path.endswith("/") else path
            assert target in files,(f,href)
            local_links += 1
            if url.fragment:
                assert urllib.parse.unquote(url.fragment) in parsed[target].ids,(f,href)
                fragments += 1
    return dict(pages=len(reading),files=len(files),alternatePages=len(expected),alternateLinks=alternate_count,indexableCanonicals=len(expected_index),localLinks=local_links,fragments=fragments)


def preview(cli, root, config, files):
    base=config["base"]
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0));port=sock.getsockname()[1]
    child=subprocess.Popen(["node",str(cli),"preview",str(port)],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        line=child.stdout.readline()
        assert line and child.poll() is None,line
        origin=f"http://127.0.0.1:{port}"+base
        checked=0
        for file in ["en-current/directory-setup/index.html","ar-current/dalil/index.html","fr-current/dossier-projet/index.html","en-archive/directory-setup/index.html","en-current/unmapped/index.html","en-current/_search/index.html","old-topic/index.html"]+ (["sitemap.xml"] if "sitemap.xml" in files else []):
            route=file.removesuffix("index.html")
            with urllib.request.urlopen(origin+route,timeout=5) as r:
                assert r.status==200 and r.read()==files[file],file
            with urllib.request.urlopen(urllib.request.Request(origin+route,method="HEAD"),timeout=5) as r:
                assert r.status==200 and ("xml" if file.endswith(".xml") else "text/html") in r.headers["Content-Type"],file
            checked+=1
        try:
            urllib.request.urlopen(origin+"ar-current/unmapped/",timeout=5)
            raise AssertionError("missing route unexpectedly exists")
        except urllib.error.HTTPError as e:
            assert e.code==404
        return checked
    finally:
        child.terminate()
        try:child.wait(timeout=5)
        except subprocess.TimeoutExpired:child.kill();child.wait()


def main():
    old=Path(sys.argv[1]).resolve()
    new=Path(sys.argv[2]).resolve() if len(sys.argv)>2 else None
    with tempfile.TemporaryDirectory(prefix="lume-seo-") as tmp:
        root=Path(tmp)
        collections,groups,routes=make_fixture(root)
        for base in ["/","/project/"]:
            for mode in (["public"] if new is None else ["plain","local","public","mixed","singleton","archive-indexable","no-sitemap"]):
                config=configure(root,collections,groups,base,mode)
                run(old,root,"check");run(old,root,"build")
                baseline=snapshot(root/"dist-docs")
                stats=audit(baseline,config,routes,groups)
                assert stats["alternateLinks"]==0
                if new:
                    run(new,root,"check");run(new,root,"build")
                    candidate=snapshot(root/"dist-docs")
                    revised=audit(candidate,config,routes,groups,True)
                    assert candidate.keys()==baseline.keys()
                    changed=[f for f in candidate if candidate[f]!=baseline[f]]
                    assert len(changed)==revised["alternatePages"]
                    for f in changed:
                        assert f.endswith(".html")
                        # Strip only added head annotations; no body or other metadata change.
                        assert re.sub(rb'<link rel="alternate" hreflang="[^"]+" href="[^"]+" />',b'',candidate[f])==baseline[f],f
                    run(new,root,"build");assert snapshot(root/"dist-docs")==candidate
                    count=preview(new,root,config,candidate)
                    print(json.dumps(dict(base=base,mode=mode,baselineHeadAlternates=0,**revised,changed=changed,gets=count,heads=count,missing404=1,deterministic=True),ensure_ascii=False))
                else:
                    print(json.dumps(dict(base=base,mode=mode,**stats,bodyLanguageLinks=18,headAlternates=0),ensure_ascii=False))


if __name__=="__main__":
    main()

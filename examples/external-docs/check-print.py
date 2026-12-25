"""Replay the PDF extraction checks after verify-print.mjs for both installs.

Requires pdftotext and PyMuPDF (test tools only).
"""
import json
import re
import subprocess
import sys
from pathlib import Path
import fitz

old, new, ssr = map(Path, sys.argv[1:4])
normalize = lambda text: re.sub(r"\s+", "", text)
code = next(code for code in re.findall(r'```js\n([\s\S]*?)\n```', (ssr / "docs/api-streams.md").read_text())
            if "Promise.resolve('<Seasonal>')" in code)
rust = 'let guess: u32 = "42".parse().expect("Not a number!");'
old_obs, new_obs = [json.loads((root / "observations.json").read_text()) for root in (old, new)]
assert len(old_obs) == len(new_obs) == 8
for a, b in zip(old_obs, new_obs):
    assert a["key"] == b["key"] and a["screen"] == b["screen"] and a["screenHash"] == b["screenHash"]
    assert b["print"]["color"] == "rgb(17, 17, 17)" and b["print"]["code"] == "pre-wrap"
    assert b["print"]["nav"] == "none"
    for root, fixed in ((old, False), (new, True)):
        path = root / "pdf" / (a["key"] + ".pdf")
        text = subprocess.check_output(["pdftotext", "-layout", str(path), "-"], text=True)
        assert (normalize(code) in normalize(text)) == fixed
        assert (normalize(rust) in normalize(text)) == fixed
        assert ("PRINT-NAVIGATION-CONTROL" in text) != fixed
        assert "PRINT-CLOSED-DETAILS-CONTROL" not in text
        assert "Architecture-dependent" in text and "usize" in text
        if fixed:
            assert "98_222" in text and "0b1111_0000" in text
        with fitz.open(path) as pdf:
            assert len(pdf) == 2
            links = [link.get("uri") or "" for page in pdf for link in page.get_links()]
            assert any("sathvikc/lume-ssr/blob/285c7ec8" in uri for uri in links)
            assert any("book/blob/0dc9b6" in uri or "book-rust-ar/blob/f01222" in uri for uri in links)
            if fixed:
                spans = [s for page in pdf for block in page.get_text("dict")["blocks"]
                         for line in block.get("lines", []) for s in line["spans"]]
                assert any("Rust" in s["text"] and s["color"] == 0x111111 for s in spans)
                assert all(0 <= s["bbox"][0] <= s["bbox"][2] <= pdf[0].rect.width and
                           0 <= s["bbox"][1] <= s["bbox"][3] <= pdf[0].rect.height for s in spans)
    if "en-light" in a["key"]:
        for root in (old, new):
            text = subprocess.check_output(["pdftotext", "-layout", str(root / "pdf" / (a["key"] + "-open.pdf")), "-"], text=True)
            assert "PRINT-CLOSED-DETAILS-CONTROL" in text
print("8 paired PDFs, full source code comparison, numeric RTL literals, links, print colors, bounds, closed/open details, 8 identical screen pixels.")

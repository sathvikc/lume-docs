"""Build a small, pinned JAX equation excerpt with normal installed Lume Docs.

Use a new disposable consumer with lume-docs@0.33.1 installed. The author-side
renderer is Matplotlib 3.10.8 (MathText only, never an external TeX process).
"""
import hashlib
import io
import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

import matplotlib
from matplotlib.mathtext import math_to_image
from PIL import Image

source, root = map(lambda p: Path(p).resolve(), sys.argv[1:3])
assert matplotlib.__version__ == "3.10.8"
rev = "532b404d77afa5b5748d1d100b61af2b43439488"
source_file = source / "jacobian-vector-products.md"
license_file = source / "LICENSE"

def blob(file):
    data = file.read_bytes()
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()

assert blob(source_file) == "afe6152d266f8c308d4b67f90d6f4f303c24a6af"
assert blob(license_file) == "d645695673349e3947e8e5ae42332d0ac3164cd7"
source_text = source_file.read_text()
formulas = re.findall(r"^\$([^$]+)\$[.,]?$", source_text, re.M)[:8]
assert len(formulas) == 8
inline = re.search(r"given a function \$([^$]+)\$", source_text).group(1)
descriptions = [
    "The Jacobian of f at x is a real matrix with m rows and n columns.",
    "The Jacobian of f at x maps a real n-dimensional vector to a real m-dimensional vector.",
    "The derivative takes a real n-dimensional input and returns a linear map from real n-dimensional to real m-dimensional vectors.",
    "Map the input point x and tangent vector v to the Jacobian of f at x multiplied by v.",
    "Map x and v to v multiplied on the left of the Jacobian of f at x.",
    "Map x and v to the transpose of the Jacobian of f at x multiplied by v.",
    "The transposed Jacobian of f at x maps a real m-dimensional vector to a real n-dimensional vector.",
    "Map x and v to the second derivative of f at x multiplied by v.",
]
assert len(descriptions) == len(formulas)
config = {"text.usetex": False, "mathtext.fontset": "dejavusans", "savefig.facecolor": "white", "savefig.transparent": False}

def render(expression):
    data = io.BytesIO()
    with matplotlib.rc_context(config):
        math_to_image("$" + expression + "$", data, dpi=200, format="png", color="black")
    body = data.getvalue()
    with Image.open(io.BytesIO(body)) as image:
        assert image.format == "PNG"
        assert image.width > 0 and image.height > 0
        assert image.width < 3000 and image.height < 300
        pixels = image.convert("RGBA")
        assert pixels.getchannel("A").getextrema() == (255, 255)
        assert pixels.convert("L").getextrema() == (0, 255)
    return body

for bad in [r"\href{https://example.invalid}{x}", r"\includegraphics{x}", r"\begin{align}x&=1\end{align}"]:
    try:
        render(bad)
    except ValueError:
        pass
    else:
        raise AssertionError("unsupported expression unexpectedly rendered")

def write(file, value):
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(value, encoding="utf-8")

# Refuse to overwrite an arbitrary source tree, including a prior verifier run.
assert not (root / "math-en").exists() and not (root / "math-rtl").exists()
assert not (root / "lume.config.mjs").exists()
source_link = f"https://github.com/jax-ml/jax/blob/{rev}/docs/jacobian-vector-products.md"
license_link = f"https://github.com/jax-ml/jax/blob/{rev}/LICENSE"
attribution = f"Formula excerpts adapted from [JAX documentation]({source_link}) ([Apache 2.0]({license_link})). [Local license](license.txt).\n"
raw = "# Baseline equations\n\nInline: $" + inline + "$.\n\n" + "\n\n".join("$" + math + "$" for math in formulas) + "\n\n"
# Include a synthetic markdown conflict as a control (not part of JAX).
raw += "Subscripts: $x_i+y_j$.\n\n<math><mi>x</mi></math>\n\n" + attribution
portable = "# Portable equations\n\nLet f map a real n-dimensional vector to a real m-dimensional vector. The exact inline source is `" + inline + "`.\n\n"
for index, (formula, description) in enumerate(zip(formulas, descriptions), 1):
    portable += f"## Equation {index}\n\n![{description}](equations/eq-{index}.png)\n\nSource:\n\n```math\n{formula}\n```\n\n"
portable += "Subscript control: `x_i+y_j`.\n\n" + attribution

for folder in ["math-en", "math-rtl"]:
    content = root / folder
    write(content / "index.md", portable)
    write(content / "baseline.md", raw)
    (content / "license.txt").write_bytes(license_file.read_bytes())
    for i, formula in enumerate(formulas, 1):
        file = content / "equations" / f"eq-{i}.png"
        file.parent.mkdir(exist_ok=True)
        rendered = render(formula)
        assert rendered == render(formula), "same-process rendering should be deterministic"
        file.write_bytes(rendered)
assert all((root / "math-en" / "equations" / f"eq-{i}.png").read_bytes() ==
           (root / "math-rtl" / "equations" / f"eq-{i}.png").read_bytes() for i in range(1, 9))

class Article(HTMLParser):
    def __init__(self, body):
        super().__init__(convert_charrefs=True)
        self.inside = False
        self.tags, self.text, self.images, self.code = [], [], [], []
        self.in_code = False
        self.feed(body)
    def handle_starttag(self, tag, attrs):
        if tag == "article":
            self.inside = True
        if self.inside:
            self.tags.append(tag)
            if tag == "img":
                self.images.append(dict(attrs))
            if tag == "code":
                self.code.append("")
                self.in_code = True
    def handle_endtag(self, tag):
        if tag == "article":
            self.inside = False
        if tag == "code":
            self.in_code = False
    def handle_data(self, data):
        if self.inside:
            self.text.append(data)
            if self.in_code:
                self.code[-1] += data

cli = root / "node_modules/lume-docs/src/cli.js"
def run(*args):
    return subprocess.check_output(["node", str(cli), *args], cwd=root, text=True)
assert run("--version").strip() == "0.33.1"

def hashes():
    return {str(file.relative_to(root / "dist-docs")): hashlib.sha256(file.read_bytes()).hexdigest()
            for file in (root / "dist-docs").rglob("*") if file.is_file()}

receipts = []
for base in ["/", "/project/"]:
    # RTL is a direction stress control, not a claim of translated JAX prose.
    cfg = {"base": base, "collections": [
        {"source": "math-en", "entry": "/en/", "label": "English", "lang": "en"},
        {"source": "math-rtl", "entry": "/rtl/", "label": "RTL stress", "lang": "en", "dir": "rtl"},
    ]}
    write(root / "lume.config.mjs", "export default " + json.dumps(cfg))
    run("check")
    run("build")
    output = root / "dist-docs"
    for locale, folder in [("en", "math-en"), ("rtl", "math-rtl")]:
        baseline = Article((output / locale / "baseline/index.html").read_text())
        page = Article((output / locale / "index.html").read_text())
        assert "math" not in baseline.tags and not baseline.images
        assert all("$" + formula + "$" in "".join(baseline.text) for formula in formulas)
        assert "$x_i+y_j$" in "".join(baseline.text)  # portable plain text is not math markup
        assert "script" not in page.tags and "math" not in page.tags
        assert page.code == [inline] + [formula + "\n" for formula in formulas] + ["x_i+y_j"]
        assert [img["alt"] for img in page.images] == descriptions
        for i, img in enumerate(page.images, 1):
            path = f"{locale}/_assets/equations/eq-{i}.png"
            assert img["src"] == base + path
            assert (output / path).read_bytes() == (root / folder / f"equations/eq-{i}.png").read_bytes()
        assert (output / locale / "_assets/license.txt").read_bytes() == license_file.read_bytes()
    old = hashes()
    run("build")
    assert hashes() == old
    # Save the mount-specific generated artifacts outside the managed output
    # for an optional browser replay and independent byte comparison.
    receipts.append({"base": base, "files": len(old), "hashes": old})
    write(root / ("root-receipt.json" if base == "/" else "project-receipt.json"), json.dumps(old, indent=2))
    (root / "lume.config.mjs").unlink()
print(json.dumps({"equations": len(formulas), "unsupported": 3, "mounts": [
    {"base": item["base"], "files": item["files"]} for item in receipts
]}, indent=2))

"""Build self-hosted webfonts from LXGW WenKai Regular (fontTools + Brotli)."""

import argparse
import json
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont


PUBLIC = Path(__file__).resolve().parents[1] / "public"
FONTS = PUBLIC / "fonts"


def page_characters():
    characters = set()
    for pattern in ("*.html", "js/*.js", "data/*.json"):
        for path in PUBLIC.glob(pattern):
            text = path.read_text(encoding="utf-8")
            if path.suffix == ".json":
                text = json.dumps(json.loads(text), ensure_ascii=False)
            characters.update(map(ord, text))
    return characters


def write_subset(source, filename, points):
    with TTFont(source, recalcTimestamp=False) as font:
        builder = subset.Subsetter()
        builder.populate(unicodes=points)
        builder.subset(font)
        font.flavor = "woff2"
        font.save(FONTS / filename)


def build(source):
    with TTFont(source) as font:
        available = set(font.getBestCmap())

    # One request covers the interface and every bundled contest.
    common = available & page_characters()
    write_subset(source, "wenkai-contests.woff2", common)

    # Keep downloads bounded for future contests and arbitrary user input.
    remaining = sorted(available - common)
    faces = []
    for start in range(0, len(remaining), 2048):
        points = remaining[start : start + 2048]
        first, last = points[0], points[-1]
        filename = f"wenkai-extra-{start // 2048:02d}.woff2"
        write_subset(source, filename, points)
        faces.append(
            "@font-face {\n"
            "  font-family: 'VP WenKai Extra';\n"
            f"  src: url('./{filename}') format('woff2');\n"
            f"  unicode-range: U+{first:X}-{last:X};\n"
            "  font-display: swap;\n"
            "}\n"
        )
    (FONTS / "wenkai-extra.css").write_text("".join(faces), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="LXGWWenKai-Regular.ttf")
    build(parser.parse_args().source)

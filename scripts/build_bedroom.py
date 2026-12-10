"""Preserve the original PNG doorway and export its unchanged foreground pixels."""

from copy import deepcopy
from pathlib import Path
import re
import xml.etree.ElementTree as ET
from collections import defaultdict

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
BACKGROUNDS = ROOT / "assets" / "backgrounds"
NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", NS)
RECTANGLE = re.compile(r"M(\d+) (\d+)h(\d+)v(\d+)h-\d+z")


def svg_root(title):
    root = ET.Element(f"{{{NS}}}svg", {
        "width": "688", "height": "384", "viewBox": "0 0 688 384",
        "shape-rendering": "crispEdges",
    })
    ET.SubElement(root, f"{{{NS}}}title").text = title
    return root


def save(root, filename):
    (BACKGROUNDS / filename).write_text(ET.tostring(root, encoding="unicode") + "\n")


def extract_foreground(interior, name, polygon):
    root = svg_root(name.replace("-", " "))
    points = polygon.split()
    pairs = [tuple(map(int, point.split(","))) for point in points]
    left, right = min(x for x, _ in pairs), max(x for x, _ in pairs)
    top, bottom = min(y for _, y in pairs), max(y for _, y in pairs)
    defs = ET.SubElement(root, f"{{{NS}}}defs")
    clip = ET.SubElement(defs, f"{{{NS}}}clipPath", {"id": name + "-clip"})
    ET.SubElement(clip, f"{{{NS}}}polygon", {"points": polygon})
    group = ET.SubElement(root, f"{{{NS}}}g", {"clip-path": f"url(#{name}-clip)"})
    for path in interior:
        if not path.tag.endswith("path"):
            continue
        data = path.get("d", "")
        if RECTANGLE.sub("", data).strip():
            # Preserve any manually edited vector geometry and let the clip do its work.
            group.append(deepcopy(path))
            continue
        commands = []
        for match in RECTANGLE.finditer(data):
            x, y, width, height = map(int, match.groups())
            if x < right and x + width > left and y < bottom and y + height > top:
                commands.append(match.group())
        if commands:
            ET.SubElement(group, f"{{{NS}}}path", {"fill": path.get("fill"), "d": "".join(commands)})
    save(root, name + ".svg")


def copy_original_polygon(group, reference, points):
    """Copy the original pixels in place; do not redraw, shade, or remap the frame."""
    left, top = min(x for x, _ in points), min(y for _, y in points)
    right, bottom = max(x for x, _ in points), max(y for _, y in points)
    mask = Image.new("L", (right - left + 1, bottom - top + 1), 0)
    ImageDraw.Draw(mask).polygon([(x - left, y - top) for x, y in points], fill=255)
    colors = defaultdict(list)
    for y in range(top, bottom + 1):
        for x in range(left, right + 1):
            if not mask.getpixel((x - left, y - top)):
                continue
            rgb = reference.getpixel((x, y))
            color = "#" + "".join(f"{channel:02x}" for channel in rgb)
            colors[color].append(f"M{x} {y}h1v1h-1z")
    for color, pixels in colors.items():
        ET.SubElement(group, f"{{{NS}}}path", {"fill": color, "d": "".join(pixels)})


def frame_parts(reference):
    far = ET.Element(f"{{{NS}}}g", {"id": "original-frame-far-edge"})
    copy_original_polygon(far, reference, [
        (257, 86), (266, 84), (267, 88), (264, 119), (264, 164),
        (262, 213), (259, 241), (255, 242), (258, 204),
    ])
    near = ET.Element(f"{{{NS}}}g", {"id": "original-frame-near-jamb"})
    copy_original_polygon(near, reference, [
        (267, 88), (274, 87), (274, 179), (270, 218), (264, 240),
        (260, 241), (262, 213), (264, 164), (264, 119),
    ])
    return far, near


def main():
    reference = Image.open(BACKGROUNDS / "apartment.png").convert("RGB").resize((688, 384), Image.Resampling.NEAREST)
    root = ET.parse(BACKGROUNDS / "apartment.svg").getroot()
    interior = root.find(f"{{{NS}}}g[@id='apartment-interior']")
    if interior is None:
        raise SystemExit("apartment.svg must contain its apartment-interior group")
    # Idempotent: retain the artwork and replace only this script's doorway additions.
    for child in list(root):
        if child.get("id") in ("bedroom-door-defs", "bedroom-door-opening", "bedroom-doorframe-static"):
            root.remove(child)
    # The apartment's original vector-traced divider is already present. Remove
    # the previous opening mask and all fabricated frame/backdrop additions.
    interior.attrib.pop("mask", None)
    far, near = frame_parts(reference)
    static = ET.SubElement(root, f"{{{NS}}}g", {"id": "bedroom-doorframe-static"})
    static.extend([deepcopy(far), deepcopy(near)])
    save(root, "apartment.svg")

    for filename, group in (("bedroom-doorframe-far.svg", far), ("bedroom-doorframe.svg", near)):
        frame = svg_root("Bedroom doorway foreground")
        frame.append(group)
        save(frame, filename)
    extract_foreground(interior, "bedroom-bed", "95,127 113,109 199,110 209,128 209,169 95,169")
    extract_foreground(interior, "bedroom-wardrobe", "209,57 255,57 255,160 209,160")
    extract_foreground(interior, "kitchen-counter-front", "94,171 221,171 221,165 240,165 247,174 251,184 252,204 256,204 256,265 94,265")
    print("Restored the original PNG frame and exported five foreground layers.")


if __name__ == "__main__":
    main()

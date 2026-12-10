"""Create guest idle-right source SVGs from the existing side-facing character art.

Standing proportions follow wife-idle-right. Female profiles use guest 02's
seated-right head and bun; male profiles use the husband's side-facing head.
Outfit and age palettes follow each guest's supplied front-facing idle SVG.
"""

from copy import deepcopy
from pathlib import Path
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
CHARACTERS = ROOT / "assets" / "characters"
NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", NS)


def group(root, name):
    return root.find(f"{{{NS}}}g[@id='{name}']")


def recolor(root, palette):
    for element in root.iter():
        if element.get("fill") in palette:
            element.set("fill", palette[element.get("fill")])


def main():
    standing = ET.parse(CHARACTERS / "player" / "idle" / "wife-idle-right.svg").getroot()
    male = ET.parse(CHARACTERS / "husband" / "seated" / "husband-seated-right.svg").getroot()
    female = ET.parse(CHARACTERS / "guests" / "guest-02" / "seated" / "guest-02-seated-right.svg").getroot()
    names = ["Mongolian male guest", "Mongolian female guest", "Older Mongolian male guest", "Older Mongolian female guest"]
    outfits = [
        ("#80504e", "#99665c", "#623e42", "#b99558", "#d3b677", "#a58350", "#cfad6e"),
        ("#70556c", "#92748b", "#503e53", "#b99558", "#d3b677", "#a58350", "#cfad6e"),
        ("#9a794c", "#b99a65", "#73583e", "#365d59", "#6b8a7b", "#365d59", "#6b8a7b"),
        ("#975f50", "#b78069", "#70463f", "#40556b", "#78909c", "#40556b", "#78909c"),
    ]
    for index, outfit in enumerate(outfits, 1):
        root = deepcopy(standing)
        root.remove(group(root, "head"))
        root.remove(group(root, "braid"))
        root.find(f"{{{NS}}}title").text = names[index - 1] + " — standing facing right"
        fabric, highlight, shade, trim, trim_light, sash, sash_light = outfit
        recolor(root, {"#365d59": fabric, "#52766b": highlight, "#284743": shade,
                       "#b99558": trim, "#d3b677": trim_light, "#957747": trim,
                       "#9a6749": sash, "#c0935a": sash_light})
        if index >= 3:
            recolor(root, {"#bd8865": "#b78060", "#dfb184": "#d8aa80"})
        reference = female if index % 2 == 0 else male
        head = deepcopy(group(reference, "head"))
        if index % 2:
            # The supplied male guests do not have the husband's mustache.
            for path in list(head):
                if path.get("d") == "M31 19h3v2h-3z":
                    head.remove(path)
        else:
            bun = deepcopy(group(reference, "hair-bun"))
            if index >= 3:
                recolor(bun, {"#30272b": "#51494a", "#514044": "#8a8580", "#68504c": "#b8b0a1"})
            root.insert(list(root).index(group(root, "near-arm")), bun)
        if index >= 3:
            recolor(head, {"#514044": "#8a8580", "#68504c": "#b8b0a1", "#655044": "#736f6b",
                           "#bd8865": "#b78060", "#dfb184": "#d8aa80", "#efc79a": "#e8bd92",
                           "#c99575": "#bd8c6d", "#d69a81": "#cd987b", "#a96b60": "#965f50"})
            # Keep pupils dark; gray only the hair silhouette and fringe.
            for path in head:
                if path.get("fill") == "#30272b" and path.get("d", "").startswith(("M21 3", "M23 9")):
                    path.set("fill", "#736f6b")
            ET.SubElement(head, f"{{{NS}}}path", {"fill": "#bd8c6d", "d": "M27 12h4v1h-4zM28 19h3v1h-3z"})
        # The head overlaps the neck, and the relaxed near arm stays in front.
        root.insert(list(root).index(group(root, "near-arm")), head)
        destination = CHARACTERS / "guests" / f"guest-{index:02}" / "idle" / f"guest-{index:02}-idle-right.svg"
        ET.indent(root, space="  ")
        destination.write_text(ET.tostring(root, encoding="unicode") + "\n")
        print(destination.relative_to(ROOT))


if __name__ == "__main__":
    main()

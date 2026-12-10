"""Build Kaboom's file-safe manifest and four-frame PNG walk sheets.

Run `python3 scripts/build_assets.py` after editing source art. The four supplied
front PNG frames stay the source; back/right sheets come from the SVG poses.
"""

from __future__ import annotations

from base64 import b64encode
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET

from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
BACKGROUNDS = ASSETS / "backgrounds"
GENERATED = ASSETS / "generated"
FURNITURE = ASSETS / "furniture"
PLAYER = ASSETS / "characters" / "player"
GUESTS = ASSETS / "characters" / "guests"
SVG_NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", SVG_NS)

BODY_SIZE = (30, 40)
CANVAS_SIZE = (30, 56)  # Transparent bottom padding keeps the old foot anchor.
FRAME_COUNT = 4
FRONT_WALK_FILES = tuple(
    PLAYER / "walk" / "front" / f"wife-walk-front-{frame:02}.png"
    for frame in range(1, FRAME_COUNT + 1)
)


def local_name(element):
    return element.tag.rsplit("}", 1)[-1]


def groups(parent):
    return [child for child in parent if local_name(child) == "g"]


def remove_id(root, group_id):
    for parent in root.iter():
        for child in list(parent):
            if child.get("id") == group_id:
                parent.remove(child)


def freeze_svg(root, frame):
    """Resolve the source SVG's four walk poses into still vector snapshots."""
    for parent in root.iter():
        for child in list(parent):
            if local_name(child) != "animateTransform":
                continue
            values = [value.strip() for value in child.get("values", "").split(";")]
            if len(values) < FRAME_COUNT:
                raise ValueError("Walking SVG has fewer than four animation poses")
            x, y = values[frame].replace(",", " ").split()
            original = parent.get("transform", "").strip()
            parent.set("transform", f"{original} translate({x},{y})".strip())
            parent.remove(child)


def body_svg(direction, motion, mask, frame):
    filename = {
        ("front", "idle"): PLAYER / "idle" / "wife-idle-front.svg",
        ("back", "idle"): PLAYER / "idle" / "wife-idle-back.svg",
        ("right", "idle"): PLAYER / "idle" / "wife-idle-right.svg",
        ("back", "walk"): PLAYER / "walk" / "wife-walk-back.svg",
        ("right", "walk"): PLAYER / "walk" / "wife-right-walk.svg",
    }[direction, motion]
    root = ET.parse(filename).getroot()

    if motion == "idle":
        if direction == "back":
            if mask & 1:
                remove_id(root, "right-arm")
            if mask & 2:
                remove_id(root, "left-arm")
        elif direction == "right":
            if mask & 1:
                remove_id(root, "near-arm")
            if mask & 2:
                remove_id(root, "far-arm")
        # The front idle SVG draws resting hands in shared paths. An SVG mask
        # clears those pixels for occupied hands before carrying arms are drawn.
    else:
        body_group = groups(root)[2]
        arm_groups = groups(body_group)
        if direction == "front":
            occupied = (arm_groups[0], arm_groups[1])
        elif direction == "back":
            occupied = (arm_groups[1], arm_groups[0])
        else:
            occupied = (arm_groups[-1], arm_groups[0])
        for slot in (0, 1):
            if mask & (1 << slot):
                body_group.remove(occupied[slot])
        freeze_svg(root, frame)
    return ET.tostring(root, encoding="unicode")


def arm_svg(direction, slot):
    filename = PLAYER / "arms" / f"carrying-{direction}.svg"
    root = ET.parse(filename).getroot()
    group_id = {
        "front": ("carry-screen-left", "carry-screen-right"),
        "back": ("carry-screen-right", "carry-screen-left"),
        "right": ("carry-near-arm", "carry-far-arm"),
    }[direction][slot]
    for child in list(root):
        if local_name(child) == "g" and child.get("id") != group_id:
            root.remove(child)
    return ET.tostring(root, encoding="unicode")


def data_uri(path, mime="image/png"):
    return f"data:{mime};base64," + b64encode(Path(path).read_bytes()).decode("ascii")


def svg_data_uri(svg_text):
    return "data:image/svg+xml;base64," + b64encode(svg_text.encode("utf-8")).decode("ascii")


def sized_svg(svg_text, width, height):
    root = ET.fromstring(svg_text)
    root.set("width", str(width))
    root.set("height", str(height))
    return ET.tostring(root, encoding="unicode")


def character_svg(svg_text, *, mirror=False, front_mask=0):
    """Keep a 48x64 SVG pose in the old 30x56 transparent foot-anchor canvas."""
    root = ET.fromstring(svg_text)
    root.set("width", str(CANVAS_SIZE[0]))
    root.set("height", str(CANVAS_SIZE[1]))
    root.set("viewBox", "0 0 48 89.6")
    art = []
    for child in list(root):
        if local_name(child) not in ("title", "defs"):
            root.remove(child)
            art.append(child)
    group = ET.SubElement(root, f"{{{SVG_NS}}}g")
    if mirror:
        group.set("transform", "translate(48 0) scale(-1 1)")
    if front_mask:
        defs = ET.SubElement(root, f"{{{SVG_NS}}}defs")
        mask = ET.SubElement(defs, f"{{{SVG_NS}}}mask", {
            "id": "occupied-hand-mask", "maskUnits": "userSpaceOnUse",
            "x": "0", "y": "0", "width": "48", "height": "64",
        })
        ET.SubElement(mask, f"{{{SVG_NS}}}rect", {
            "x": "0", "y": "0", "width": "48", "height": "64", "fill": "white",
        })
        if front_mask & 1:
            ET.SubElement(mask, f"{{{SVG_NS}}}rect", {
                "x": "0", "y": "30", "width": "18", "height": "21", "fill": "black",
            })
        if front_mask & 2:
            ET.SubElement(mask, f"{{{SVG_NS}}}rect", {
                "x": "30", "y": "30", "width": "18", "height": "21", "fill": "black",
            })
        group.set("mask", "url(#occupied-hand-mask)")
    group.extend(art)
    return ET.tostring(root, encoding="unicode")


def padded_front_walk(frame_image, *, mask=0):
    im = frame_image.resize((48, 64), Image.Resampling.NEAREST)
    if mask & 1:
        im.paste((0, 0, 0, 0), (0, 30, 18, 51))
    if mask & 2:
        im.paste((0, 0, 0, 0), (30, 30, 48, 51))
    im = im.resize(BODY_SIZE, Image.Resampling.NEAREST)
    canvas = Image.new("RGBA", CANVAS_SIZE, (0, 0, 0, 0))
    canvas.alpha_composite(im, (0, 0))
    return canvas


def zolgoh_svg(source, frame, *, elder=False):
    """Derive raised-forearm poses; younger palms support the elder from below."""
    root = ET.fromstring(source)
    if elder:
        body = next(group for group in groups(root) if group.get("id") == "body")
        arm = next(group for group in groups(root) if group.get("id") == "near-arm")
        fabric, highlight = body[1].get("fill"), body[2].get("fill")
        skin = arm[-1].get("fill")
        cuff = arm[-4].get("fill")
        remove_id(root, "far-arm")
        remove_id(root, "near-arm")
        # The editable source looks right; the guest faces the player to the left.
        profile = ET.Element(f"{{{SVG_NS}}}g", {
            "id": "zolgoh-side-profile", "transform": "translate(48 0) scale(-1 1)",
        })
        for child in list(root):
            if local_name(child) not in ("title", "defs"):
                root.remove(child)
                profile.append(child)
        root.append(profile)
    else:
        fabric, highlight, skin, cuff = "#365d59", "#52766b", "#dfb184", "#b99558"
        remove_id(root, "far-arm")
        remove_id(root, "near-arm")
    title = root.find(f"{{{SVG_NS}}}title")
    title.text = "Zolgoh — elder forearms above" if elder else "Zolgoh — younger palms supporting below"
    for far in (True, False):
        group = ET.Element(f"{{{SVG_NS}}}g", {"id": "zolgoh-far-arm" if far else "zolgoh-near-arm"})
        if elder:
            wrist_x, wrist_y = (6, 41) if frame == 0 else (2, 33) if frame == 1 else (0, 28)
            shoulder_x, elbow_x = (20, 14) if far else (24, 16)
            wrist_y -= 4 if far else 0
            hand_x = wrist_x - 1
        else:
            wrist_x, wrist_y = (40, 43) if frame == 0 else (44, 36) if frame == 1 else (46, 31)
            shoulder_x, elbow_x = (28, 35) if far else (24, 32)
            wrist_y -= 4 if far else 0
            hand_x = wrist_x - 1
        elbow_y = max(33, wrist_y + 5)
        path = f"M{shoulder_x} 29L{elbow_x} {elbow_y}L{wrist_x} {wrist_y}"
        for color, width in (("#30272b", 8), (fabric, 6), (highlight, 2)):
            ET.SubElement(group, f"{{{SVG_NS}}}path", {
                "d": path, "fill": "none", "stroke": color,
                "stroke-width": str(width), "stroke-linejoin": "round",
            })
        ET.SubElement(group, f"{{{SVG_NS}}}rect", {
            "x": str(wrist_x - 2), "y": str(wrist_y - 3),
            "width": "4", "height": "5", "fill": cuff,
        })
        ET.SubElement(group, f"{{{SVG_NS}}}path", {
            "d": f"M{hand_x} {wrist_y - 2}h5v3h-1v1h-4z",
            "fill": "#30272b",
        })
        ET.SubElement(group, f"{{{SVG_NS}}}path", {
            "d": f"M{hand_x} {wrist_y - 1}h4v2h-4z", "fill": skin,
        })
        if far:
            body_index = next(index for index, child in enumerate(root)
                              if child.get("id") == ("zolgoh-side-profile" if elder else "body"))
            root.insert(body_index, group)
        else:
            root.append(group)
    return ET.tostring(root, encoding="unicode")


def save_walk_sheet(frames, output):
    if len(frames) != FRAME_COUNT or any(frame.size != CANVAS_SIZE for frame in frames):
        raise ValueError("A walk sheet needs four 30x56 frames")
    sheet = Image.new("RGBA", (CANVAS_SIZE[0] * FRAME_COUNT, CANVAS_SIZE[1]), (0, 0, 0, 0))
    for index, frame in enumerate(frames):
        sheet.alpha_composite(frame.convert("RGBA"), (index * CANVAS_SIZE[0], 0))
    output.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(output, optimize=True)


def main():
    if GENERATED.exists():
        shutil.rmtree(GENERATED)
    GENERATED.mkdir(parents=True, exist_ok=True)
    sprite_sources = {}
    right_stills = {}
    front_frames = []
    for path in FRONT_WALK_FILES:
        with Image.open(path) as frame:
            if frame.size != (96, 128) or getattr(frame, "n_frames", 1) != 1:
                raise ValueError(f"Expected a single 96x128 PNG frame: {path}")
            front_frames.append(frame.convert("RGBA"))

    for direction in ("front", "back", "right"):
        for mask in range(4):
            name = f"body-{direction}-idle-{mask}"
            source = body_svg(direction, "idle", mask, 0)
            sprite_sources[name] = svg_data_uri(character_svg(
                source, front_mask=mask if direction == "front" else 0))
            if direction == "right":
                right_stills[name] = source
        for slot in (0, 1):
            name = f"arm-{direction}-{slot}"
            source = arm_svg(direction, slot)
            sprite_sources[name] = svg_data_uri(character_svg(source))
            if direction == "right":
                right_stills[name] = source

    for mask in range(4):
        name = f"body-front-walk-{mask}"
        output = GENERATED / "player" / f"{name}.png"
        save_walk_sheet([padded_front_walk(frame, mask=mask) for frame in front_frames], output)
        sprite_sources[name] = output

    with TemporaryDirectory(prefix="tsagaan-walk-") as directory:
        temporary = Path(directory)
        jobs = []
        walk_frames = {}
        for direction in ("back", "right"):
            for mask in range(4):
                paths = []
                for frame in range(FRAME_COUNT):
                    output = temporary / f"{direction}-{mask}-{frame}.png"
                    source = character_svg(body_svg(direction, "walk", mask, frame))
                    jobs.append({"svg": source, "output": str(output)})
                    paths.append(output)
                walk_frames[direction, mask] = paths
        try:
            subprocess.run(["node", str(ROOT / "scripts" / "render_svgs.cjs")],
                           input=json.dumps(jobs), text=True, check=True)
        except subprocess.CalledProcessError as error:
            raise SystemExit("SVG walk export needs Sharp. Run `npm install`, then rebuild assets.") from error
        for (direction, mask), paths in walk_frames.items():
            frames = [Image.open(path).convert("RGBA") for path in paths]
            name = f"body-{direction}-walk-{mask}"
            output = GENERATED / "player" / f"{name}.png"
            save_walk_sheet(frames, output)
            sprite_sources[name] = output
            if direction == "right":
                left_name = f"body-left-walk-{mask}"
                left_output = GENERATED / "player" / f"{left_name}.png"
                save_walk_sheet([ImageOps.mirror(frame) for frame in frames], left_output)
                sprite_sources[left_name] = left_output

    tired_source = (PLAYER / "player-tired.svg").read_text()
    for mask in range(4):
        sprite_sources[f"body-front-tired-{mask}"] = svg_data_uri(character_svg(
            tired_source, front_mask=mask))

    for guest in range(1, 5):
        directory = GUESTS / f"guest-{guest:02}"
        for motion in ("idle", "seated"):
            for source in sorted((directory / motion).glob("*.svg")):
                facing = source.stem.rsplit("-", 1)[1]
                name = f"guest{guest}-{motion}-{facing}"
                sprite_sources[name] = svg_data_uri(character_svg(source.read_text()))
                if motion == "idle" and facing == "right":
                    sprite_sources[f"guest{guest}-idle-left"] = svg_data_uri(character_svg(source.read_text(), mirror=True))

    greeting_directory = GENERATED / "greeting"
    greeting_directory.mkdir()
    for frame in range(3):
        sources = [(f"body-right-zolgoh-{frame}", PLAYER / "idle" / "wife-idle-right.svg", False)]
        sources.extend((f"guest{guest}-zolgoh-{frame}",
                        GUESTS / f"guest-{guest:02}" / "idle" / f"guest-{guest:02}-idle-right.svg", True)
                       for guest in range(1, 5))
        for name, source, elder in sources:
            pose = character_svg(zolgoh_svg(source.read_text(), frame, elder=elder))
            (greeting_directory / f"{name}.svg").write_text(pose)
            sprite_sources[name] = svg_data_uri(pose)

    for name, filename, width, height in (
        ("item-buuz", "buuz-plate.svg", 13, 10),
        ("item-tea", "milk-tea-bowl.svg", 10, 9),
        ("item-dish", "dirty-plates.svg", 13, 12),
    ):
        sprite_sources[name] = svg_data_uri(sized_svg(
            (ASSETS / "items" / filename).read_text(), width, height))
    for name, filename in (
        ("request-buuz", "request-buuz.svg"),
        ("request-tea", "request-milk-tea.svg"),
        ("marker-greet", "invite-guests.svg"),
        ("marker-dish", "request-dirty-dishes.svg"),
        ("marker-cloth", "request-tissue.svg"),
        ("marker-wash", "request-washing-dishes.svg"),
    ):
        sprite_sources[name] = svg_data_uri(sized_svg(
            (ASSETS / "ui" / "request-icons" / filename).read_text(), 24, 24))

    # Left-facing art mirrors the supplied right-facing poses and arm layers.
    for name, source in right_stills.items():
        left_name = name.replace("-right-", "-left-", 1)
        sprite_sources[left_name] = svg_data_uri(character_svg(source, mirror=True))

    sprite_sources["player"] = sprite_sources["body-front-idle-0"]
    sprite_sources["marker-buuz"] = sprite_sources["request-buuz"]
    sprite_sources["marker-tea"] = sprite_sources["request-tea"]

    # The supplied seated file contains right-facing art; mirror it toward the table.
    sprite_sources["husband"] = svg_data_uri(character_svg(
        (ASSETS / "characters" / "husband" / "seated" / "husband-seated-right.svg").read_text(),
        mirror=True))

    for name in ("dining-table", "chair-back", "chair-front", "chair-left", "chair-right"):
        sprite_sources[name] = FURNITURE / f"{name}.png"
    for name in ("bedroom-doorframe", "bedroom-doorframe-far", "bedroom-bed", "bedroom-wardrobe", "kitchen-counter-front"):
        sprite_sources[name] = svg_data_uri((BACKGROUNDS / f"{name}.svg").read_text())

    apartment_svg = BACKGROUNDS / "apartment.svg"
    skyline_svg = BACKGROUNDS / "skyline.svg"
    (BACKGROUNDS / "tsagaan-sar-apartment-data.js").write_text(
        "// Generated from apartment.svg and skyline.svg for direct file opening.\n"
        "window.TSAGAAN_SAR_APARTMENT_DATA_URL = "
        + json.dumps(data_uri(apartment_svg, "image/svg+xml")) + ";\n"
        + "window.TSAGAAN_SAR_SKYLINE_SVG = " + json.dumps(skyline_svg.read_text()) + ";\n"
    )

    ui_svgs = {
        "feedback-happy": data_uri(ASSETS / "ui" / "feedback-icons" / "happy.svg", "image/svg+xml"),
        "feedback-angry": data_uri(ASSETS / "ui" / "feedback-icons" / "angry.svg", "image/svg+xml"),
        "request-buuz": data_uri(ASSETS / "ui" / "request-icons" / "request-buuz.svg", "image/svg+xml"),
        "request-tea": data_uri(ASSETS / "ui" / "request-icons" / "request-milk-tea.svg", "image/svg+xml"),
        "request-greet": data_uri(ASSETS / "ui" / "request-icons" / "invite-guests.svg", "image/svg+xml"),
        "request-dish": data_uri(ASSETS / "ui" / "request-icons" / "request-dirty-dishes.svg", "image/svg+xml"),
        "request-cloth": data_uri(ASSETS / "ui" / "request-icons" / "request-tissue.svg", "image/svg+xml"),
        "request-wash": data_uri(ASSETS / "ui" / "request-icons" / "request-washing-dishes.svg", "image/svg+xml"),
        "patience": (ASSETS / "ui" / "guest-patience-timer.svg").read_text(),
        "refill-timer": (ASSETS / "ui" / "items-refill-timer.svg").read_text(),
    }
    (BACKGROUNDS / "tsagaan-sar-sprites-data.js").write_text(
        "// Generated from source SVGs and PNGs by scripts/build_assets.py.\n"
        "window.TSAGAAN_SAR_SPRITES = "
        + json.dumps({name: source if isinstance(source, str) else data_uri(source)
                      for name, source in sorted(sprite_sources.items())}) + ";\n"
        "window.TSAGAAN_SAR_UI_SVGS = " + json.dumps(ui_svgs) + ";\n"
    )
    print(f"Exported {len(sprite_sources)} named textures and four-frame walking cycles.")


if __name__ == "__main__":
    main()

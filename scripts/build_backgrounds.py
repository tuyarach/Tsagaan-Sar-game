"""Trace the original apartment pixels into SVG paths and separate its window glass.

Run this explicitly to regenerate apartment.svg and skyline.svg from apartment.png.
Normal asset builds read the SVGs directly, preserving subsequent vector edits.
"""

from collections import defaultdict
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
BACKGROUNDS = ROOT / "assets" / "backgrounds"
SIZE = (688, 384)
# Glass only: frames, curtains, mullions, and the wardrobe stay in the apartment.
WINDOW_PANES = [
    (362, 41, 105, 51),
    (180, 42, 17, 12), (203, 42, 18, 12),
    (180, 59, 17, 31), (203, 59, 9, 30),
    (515, 41, 19, 51), (541, 41, 14, 51),
]
WINDOW_EDGE_BOUNDS = [
    (360, 39, 110, 55),
    (176, 40, 23, 15), (201, 40, 22, 15),
    (176, 58, 23, 34), (201, 58, 23, 34),
    (513, 40, 24, 54), (538, 40, 20, 54),
]
SKYLINE_OVERLAP = 3


def trace_rectangles(image, mask, *, glass):
    """Merge equal-color horizontal pixel runs vertically into vector rectangles."""
    pixels, selected = image.load(), mask.load()
    rectangles = []
    previous = {}
    for y in range(image.height):
        current = {}
        x = 0
        while x < image.width:
            if bool(selected[x, y]) != glass:
                x += 1
                continue
            color, start = pixels[x, y], x
            x += 1
            while x < image.width and bool(selected[x, y]) == glass and pixels[x, y] == color:
                x += 1
            key = color, start, x - start
            if key in previous:
                index = previous[key]
                rectangles[index][4] += 1
            else:
                index = len(rectangles)
                rectangles.append([color, start, y, x - start, 1])
            current[key] = index
        previous = current
    paths = defaultdict(list)
    for color, x, y, width, height in rectangles:
        paths[color].append(f"M{x} {y}h{width}v{height}h-{width}z")
    return {color: "".join(commands) for color, commands in paths.items()}


def color_hex(rgb):
    return "#" + "".join(f"{max(0, min(255, round(channel))):02x}" for channel in rgb)


def color_paths(paths, palette, transform=lambda rgb: rgb):
    return "\n".join(
        f'<path fill="{color_hex(transform(palette[color]))}" d="{path}"/>'
        for color, path in sorted(paths.items())
    )


def window_glass_mask(original):
    mask = Image.new("L", SIZE, 0)
    draw = ImageDraw.Draw(mask)
    for x, y, width, height in WINDOW_PANES:
        draw.rectangle((x, y, x + width - 1, y + height - 1), fill=255)
    # Include the cool-colored glass along the painted, irregular pane edges.
    # Warm curtains, wooden frames, and the wardrobe remain in the interior.
    for left, top, width, height in WINDOW_EDGE_BOUNDS:
        for y in range(top, top + height):
            edge_pixels = []
            for x in range(left, left + width):
                r, g, b = original.getpixel((x, y))
                if b >= r and (r + g + b) / 3 > 70:
                    edge_pixels.append(x)
            if edge_pixels:
                draw.line((min(edge_pixels), y, max(edge_pixels), y), fill=255)
    return mask


def extend_skyline(indexed, glass):
    coverage = glass.filter(ImageFilter.MaxFilter(SKYLINE_OVERLAP * 2 + 1))
    sky = indexed.copy()
    source, output = indexed.load(), sky.load()
    selected, expanded = glass.load(), coverage.load()
    for y in range(indexed.height):
        for x in range(indexed.width):
            if not expanded[x, y] or selected[x, y]:
                continue
            nearest = min(
                ((dx, dy) for dy in range(-SKYLINE_OVERLAP, SKYLINE_OVERLAP + 1)
                 for dx in range(-SKYLINE_OVERLAP, SKYLINE_OVERLAP + 1)
                 if 0 <= x + dx < indexed.width and 0 <= y + dy < indexed.height and selected[x + dx, y + dy]),
                key=lambda point: point[0] ** 2 + point[1] ** 2,
            )
            output[x, y] = source[x + nearest[0], y + nearest[1]]
    return sky, coverage


def main():
    original = Image.open(BACKGROUNDS / "apartment.png").convert("RGB").resize(SIZE, Image.Resampling.NEAREST)
    indexed = original.quantize(colors=256, dither=Image.Dither.NONE)
    values = indexed.getpalette()
    palette = [tuple(values[index:index + 3]) for index in range(0, len(values), 3)]
    mask = window_glass_mask(original)
    sky_pixels, coverage = extend_skyline(indexed, mask)
    interior_paths = trace_rectangles(indexed, mask, glass=False)
    glass_paths = trace_rectangles(sky_pixels, coverage, glass=True)
    header = '<svg xmlns="http://www.w3.org/2000/svg" width="688" height="384" viewBox="0 0 688 384" shape-rendering="crispEdges">'
    apartment = (
        header + '\n<title>Tsagaan Sar apartment — vector-traced interior with transparent window glass</title>\n'
        '<desc>Original pixel artwork traced to a 256-color set of SVG paths. No embedded raster image. '
        'Place skyline.svg behind the window cutouts.</desc>\n'
        '<g id="apartment-interior">\n' + color_paths(interior_paths, palette) + '\n</g>\n</svg>\n'
    )
    (BACKGROUNDS / "apartment.svg").write_text(apartment)

    lights = []
    building_areas = [(365, 75, 28, 16), (399, 67, 12, 23), (418, 78, 14, 12),
                      (439, 52, 14, 38), (455, 80, 12, 10), (181, 68, 15, 20),
                      (204, 68, 8, 20), (517, 68, 16, 22), (542, 70, 12, 20)]
    for left, top, width, height in building_areas:
        for y in range(top, top + height, 4):
            for x in range(left, left + width, 3):
                if (x * 13 + y * 7) % 3 == 0 or sum(original.getpixel((x, y))) / 3 > 165:
                    continue
                color = "#efcb8a" if (x + y) % 2 else "#e6ae73"
                lights.append(f'<rect x="{x}" y="{y}" width="1" height="1.5" fill="{color}"/>')
    stars = "".join(f'<rect x="{x}" y="{y}" width="1" height="1" fill="#d7dfea"/>'
                    for x, y in [(373, 46), (388, 50), (414, 44), (431, 48), (461, 43),
                                 (520, 45), (549, 47), (185, 46), (210, 48)])
    skyline = (
        header + '\n<title>Tsagaan Sar skyline — daytime, dusk, and nighttime</title>\n'
        '<desc>Independent vector skyline, aligned to the apartment glass. Animate the opacity of '
        'sky-day, sky-dusk, and sky-night. Frames and curtains belong to apartment.svg.</desc>\n'
        # Each traced path already stops at the padded glass boundary. Avoid a
        # second clip operation that can round the same edge differently at scale.
        '<g id="skyline-covered-panes">\n'
        '<g id="sky-day" opacity="1">\n' + color_paths(glass_paths, palette) + '\n</g>\n'
        '<g id="sky-dusk" opacity="0">\n' + color_paths(
            glass_paths, palette, lambda rgb: (rgb[0] * .58 + 54, rgb[1] * .50 + 30, rgb[2] * .50 + 40)
        ) + '\n</g>\n'
        '<g id="sky-night" opacity="0">\n' + color_paths(
            glass_paths, palette, lambda rgb: (rgb[0] * .10 + 5, rgb[1] * .13 + 8, rgb[2] * .20 + 12)
        ) + '\n<g id="stars">' + stars + '</g>\n'
        '<circle id="moon" cx="421" cy="48" r="3" fill="#e4e9e6"/>\n'
        '<g id="building-lights">' + "".join(lights) + '</g>\n</g>\n</g>\n</svg>\n'
    )
    (BACKGROUNDS / "skyline.svg").write_text(skyline)
    try:
        from .build_bedroom import main as build_bedroom
    except ImportError:
        from build_bedroom import main as build_bedroom
    build_bedroom()
    print("Created apartment.svg with transparent glass and skyline.svg with day/dusk/night layers.")


if __name__ == "__main__":
    main()

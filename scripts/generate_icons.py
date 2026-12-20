#!/usr/bin/env python3
"""Render Hush app icons as PNGs for iOS home screen and the PWA manifest."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ICONS = ROOT / "icons"


def lerp(a, b, t):
    return int(a + (b - a) * t)


def mix(c1, c2, t):
    return tuple(lerp(a, b, t) for a, b in zip(c1, c2))


def draw_icon(size: int, rounded: bool = True) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = img.load()
    c0 = (20, 28, 40)
    c1 = (7, 9, 13)
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = (*mix(c0, c1, t), 255)

    if rounded:
        mask = Image.new("L", (size, size), 0)
        md = ImageDraw.Draw(mask)
        radius = int(size * 0.22)
        md.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
        img.putalpha(mask)

    draw = ImageDraw.Draw(img)
    cx, cy = size * 0.5, size * 0.523
    r = size * 0.289
    width = max(6, int(size * 0.055))
    bbox = [cx - r, cy - r, cx + r, cy + r]

    draw.arc(bbox, start=140, end=400, fill=(36, 48, 65, 255), width=width)
    # Approximate the green-amber-red sweep with three arc segments.
    draw.arc(bbox, start=140, end=230, fill=(52, 211, 153, 255), width=width)
    draw.arc(bbox, start=220, end=320, fill=(240, 180, 41, 255), width=width)
    draw.arc(bbox, start=310, end=400, fill=(255, 90, 77, 255), width=width)

    # Needle
    import math

    angle = math.radians(-38)
    nx = cx + math.cos(angle) * r * 0.72
    ny = cy + math.sin(angle) * r * 0.72
    draw.line((cx, cy, nx, ny), fill=(244, 241, 234, 255), width=max(4, int(size * 0.027)))
    hub = size * 0.031
    draw.ellipse((cx - hub, cy - hub, cx + hub, cy + hub), fill=(244, 241, 234, 255))

    bar_w, bar_h = size * 0.164, size * 0.035
    bar_y = size * 0.766
    draw.rounded_rectangle(
        (cx - bar_w / 2, bar_y, cx + bar_w / 2, bar_y + bar_h),
        radius=bar_h / 2,
        fill=(240, 180, 41, 255),
    )
    return img


def main():
    ICONS.mkdir(exist_ok=True)
    specs = {
        "apple-touch-icon.png": 180,
        "icon-192.png": 192,
        "icon-512.png": 512,
        "icon-512-maskable.png": 512,
    }
    for name, size in specs.items():
        rounded = "maskable" not in name
        icon = draw_icon(size, rounded=rounded)
        if "maskable" in name:
            # Maskable icons need extra padding so the meter stays in the safe zone.
            canvas = Image.new("RGBA", (size, size), (7, 9, 13, 255))
            inner = draw_icon(int(size * 0.72), rounded=False)
            offset = (size - inner.size[0]) // 2
            canvas.paste(inner, (offset, offset), inner)
            icon = canvas
        icon.save(ICONS / name, "PNG")
        print(f"wrote {name}")

    favicon = draw_icon(32, rounded=True)
    favicon.save(ICONS / "favicon-32.png", "PNG")
    print("wrote favicon-32.png")


if __name__ == "__main__":
    main()

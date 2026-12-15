#!/usr/bin/env python3
"""Renders assets/terminal.gif — a looping fake-terminal intro.
Edit SCRIPT below, then:  pip install pillow && python scripts/extras/terminal_gif.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

W, H, PAD, LH = 760, 380, 28, 26
BG, BAR, FG, DIM = "#0d1117", "#161b22", "#c9d1d9", "#8b949e"
GREEN, BLUE, PURPLE, YELLOW = "#7ee787", "#79c0ff", "#d2a8ff", "#e3b341"
PROMPT = "tom@dev:~$ "

# ("cmd", text)  -> typed character by character
# ("out", text, color) -> appears instantly
SCRIPT = [
    ("cmd", "whoami"),
    ("out", "tom — backend & AI engineer", FG),
    ("cmd", "cat stack.txt"),
    ("out", "Java · Python · Spring Boot · FastAPI", BLUE),
    ("out", "PostgreSQL · pgvector · Docker · Nginx", BLUE),
    ("cmd", "./rag --hybrid --query 'tuition deadline'"),
    ("out", "[ingest] parsing documents ........ ok", DIM),
    ("out", "[index ] embeddings -> pgvector ... ok", DIM),
    ("out", "[search] BM25 + vector rerank ..... ok", DIM),
    ("out", "✓ answer ready in 0.8s", GREEN),
]

font_path = next(p for p in [
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    "/System/Library/Fonts/Menlo.ttc",
    "C:/Windows/Fonts/consola.ttf",
] if Path(p).exists())
font = ImageFont.truetype(font_path, 16)


def frame(lines, cursor_on):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, W - 1, H - 1), 14, outline="#30363d", fill=BG)
    d.rounded_rectangle((1, 1, W - 2, 38), 14, fill=BAR)
    d.rectangle((1, 26, W - 2, 38), fill=BAR)
    for i, c in enumerate(["#ff5f56", "#ffbd2e", "#27c93f"]):
        d.ellipse((18 + i * 22, 13, 30 + i * 22, 25), fill=c)
    d.text((W // 2, 20), "tom — zsh", font=font, fill=DIM, anchor="mm")
    y = 56
    last_x = PAD
    for kind, text, color in lines:
        if kind == "cmd":
            d.text((PAD, y), PROMPT, font=font, fill=GREEN)
            px = PAD + d.textlength(PROMPT, font=font)
            d.text((px, y), text, font=font, fill=PURPLE)
            last_x = px + d.textlength(text, font=font)
        else:
            d.text((PAD, y), text, font=font, fill=color)
            last_x = PAD
        y += LH
    if cursor_on:
        d.rectangle((last_x + 2, y - LH + 2, last_x + 11, y - LH + 20), fill=FG)
    return img


frames, durations, shown = [], [], []
for step in SCRIPT:
    if step[0] == "cmd":
        text = step[1]
        for i in range(0, len(text) + 1, 2):
            frames.append(frame(shown + [("cmd", text[:i], FG)], True)); durations.append(55)
        shown.append(("cmd", text, FG))
        frames.append(frame(shown, True)); durations.append(350)
    else:
        shown.append(("out", step[1], step[2]))
        frames.append(frame(shown, True)); durations.append(280)

for i in range(6):  # idle blinking prompt at the end
    prompt_line = shown + [("cmd", "", FG)]
    frames.append(frame(prompt_line, i % 2 == 0)); durations.append(450)

out = Path(__file__).resolve().parents[2] / "assets" / "terminal.gif"
out.parent.mkdir(exist_ok=True)
pal = [f.quantize(colors=32, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE) for f in frames]
pal[0].save(out, save_all=True, append_images=pal[1:], duration=durations, loop=0, optimize=True, disposal=1)
print(f"wrote {out} ({out.stat().st_size // 1024} KB, {len(frames)} frames)")

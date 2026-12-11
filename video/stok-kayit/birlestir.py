#!/usr/bin/env python3
"""
kaydet-native.cjs çıktısını 1206×2622 (iPhone 16 Pro) videoya çevirir.
Her karenin üstüne 59 pt durum çubuğu (9:41, sinyal, Wi-Fi, pil), altına 34 pt ev çizgisi payı eklenir;
pay renkleri karenin üst/alt satırından alınır (ekran hangi renkteyse o renk). Çıktı: 30 fps H.264 (kaynak ~12 kare/sn yakalama, animasyonlar yarı hızda), kalite kaybı çok düşük (CRF 12).
Kullanım: python3 video/stok-kayit/birlestir.py
"""
import json, os, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out", "native")
SW, SH, TOP, BOT = 1206, 2622, 177, 102
FPS = 30
F = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"
font = ImageFont.truetype(F, 51)

def status(img, top_color, bot_color):
    d = ImageDraw.Draw(img)
    lum = sum(top_color) / 3
    ink = (255, 255, 255) if lum < 150 else (0, 0, 0)
    cy = 33 + 55
    d.text((178, cy), "9:41", font=font, fill=ink, anchor="mm")
    x0 = SW - 312
    for i, h in enumerate([12, 18, 24, 31]):
        d.rounded_rectangle([x0 + i * 16, cy + 15 - h, x0 + i * 16 + 10, cy + 15], radius=3, fill=ink)
    wx, wy = SW - 214, cy + 14
    for r in (34, 22):
        d.arc([wx - r, wy - r, wx + r, wy + r], start=225, end=315, fill=ink, width=7)
    d.pieslice([wx - 10, wy - 10, wx + 10, wy + 10], start=225, end=315, fill=ink)
    bx = SW - 158
    d.rounded_rectangle([bx, cy - 17, bx + 78, cy + 17], radius=9, outline=ink, width=3)
    d.rounded_rectangle([bx + 6, cy - 11, bx + 72, cy + 11], radius=5, fill=ink)
    d.rounded_rectangle([bx + 82, cy - 6, bx + 87, cy + 6], radius=2, fill=ink)
    blum = sum(bot_color) / 3
    d.rounded_rectangle([SW / 2 - 201, SH - 24 - 15, SW / 2 + 201, SH - 24], radius=8, fill=(255, 255, 255) if blum < 150 else (0, 0, 0))

def main():
    meta = json.load(open(os.path.join(D, "frames.json")))
    frames = meta["frames"]
    end = max(meta["end"], frames[-1]["t"] + 0.5)
    tmp = tempfile.mkdtemp(dir=D)
    cache = {}
    n_out = int(end * FPS) + 1
    j = 0
    for k in range(n_out):
        t = k / FPS
        while j + 1 < len(frames) and frames[j + 1]["t"] <= t:
            j += 1
        i = frames[j]["i"]
        if i not in cache:
            src = Image.open(os.path.join(D, "frames", f"f{i:05d}.jpg")).convert("RGB")
            if src.size != (SW, SH - TOP - BOT):
                src = src.resize((SW, SH - TOP - BOT), Image.LANCZOS)
            top_c = src.getpixel((SW // 2, 2))
            bot_c = src.getpixel((3, src.height - 3))  # kenardaki zemin rengi (panelin renkli çerçevesi değil)
            img = Image.new("RGB", (SW, SH), top_c)
            ImageDraw.Draw(img).rectangle([0, SH - BOT, SW, SH], fill=bot_c)
            img.paste(src, (0, TOP))
            status(img, top_c, bot_c)
            path = os.path.join(tmp, f"u{i:05d}.png")
            img.save(path, compress_level=1)
            cache = {i: path}
        os.link(cache[i], os.path.join(tmp, f"o{k:06d}.png")) if not os.path.exists(os.path.join(tmp, f"o{k:06d}.png")) else None
    out = os.path.join(D, "stok_kayit_1206x2622.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", os.path.join(tmp, "o%06d.png"),
                    "-c:v", "libx264", "-preset", "slow", "-crf", "12", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], check=True)
    subprocess.run(["rm", "-rf", tmp])
    print(out, f"{end:.1f} sn", n_out, "kare")

if __name__ == "__main__":
    main()

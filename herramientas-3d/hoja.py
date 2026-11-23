"""Hoja de contactos de una carpeta de PNG/JPG sobre fondo de color, para revisar a ojo.
Uso: python hoja.py <carpeta> <salida.jpg> [columnas] [celda]"""
import sys, pathlib
from PIL import Image, ImageDraw
src, out = pathlib.Path(sys.argv[1]), sys.argv[2]
cols = int(sys.argv[3]) if len(sys.argv) > 3 else 5
cell = int(sys.argv[4]) if len(sys.argv) > 4 else 360
fs = sorted([p for p in src.iterdir() if p.suffix.lower() in (".png", ".jpg", ".webp")])
rows = -(-len(fs) // cols)
sheet = Image.new("RGB", (cols * cell, rows * (cell + 22)), (70, 110, 200))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(fs):
    im = Image.open(f).convert("RGBA"); im.thumbnail((cell - 8, cell - 8))
    x = (i % cols) * cell + (cell - im.width) // 2; y = (i // cols) * (cell + 22) + (cell - im.height) // 2
    sheet.paste(im, (x, y), im)
    d.text(((i % cols) * cell + 6, (i // cols) * (cell + 22) + cell + 4), f.stem, fill=(255, 255, 255))
sheet.save(out, quality=88)
print(out, sheet.size)

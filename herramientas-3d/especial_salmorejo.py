"""El cuenco del salmorejo no cabe entero en la foto: se recorta la crema en óvalo y se le añade
un borde hecho con la textura del propio cuenco. Escribe trabajo/especiales/salmorejo.png"""
import pathlib
import numpy as np
from PIL import Image, ImageFilter
T = pathlib.Path(__file__).resolve().parent / "trabajo"
im = Image.open(T / "medias" / "salmorejo.jpg").convert("RGB")
cx, cy, rx, ry = 650, 1215, 540, 340          # óvalo de crema dentro de la foto
B = 1.17                                       # el cuenco es un 17 % más ancho que la crema
W, H = round(2 * rx * B), round(2 * ry * B)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
r = np.hypot((xx - W / 2) / rx, (yy - H / 2) / ry)   # 1 = filo de la crema, B = filo del cuenco
# borde: textura moteada del cuenco, oscurecida hacia dentro
borde = np.asarray(im.crop((250, 430, 1150, 760)).resize((W, H), Image.LANCZOS), np.float32)
sombra = np.clip((r - 1) / (B - 1), 0, 1)[..., None]
borde = borde * (.55 + .75 * sombra) + 18 * sombra
crema = np.zeros((H, W, 3), np.float32)
x0, y0 = round(cx - W / 2), round(cy - H / 2)
src = np.asarray(im, np.float32)
ys = np.clip(np.arange(H) + y0, 0, im.height - 1); xs = np.clip(np.arange(W) + x0, 0, im.width - 1)
crema = src[ys][:, xs]
m = np.clip((1 - r) / .02, 0, 1)[..., None]           # mezcla suave en el filo de la crema
rgb = crema * m + borde * (1 - m)
rgb *= (1 - .35 * np.clip(1 - np.abs(r - 1) / .05, 0, 1) * (r < 1))[..., None]  # sombra del borde sobre la crema
a = np.clip((B - r) / .012, 0, 1)
out = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8), "RGBA")
out.save(T / "especiales" / "salmorejo.png"); print(out.size)

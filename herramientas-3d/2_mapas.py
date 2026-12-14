"""Paso 2: de cada recorte saca la textura limpia y el mapa de relieve (con Depth Anything V2, gratuito).
Uso: python 2_mapas.py [slug ...]
Escribe trabajo/mapas/<slug>.png (textura con transparencia), <slug>.npz (relieve) y <slug>_prof.png (para revisar)
"""
import sys, pathlib
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi
import onnxruntime as ort
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from miniplatos import MINIPLATOS, CARPETA_RECORTE

T = pathlib.Path(__file__).resolve().parent / "trabajo"
TEX = 1024      # lado largo de la textura
MALLA = 256     # puntos de la malla en el lado largo
MEAN = np.array([.485, .456, .406], np.float32); STD = np.array([.229, .224, .225], np.float32)

def profundidad(ses, im):
    """Devuelve la cercanía (más alto = más cerca) al tamaño de la imagen."""
    w, h = im.size; s = 1022 / max(w, h)
    W, H = max(14, round(w * s / 14) * 14), max(14, round(h * s / 14) * 14)
    x = (np.asarray(im.resize((W, H), Image.BICUBIC), np.float32) / 255 - MEAN) / STD
    d = ses.run(None, {ses.get_inputs()[0].name: x.transpose(2, 0, 1)[None]})[0].squeeze()
    return np.asarray(Image.fromarray(d.astype(np.float32)).resize((w, h), Image.BICUBIC))

def main():
    (T / "mapas").mkdir(exist_ok=True)
    ses = ort.InferenceSession(str(T / "depth_small.onnx"), providers=["CPUExecutionProvider"])
    for slug in (sys.argv[1:] or MINIPLATOS):
        c = MINIPLATOS[slug]
        media = Image.open(T / "medias" / f"{slug}.jpg").convert("RGB")
        especial = T / "especiales" / f"{slug}.png"          # recorte hecho a mano, si existe
        rec = Image.open(especial if especial.exists() else T / CARPETA_RECORTE[c["recorte"]] / f"{slug}.png").convert("RGBA")
        if rec.size != media.size: media = rec.convert("RGB")
        a = np.asarray(rec.getchannel("A"), np.float32) / 255

        # Quedarse con las piezas grandes y quitar el filo del fondo
        lab, n = ndi.label(a > .5)
        if n > 1:
            area = ndi.sum(a > .5, lab, range(1, n + 1))
            a = a * np.isin(lab, 1 + np.flatnonzero(area > .02 * area.max()))
        a = ndi.minimum_filter(a, 3)
        ys, xs = np.nonzero(a > .05)
        m = round(.03 * max(xs.max() - xs.min(), ys.max() - ys.min()))
        x0, x1 = max(xs.min() - m, 0), min(xs.max() + m + 1, a.shape[1])
        y0, y1 = max(ys.min() - m, 0), min(ys.max() + m + 1, a.shape[0])

        d = profundidad(ses, media)[y0:y1, x0:x1]
        a = a[y0:y1, x0:x1]
        rgb = np.asarray(media, np.uint8)[y0:y1, x0:x1]

        # Textura: extender el color hacia fuera para que el borde no arrastre el fondo
        dentro = a > .9
        idx = ndi.distance_transform_edt(~dentro, return_distances=False, return_indices=True)
        rgb = rgb[idx[0], idx[1]]
        tex = Image.fromarray(np.dstack([rgb, (a * 255).astype(np.uint8)]), "RGBA")
        s = TEX / max(tex.size)
        tex = tex.resize((round(tex.width * s), round(tex.height * s)), Image.LANCZOS)
        tex.save(T / "mapas" / f"{slug}.png")

        # Relieve a la resolución de la malla
        s = MALLA / max(a.shape)
        gw, gh = max(2, round(a.shape[1] * s)), max(2, round(a.shape[0] * s))
        ga = np.asarray(Image.fromarray(a).resize((gw, gh), Image.BILINEAR))
        gd = np.asarray(Image.fromarray(d).resize((gw, gh), Image.BILINEAR))
        cuerpo = ga > .5
        lo, hi = np.percentile(gd[cuerpo], [1, 99])
        h = np.clip((gd - lo) / max(hi - lo, 1e-6), 0, 1)
        # rellenar fuera con el vecino más cercano y suavizar
        idx = ndi.distance_transform_edt(~cuerpo, return_distances=False, return_indices=True)
        h = ndi.gaussian_filter(h[idx[0], idx[1]], 1.6)
        # contorno redondeado hacia atrás
        dist = ndi.distance_transform_edt(cuerpo) / MALLA
        t = np.clip(dist / .10, 0, 1)
        perfil = np.sqrt(1 - (1 - t) ** 2)
        z = c["relieve"] * h + c["borde"] * perfil
        z = z[idx[0], idx[1]] * 0 + np.where(cuerpo, z, (c["relieve"] * h))  # fuera del cuerpo: sin redondeo extra
        malla = ndi.binary_dilation(ga > .02, iterations=2)
        np.savez(T / "mapas" / f"{slug}.npz", z=z.astype(np.float32), malla=malla)
        Image.fromarray((np.clip(z / max(z.max(), 1e-6), 0, 1) * 255 * malla).astype(np.uint8)).save(T / "mapas" / f"{slug}_prof.png")
        print(slug, "textura", tex.size, "malla", (gw, gh), "puntos", int(malla.sum()), flush=True)

if __name__ == "__main__":
    main()

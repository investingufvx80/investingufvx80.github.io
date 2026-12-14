"""Paso 1: reduce cada foto y le quita el fondo.
Uso:  python 1_recortar.py [slug ...]
Lee trabajo/fotos/<foto>.jpg  ->  escribe trabajo/medias/<slug>.jpg y el recorte en trabajo/recortes*/<slug>.png
Los miniplatos y sus ajustes estan en miniplatos.py
"""
import sys, pathlib
from PIL import Image, ImageOps
from rembg import new_session, remove
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from miniplatos import MINIPLATOS, CARPETA_RECORTE

T = pathlib.Path(__file__).resolve().parent / "trabajo"
MODELO = {"plato": "isnet-general-use", "comida": "birefnet-general-lite"}
Image.MAX_IMAGE_PIXELS = None

def main():
    sesiones = {}
    (T / "medias").mkdir(exist_ok=True)
    for slug in (sys.argv[1:] or MINIPLATOS):
        c = MINIPLATOS[slug]
        foto = T / "fotos" / (c["foto"] + ".jpg")
        if not foto.exists():
            print("FALTA la foto", foto.name); continue
        media = T / "medias" / f"{slug}.jpg"
        if not media.exists():
            im = ImageOps.exif_transpose(Image.open(foto)).convert("RGB")
            im.thumbnail((1800, 1800), Image.LANCZOS)
            im.save(media, quality=92)
        tipo = c["recorte"]
        if tipo not in sesiones: sesiones[tipo] = new_session(MODELO[tipo])
        sal = T / CARPETA_RECORTE[tipo]; sal.mkdir(exist_ok=True)
        remove(Image.open(media), session=sesiones[tipo], post_process_mask=True).save(sal / f"{slug}.png")
        print("recortada", slug, flush=True)

if __name__ == "__main__":
    main()

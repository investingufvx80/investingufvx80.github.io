"""Paso 4: comprime cada modelo y crea su imagen alternativa.
Uso:  python 4_comprimir.py [slug ...]
Lee trabajo/glb/<slug>.glb y trabajo/mapas/<slug>.png  ->  escribe ../modelos-miniplatos/<slug>.glb y <slug>.webp
"""
import sys, pathlib, subprocess
from PIL import Image
AQUI = pathlib.Path(__file__).resolve().parent
T = AQUI / "trabajo"; SAL = AQUI.parent / "modelos-miniplatos"
SAL.mkdir(exist_ok=True)
slugs = sys.argv[1:] or sorted(p.stem for p in (T / "glb").glob("*.glb"))
for slug in slugs:
    subprocess.run(["npx", "gltf-transform", "optimize", str(T / "glb" / f"{slug}.glb"), str(SAL / f"{slug}.glb"),
                    "--compress", "meshopt", "--texture-compress", "webp", "--texture-size", "1024", "--simplify", "false"],
                   cwd=T / "node", check=True, shell=True, stdout=subprocess.DEVNULL)
    im = Image.open(T / "mapas" / f"{slug}.png"); im.thumbnail((640, 640), Image.LANCZOS)
    im.save(SAL / f"{slug}.webp", quality=82, method=6)
    print(f"{slug}: {(SAL / (slug + '.glb')).stat().st_size // 1024} KB, proporcion a = {im.width / im.height:.3f}", flush=True)

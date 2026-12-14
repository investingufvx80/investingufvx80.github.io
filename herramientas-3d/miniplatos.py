"""Lista de miniplatos y ajustes de cada uno. Es lo único que hay que tocar para añadir un miniplato nuevo.

  foto     nombre del archivo en trabajo/fotos (sin .jpg)
  recorte  "plato"  = recorte que conserva el plato   (modelo isnet-general-use)
           "comida" = recorte que deja solo la comida (modelo birefnet-general-lite)
  relieve  cuánto sobresale la comida, en proporción al tamaño del miniplato (0.1 plano · 0.45 muy abultado)
  borde    cuánto se redondea el contorno hacia atrás
"""
MINIPLATOS = {
    "steak-tartar":    dict(foto="Steak Tartar con Gofre de Yuca",   recorte="plato",  relieve=.20, borde=.05),
    "distinto-verano": dict(foto="Distinto de verano",               recorte="plato",  relieve=.42, borde=.10),
    "huevo-trufado":   dict(foto="Huevo Trufado",                    recorte="comida", relieve=.42, borde=.12),
    "croquetas":       dict(foto="Croquetas de Carrillera",          recorte="plato",  relieve=.22, borde=.04),
    "carpaccio":       dict(foto="Carpaccio de ternera caprese",     recorte="plato",  relieve=.07, borde=.05),
    "falafel":         dict(foto="Ensalada de falafel",              recorte="comida", relieve=.32, borde=.08),
    "leche-galletas":  dict(foto="Leche con Galletas",               recorte="plato",  relieve=.40, borde=.10),
    "puerros":         dict(foto="Puerros a la brasa",               recorte="plato",  relieve=.28, borde=.05),
    "cordero":         dict(foto="Cordero asado a baja temperatura", recorte="plato",  relieve=.10, borde=.05),
    "albondigas-mole": dict(foto="Albóndigas con mole",              recorte="plato",  relieve=.20, borde=.06),
    "ensaladilla":     dict(foto="Ensaladilla Rusa",                 recorte="plato",  relieve=.32, borde=.05),
    "raviolis":        dict(foto="Raviolis Chilli Crab",             recorte="plato",  relieve=.09, borde=.05),
    "salmorejo":       dict(foto="Salmorejo",                        recorte="plato",  relieve=.14, borde=.05),
    "blanco-limon":    dict(foto="Blanco Limón",                     recorte="plato",  relieve=.35, borde=.06),
}
CARPETA_RECORTE = {"plato": "recortes", "comida": "recortes-birefnet-general-lite"}

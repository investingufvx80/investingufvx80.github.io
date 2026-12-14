#!/usr/bin/env bash
# Crea los modelos 3D de los miniplatos a partir de sus fotos. Sin argumentos, todos; o solo los que se indiquen:
#   bash herramientas-3d/crear.sh huevo-trufado croquetas
set -e
cd "$(dirname "$0")"
PY=trabajo/venv/Scripts/python.exe
BLENDER="${BLENDER:-$HOME/Blender/blender-4.5.16-windows-x64/blender.exe}"
$PY -I 1_recortar.py "$@"
[ -f especial_salmorejo.py ] && { [ $# -eq 0 ] || [[ " $* " == *" salmorejo "* ]]; } && $PY -I especial_salmorejo.py
$PY -I 2_mapas.py "$@"
"$BLENDER" -b --python 3_modelar.py -- "$@" | grep MODELO
$PY -I 4_comprimir.py "$@"

#!/usr/bin/env python3
"""
PokéVault — comprobador del catálogo de mercado.

  python3 comprobar_catalogo.py             # revisa títulos, precios y fotos
  python3 comprobar_catalogo.py --aplicar   # engancha las fotos que hayas añadido
  python3 comprobar_catalogo.py --lista     # escribe FOTOS_PENDIENTES.md

Fotos de sellado: guarda la foto como img/sealed/<id>.jpg (o .png/.webp), donde <id> es
el id del producto en js/data-market.js, y ejecuta con --aplicar.
Los precios del sellado se editan a mano (campo price); los de cartas sueltas y graduadas
los actualiza actualizar_precios.py.
"""
import re, os, sys
SRC = "js/data-market.js"
src = open(SRC, encoding="utf-8").read()
EXT = ("jpg", "jpeg", "png", "webp")

def productos():
    for b in re.split(r"(\n\s*\{\s*\n\s*id:)", src)[2::2]:
        m = re.match(r"\s*'([^']+)'", b)
        if m: yield m.group(1), b

def foto_local(ident):
    for e in EXT:
        r = f"img/sealed/{ident}.{e}"
        if os.path.exists(r): return r
    return None

problemas, pendientes = 0, []
for ident, b in productos():
    if not re.search(r"title:\s*'", b): print(f"✗ {ident}: sin title"); problemas += 1
    if not re.search(r"\bprice:\s*[\d.]+", b): print(f"✗ {ident}: sin price"); problemas += 1
    for ruta in re.findall(r"(?:image|sealedPhoto):\s*'(img/[^']+)'", b):
        if not os.path.exists(ruta): print(f"✗ {ident}: falta {ruta}"); problemas += 1
    if re.search(r"type:\s*'sealed'", b):
        ph = re.search(r"sealedPhoto:\s*'([^']*)'", b)
        if not (ph and ph.group(1)):
            t = re.search(r"title:\s*'([^']*)'", b)
            pendientes.append((ident, t.group(1) if t else ident))

if "--aplicar" in sys.argv:
    cambios = 0
    out = src
    for ident, _ in list(pendientes):
        f = foto_local(ident)
        if not f: continue
        patron = re.compile(r"(id:\s*'" + re.escape(ident) + r"'.*?)sealedPhoto:\s*'[^']*'(.*?)\n(\s*)image:\s*'[^']*'", re.S)
        nuevo, n = patron.subn(lambda m: f"{m.group(1)}sealedPhoto: '{f}'{m.group(2)}\n{m.group(3)}image: '{f}'", out, count=1)
        if n: out = nuevo; cambios += 1; print(f"✓ {ident}: {f}")
    if cambios: open(SRC, "w", encoding="utf-8").write(out)
    print(f"{cambios} foto(s) enganchada(s)")
    sys.exit(0)

if "--lista" in sys.argv or pendientes:
    with open("FOTOS_PENDIENTES.md", "w", encoding="utf-8") as f:
        f.write("# Fotos de producto sellado pendientes\n\nGuarda cada foto como `img/sealed/<id>.jpg` y ejecuta `python3 comprobar_catalogo.py --aplicar`.\n\n| Archivo | Producto |\n|---|---|\n")
        for ident, t in pendientes: f.write(f"| `img/sealed/{ident}.jpg` | {t} |\n")
print(f"{len(pendientes)} producto(s) sellado(s) sin foto propia (ver FOTOS_PENDIENTES.md)")
print("Catálogo correcto ✓" if not problemas else f"{problemas} problema(s) encontrados")

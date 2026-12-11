#!/usr/bin/env python3
"""
PokéVault — actualizador de precios (cartas sueltas y graduadas).

Lee js/data-market.js, saca el id TCGdex de cada carta (campo cardApiId o, si no
lo tiene, de la URL de su imagen) y pide a TCGdex la cotización de Cardmarket
(tendencia -> media 7 días -> media). Escribe data/precios.json, que la web lee al
abrir el Mercado. También comprueba que la imagen de cada carta existe.

  python3 actualizar_precios.py            # uso normal
  TCGDEX_BASE=http://localhost:8000 ...    # para pruebas

NO cubre el producto sellado: ninguna API gratuita da su precio. Ese se edita a
mano en js/data-market.js (campos price y spark).

Se ejecuta solo cada día con .github/workflows/precios.yml (GitHub Actions).
"""
import json, os, re, sys, time, urllib.request, urllib.error
from datetime import date

BASE = os.environ.get("TCGDEX_BASE", "https://api.tcgdex.net/v2/en").rstrip("/")
SRC = "js/data-market.js"
OUT = "data/precios.json"

def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "PokeVault-precios/1.0"})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode("utf-8"))

def head_ok(url):
    try:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "PokeVault-precios/1.0"})
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status == 200
    except Exception:
        return False

def cards_from_catalog(text):
    out = []
    for b in re.split(r"\n\s*\{\s*\n\s*id:", text)[1:]:
        ident = re.match(r"\s*'([^']+)'", b)
        typ = re.search(r"type:\s*'(\w+)'", b)
        if not ident or not typ or typ.group(1) not in ("single", "graded"):
            continue
        api = re.search(r"cardApiId:\s*'([^']+)'", b)
        img = re.search(r"\n\s*image:\s*'([^']*)'", b)
        cid = api.group(1) if api else None
        if not cid and img:
            m = re.search(r"/en/[^/]+/([^/]+)/([^/]+)/(?:high|low)\.\w+$", img.group(1))
            if m:
                cid = f"{m.group(1)}-{m.group(2)}"
        out.append({"id": ident.group(1), "card": cid, "image": img.group(1) if img else ""})
    return out

def cm_price(card):
    cm = ((card.get("pricing") or {}).get("cardmarket")) or {}
    for k in ("trend", "avg7", "avg", "avg30"):
        v = cm.get(k)
        if isinstance(v, (int, float)) and v > 0:
            return round(float(v), 2), k
    return None, None

def main():
    text = open(SRC, encoding="utf-8").read()
    try:
        previo = json.load(open(OUT, encoding="utf-8"))
    except Exception:
        previo = {"items": {}}
    items, problemas = dict(previo.get("items") or {}), []
    for c in cards_from_catalog(text):
        if not c["card"]:
            problemas.append(f"{c['id']}: no se pudo deducir el id de la carta"); continue
        try:
            price, campo = cm_price(get_json(f"{BASE}/cards/{c['card']}"))
        except Exception as e:
            problemas.append(f"{c['id']} ({c['card']}): error de API {e}"); continue
        if price is None:
            problemas.append(f"{c['id']} ({c['card']}): TCGdex no tiene precio de Cardmarket; se conserva el anterior"); continue
        items[c["id"]] = {"raw": price, "campo": campo, "card": c["card"], "fecha": date.today().isoformat()}
        if c["image"].startswith("http") and not head_ok(c["image"]):
            problemas.append(f"{c['id']}: la imagen no responde ({c['image']})")
        time.sleep(0.2)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({"updated": date.today().isoformat(), "items": items}, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(items)} precios guardados en {OUT}")
    for p in problemas: print("⚠", p)
    # Si ninguna carta se pudo actualizar, avisa (código de salida 1) para que el Action no commitee en falso.
    sys.exit(0 if items else 1)

if __name__ == "__main__":
    main()

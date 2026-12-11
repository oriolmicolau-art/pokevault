#!/usr/bin/env python3
"""
PokéVault — recolector de noticias Pokémon TCG.

Lee varios feeds RSS (lista FEEDS), quita duplicados, clasifica cada noticia
(lanzamiento / mercado / torneos / general), le pone una puntuación de importancia
y escribe data/noticias.json. La web lo separa en Hoy / Esta semana / Destacadas del mes.

  python3 actualizar_noticias.py
  NEWS_FEEDS="https://a/rss,https://b/rss" python3 actualizar_noticias.py   # feeds propios

Solo guarda título, enlace, fuente y fecha (no copia el texto de los artículos).
Se ejecuta solo con .github/workflows/noticias.yml.
"""
import json, os, re, sys, unicodedata, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

# Google News RSS funciona sin clave. Añade o quita fuentes a tu gusto.
GN = "https://news.google.com/rss/search?q={q}&hl={hl}&gl={gl}&ceid={gl}:{lang}"
FEEDS = [
    GN.format(q="pokemon+tcg+when:7d", hl="es", gl="ES", lang="es"),
    GN.format(q="cartas+pokemon+when:7d", hl="es", gl="ES", lang="es"),
    GN.format(q="pokemon+tcg+new+set+when:7d", hl="en", gl="US", lang="en"),
    GN.format(q="pokemon+tcg+when:30d", hl="en", gl="US", lang="en"),
]
if os.environ.get("NEWS_FEEDS"):
    FEEDS = [u.strip() for u in os.environ["NEWS_FEEDS"].split(",") if u.strip()]

OUT = "data/noticias.json"
KEEP_DAYS, MAX_ITEMS, N_DESTACADAS = 35, 150, 9

# Palabras que suben la importancia (se comparan sin tildes y en minúsculas)
PESOS = {
    "nuevo set": 5, "new set": 5, "expansion": 4, "expansión": 4, "set revelado": 4, "revealed": 4, "reveal": 4,
    "anuncia": 3, "announce": 3, "preventa": 3, "pre-order": 3, "preorder": 3, "lanzamiento": 3, "release": 3,
    "prerelease": 2, "mega": 2, "evolucion": 2, "world championships": 4, "mundial": 3, "regional": 2,
    "rotacion": 3, "rotation": 3, "ban": 3, "prohib": 3, "record": 4, "récord": 4, "subasta": 3, "auction": 3,
    "psa 10": 2, "pocket": 2, "promo": 1, "colecciona": 1, "oficial": 1, "official": 1,
}
CATEGORIAS = [
    ("lanzamiento", ["nuevo set", "new set", "expans", "lanzamiento", "release", "preventa", "pre-order", "preorder", "reveal", "revelad", "anuncia", "announce", "prerelease", "colecci"]),
    ("torneos", ["torneo", "tournament", "championship", "mundial", "regional", "worlds", "liga", "campeon", "rotacion", "rotation"]),
    ("mercado", ["precio", "price", "subasta", "auction", "vendi", "sold", "record", "récord", "psa", "inversion", "invest", "valor", "mercado", "market", "scalper", "reventa"]),
]

def norm(t):
    t = unicodedata.normalize("NFKD", t.lower())
    return "".join(c for c in t if not unicodedata.combining(c))

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 PokeVault-news/1.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return ET.fromstring(r.read())

def parse_date(s):
    try:
        d = parsedate_to_datetime(s)
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except Exception:
        try: return datetime.fromisoformat(s.replace("Z", "+00:00"))
        except Exception: return None

def items_from(root):
    for it in root.iter("item"):
        titulo = (it.findtext("title") or "").strip()
        enlace = (it.findtext("link") or "").strip()
        fecha = parse_date(it.findtext("pubDate") or "")
        fuente = (it.findtext("source") or "").strip()
        if " - " in titulo:                       # Google News: «Titular - Medio»
            t, _, m = titulo.rpartition(" - ")
            titulo, fuente = t.strip(), fuente or m.strip()
        if titulo and enlace.startswith("http") and fecha:
            yield {"titulo": titulo, "enlace": enlace, "fuente": fuente or "—", "fecha": fecha}

def clasifica(titulo):
    n = norm(titulo)
    for cat, claves in CATEGORIAS:
        if any(norm(c) in n for c in claves): return cat
    return "general"

def puntua(titulo, fecha, ahora):
    n = norm(titulo)
    p = sum(w for k, w in PESOS.items() if norm(k) in n)
    dias = max(0, (ahora - fecha).days)
    return p, round(p + max(0, 3 - dias * 0.1), 2)   # (puntos por palabras, total con bonus por ser reciente)

def main():
    ahora = datetime.now(timezone.utc)
    corte = ahora - timedelta(days=KEEP_DAYS)
    try: previo = json.load(open(OUT, encoding="utf-8")).get("items", [])
    except Exception: previo = []
    vistos, todas, errores = {}, [], 0
    for n in previo:                               # conserva el historial reciente
        try: f = datetime.fromisoformat(n["fecha"])
        except Exception: continue
        if f >= corte: n["_f"] = f; todas.append(n)
    for url in FEEDS:
        try:
            for n in items_from(fetch(url)):
                if n["fecha"] >= corte and n["fecha"] <= ahora + timedelta(hours=6):
                    n["_f"] = n["fecha"]; n["fecha"] = n["fecha"].astimezone(timezone.utc).isoformat()
                    todas.append(n)
        except Exception as e:
            errores += 1; print(f"⚠ {url[:70]}… {e}")
    unicas = []
    for n in sorted(todas, key=lambda x: x["_f"], reverse=True):
        clave = re.sub(r"\W+", " ", norm(n["titulo"]))[:70]
        if clave in vistos or n["enlace"] in vistos: continue
        vistos[clave] = vistos[n["enlace"]] = 1
        n["categoria"] = clasifica(n["titulo"])
        n["_kw"], n["puntuacion"] = puntua(n["titulo"], n["_f"], ahora)
        unicas.append(n)
    unicas = unicas[:MAX_ITEMS]
    top = {id(n) for n in sorted(unicas, key=lambda x: x["puntuacion"], reverse=True)[:N_DESTACADAS] if n["_kw"] >= 3}
    for n in unicas:
        n["destacada"] = id(n) in top
        n.pop("_f", None); n.pop("_kw", None)
    if not unicas and errores == len(FEEDS):
        print("No se pudo leer ningún feed; no se modifica el archivo."); sys.exit(1)
    os.makedirs("data", exist_ok=True)
    json.dump({"updated": ahora.isoformat(), "items": unicas}, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(unicas)} noticias guardadas en {OUT} ({sum(1 for n in unicas if n['destacada'])} destacadas)")

if __name__ == "__main__":
    main()

# Noticias

La sección **Noticias** (menú lateral y recuadro de la portada) lee `data/noticias.json` y lo separa por fecha en:
- **Hoy** · **Esta semana** (últimos 7 días) · **Destacadas del mes** (las más importantes de los últimos 30 días).

## Cómo se llena
`actualizar_noticias.py` lee varios feeds RSS (Google News en español e inglés, ver `FEEDS` al principio del archivo), quita duplicados, clasifica (lanzamiento / mercado / torneos / general) y puntúa la importancia por palabras clave y recencia. Solo guarda título, enlace, fuente y fecha.

- **A mano:** `python3 actualizar_noticias.py` (necesita internet).
- **Automático:** sube el proyecto a GitHub (con `.github/workflows/noticias.yml`), activa *Settings → Actions → General → Workflow permissions → Read and write* y lanza *Actions → Actualizar noticias → Run workflow*. Después corre solo dos veces al día.

Puedes añadir tus fuentes favoritas editando `FEEDS` o con `NEWS_FEEDS="url1,url2"`.
Mientras no se ejecute, la página muestra un aviso explicando cómo activarlo (no se muestran noticias inventadas).

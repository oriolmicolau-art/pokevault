# Precios y fotos

## De dónde sale cada precio
| Qué | Origen | Cómo se actualiza |
|---|---|---|
| Cartas de tus álbumes y del buscador | TCGdex → Cardmarket (en vivo, desde el navegador) | Automático; botón «Hoy» |
| Cartas sueltas y graduadas del Escaparate | `data/precios.json` | `actualizar_precios.py` (a diario con GitHub Actions) |
| Producto sellado (cajas, ETB, latas…) | `js/data-market.js` (campo `price`) | **A mano**: ninguna API gratuita da precios de sellado |

Las graduadas (PSA/CGC/BGS) son una estimación: se actualiza el precio de la carta suelta y se conserva el multiplicador de grado.

## Actualización diaria automática (GitHub)
1. Sube la carpeta a un repositorio de GitHub (incluida `.github/workflows/precios.yml`).
2. En *Settings → Actions → General → Workflow permissions* elige **Read and write**.
3. Pestaña *Actions → Actualizar precios → Run workflow* para probarlo. Luego corre solo cada día.

En tu ordenador: `python3 actualizar_precios.py` (necesita internet). Muestra avisos de cartas sin precio o con imagen rota.

## Fotos de producto sellado
`python3 comprobar_catalogo.py` lista en `FOTOS_PENDIENTES.md` los productos sin foto propia. Guarda cada foto como `img/sealed/<id>.jpg` y ejecuta `python3 comprobar_catalogo.py --aplicar`.
Mientras no haya foto, se muestra la carátula ilustrada o una carta del set.

## Imágenes de cartas
Si una imagen de TCGdex falla, la web prueba otro formato (webp/png), otro tamaño y la versión inglesa antes de mostrar «Sin escaneo».

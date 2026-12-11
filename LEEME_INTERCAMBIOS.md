# Intercambios (anuncios, fotos y chat)

Los usuarios registrados pueden publicar anuncios **Busco / Vendo / Cambio** de una carta del catálogo, con descripción, estado, precio y hasta 4 fotos. Otros usuarios pulsan «Me interesa» / «La tengo» y se abre un **chat privado** entre los dos (nadie ve el email de nadie; solo el nombre de entrenador).

Dónde está:
- Menú lateral → **Intercambios** (anuncios, mis anuncios, mensajes con contador de no leídos).
- **Precios y mercado → pestaña 💬 Comunidad**: la misma página dentro del Mercado.
- En cada carta del Mercado, botón **💬 Anuncios (n)**: ver o publicar anuncios de esa carta.

## Puesta en marcha (1 paso)
Necesitas tener ya las cuentas funcionando (ver `LEEME_CUENTAS.md`).

1. Supabase → **SQL Editor** → pega **todo** `supabase_intercambios.sql` → **Run**.
   Si sale el aviso amarillo de «operaciones destructivas» (por los `drop policy`), pulsa **Run query**: se puede ejecutar todas las veces que quieras.
2. Listo. En la web, entra en Intercambios, elige tu nombre de entrenador y publica.

El script crea las tablas (perfiles, anuncios, conversaciones, mensajes, lecturas, reportes), la seguridad por usuario, el límite de 30 anuncios abiertos por persona y el almacén de fotos `listing-photos`.

## Cómo funciona / reglas
- Solo ven los anuncios los usuarios con sesión iniciada.
- Las fotos se reducen en el navegador (máx. 1200 px, JPEG) antes de subirse. Plan gratis de Supabase: 1 GB de almacenamiento.
- Las fotos son **públicas para quien tenga el enlace** (como una imagen normal de web). Avisa a los usuarios de que no suban datos personales.
- El chat se actualiza cada ~4 s abierto (y cada 10-30 s en segundo plano); no usa tiempo real de pago.
- Un anuncio cerrado desaparece para los demás; sus conversaciones siguen existiendo.
- Cada anuncio tiene botón **⚑ Reportar**. Los reportes se guardan en la tabla `reports`: míralos en Supabase → Table Editor → `reports`. Para retirar un anuncio abusivo, bórralo ahí en `listings`.

## Seguridad y bloqueos (nuevo)
- Banner **«Consejos para intercambiar con seguridad»** en Intercambios y aviso al contactar: PokéVault solo pone en contacto, sin pagos ni envíos.
- **🚫 Bloquear** desde el anuncio o desde el chat. Con un bloqueo, ninguno de los dos ve los anuncios del otro ni puede escribirle o abrir conversaciones nuevas. Se gestiona (y se deshace) en «Gestionar usuarios bloqueados».
- **Vuelve a ejecutar `supabase_intercambios.sql` completo** para activar los bloqueos (crea la tabla `blocks` y actualiza las políticas y `my_inbox`).
- **`legal.html` es una plantilla**: rellena los [CORCHETES] con tus datos y que la revise un profesional antes de publicar (LSSI-CE / RGPD).

## Qué NO incluye
- Pagos o envíos: PokéVault solo pone en contacto; el trato es entre usuarios.
- Valoraciones de vendedores, notificaciones por email, moderación automática.

# Cuentas de usuario en PokéVault

La web guarda por cada usuario: **álbumes, cartas conseguidas y todo lo del mercado** (colección, referencias propias, búsquedas recientes, alertas de precio). Sin cuenta sigue funcionando en modo invitado (datos solo en ese dispositivo) y, al registrarse o entrar, esos datos se añaden a la cuenta.

## Puesta en marcha (≈10 minutos, gratis)

1. Crea un proyecto en <https://supabase.com> (plan Free).
2. **SQL Editor** → pega todo `supabase_setup.sql` → *Run*. Crea la tabla `user_data` con seguridad por usuario (RLS).
3. **Project Settings → API**: copia *Project URL* y la clave *anon public* en `js/config.js`.
4. **Authentication → URL Configuration**: pon como *Site URL* la dirección donde publiques la web (ej. `https://tuweb.com/`) y añádela también en *Redirect URLs*.
5. **Authentication → Providers → Email**: decide si exiges confirmar el email.
   - Confirmación activada (recomendado en producción): el usuario recibe un email y debe pulsar el enlace.
   - Desactivada: entra directamente tras registrarse.
6. Publica la carpeta en cualquier hosting estático con **HTTPS** (Netlify, Vercel, GitHub Pages, Cloudflare Pages…).

> Importante: los emails de confirmación y de «olvidé mi contraseña» salen del servicio de correo de Supabase, que en el plan gratis tiene un límite bajo de envíos por hora. Para uso real configura un SMTP propio en *Authentication → SMTP Settings*.

## Cómo funciona
- La clave `anon` puede ser pública: lo que protege los datos es el RLS de `supabase_setup.sql` (cada usuario solo lee/escribe sus filas).
- Cada cambio se guarda en la nube 1,5 s después (y al cerrar la pestaña). Al abrir la web en otro dispositivo se descarga lo más reciente.
- Si dos dispositivos editan a la vez, gana la última escritura.
- Al cerrar sesión se borran los datos locales de ese usuario, para que el siguiente no los vea.
- Sin `js/config.js` rellenado, el botón «Iniciar sesión» avisa de que las cuentas no están configuradas y todo funciona como antes.
- La librería `js/vendor/supabase.js` es `@supabase/supabase-js` 2.120.0, incluida en local (sin CDN).

// PokéVault — Interfaz de cuenta (botón, tarjeta lateral y ventana de acceso)
(function () {
  'use strict';
  const C = window.PokeCloud;
  if (!C) return;
  const $ = (id) => document.getElementById(id);
  const esc = window.escapeHtml || ((s) => String(s));

  const modal = document.createElement('div');
  modal.id = 'accountModal'; modal.className = 'acc-modal'; modal.hidden = true;
  modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-labelledby', 'accTitle');
  modal.innerHTML = '<div class="acc-box"><button type="button" class="acc-close" id="accClose" aria-label="Cerrar">✕</button><div id="accBody"></div></div>';
  document.body.appendChild(modal);

  let mode = 'login'; // login | register | forgot | recovery
  const SYNC_TXT = { guest: 'Modo invitado', idle: 'Sincronizado', saving: 'Guardando…', offline: 'Sin conexión · se guardará al volver', error: 'Error al sincronizar · reintentando' };

  function open() { modal.hidden = false; render(); const f = modal.querySelector('input'); if (f) f.focus(); }
  function close() { modal.hidden = true; }
  $('accClose').addEventListener('click', close);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) close(); });

  function render() {
    const body = $('accBody');
    if (!C.configured) {
      body.innerHTML = '<h2 id="accTitle">Cuentas no configuradas</h2><p class="acc-note">El registro todavía no está activado en esta web. El administrador debe rellenar <code>js/config.js</code> (ver <code>LEEME_CUENTAS.md</code>). Mientras tanto, tus datos se guardan solo en este dispositivo.</p>';
      return;
    }
    if (C.user) {
      body.innerHTML = '<h2 id="accTitle">Mi cuenta</h2><p class="acc-user">' + esc(C.user.email) + '</p><p class="acc-sync" id="accSync">● ' + SYNC_TXT[C.status] + '</p><p class="acc-note">Tus álbumes, tu colección y tus búsquedas del mercado se guardan en tu cuenta y estarán en cualquier dispositivo donde inicies sesión.</p><button type="button" class="acc-btn acc-btn-ghost" id="accOut">Cerrar sesión</button>';
      $('accOut').addEventListener('click', async (e) => { e.target.disabled = true; e.target.textContent = 'Cerrando…'; await C.signOut(); });
      return;
    }
    if (mode === 'recovery') {
      body.innerHTML = '<h2 id="accTitle">Nueva contraseña</h2><form id="accForm" novalidate><label>Contraseña nueva<input type="password" id="accPass" autocomplete="new-password" minlength="6" required></label><div class="acc-msg" id="accMsg" role="alert"></div><button class="acc-btn" type="submit">Guardar contraseña</button></form>';
      $('accForm').addEventListener('submit', async (e) => {
        e.preventDefault(); const p = $('accPass').value;
        if (p.length < 6) return msg('La contraseña debe tener al menos 6 caracteres.', true);
        try { await C.setNewPassword(p); msg('Contraseña actualizada ✓', false); setTimeout(() => location.reload(), 900); } catch (err) { msg(C.humanError(err), true); }
      });
      return;
    }
    const isReg = mode === 'register', isForgot = mode === 'forgot';
    body.innerHTML =
      '<h2 id="accTitle">' + (isForgot ? 'Recuperar contraseña' : 'Tu cuenta PokéVault') + '</h2>' +
      (isForgot ? '' : '<div class="acc-tabs" role="tablist"><button type="button" role="tab" class="' + (!isReg ? 'on' : '') + '" data-m="login">Entrar</button><button type="button" role="tab" class="' + (isReg ? 'on' : '') + '" data-m="register">Crear cuenta</button></div>') +
      '<p class="acc-note">' + (isReg ? 'Regístrate para guardar tus álbumes y tu mercado en la nube. Lo que ya tengas en este dispositivo se añadirá a tu cuenta.' : isForgot ? 'Te enviaremos un enlace para elegir una contraseña nueva.' : 'Inicia sesión para recuperar tu colección en este dispositivo.') + '</p>' +
      '<form id="accForm" novalidate><label>Email<input type="email" id="accEmail" autocomplete="email" required></label>' +
      (isForgot ? '' : '<label>Contraseña<input type="password" id="accPass" autocomplete="' + (isReg ? 'new-password' : 'current-password') + '" minlength="6" required></label>') +
      '<div class="acc-msg" id="accMsg" role="alert"></div>' +
      '<button class="acc-btn" type="submit" id="accSubmit">' + (isReg ? 'Crear cuenta' : isForgot ? 'Enviar enlace' : 'Entrar') + '</button></form>' +
      (isForgot ? '<button type="button" class="acc-link" data-m="login">← Volver</button>' : (!isReg ? '<button type="button" class="acc-link" data-m="forgot">¿Olvidaste tu contraseña?</button>' : '')) +
      '<p class="acc-guest">Sin cuenta, tus datos se guardan solo en este dispositivo.</p>';
    body.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.m; render(); $('accEmail').focus(); }));
    $('accForm').addEventListener('submit', onSubmit);
  }
  function msg(t, bad) { const m = $('accMsg'); if (m) { m.textContent = t; m.className = 'acc-msg ' + (bad ? 'bad' : 'ok'); } }

  async function onSubmit(e) {
    e.preventDefault();
    const email = $('accEmail').value.trim(), pass = $('accPass') ? $('accPass').value : '';
    if (!/^\S+@\S+\.\S+$/.test(email)) return msg('Escribe un email válido.', true);
    if (mode !== 'forgot' && pass.length < 6) return msg('La contraseña debe tener al menos 6 caracteres.', true);
    const btn = $('accSubmit'); btn.disabled = true; msg('Un momento…', false);
    try {
      if (mode === 'login') { await C.signIn(email, pass); msg('Sincronizando tu colección…', false); }
      else if (mode === 'register') {
        const r = await C.signUp(email, pass);
        if (r === 'confirm') { msg('Cuenta creada. Revisa tu email y pulsa el enlace de confirmación; después inicia sesión.', false); btn.disabled = false; }
        else msg('Cuenta creada ✓ Sincronizando…', false);
      } else { await C.resetPassword(email); msg('Si el email existe, recibirás un enlace en unos minutos.', false); btn.disabled = false; }
    } catch (err) { msg(C.humanError(err), true); btn.disabled = false; }
  }

  // ---------- Botones de la web ----------
  function refresh() {
    const b = $('accountBtn'), pc = $('profileCard');
    const name = C.user ? C.user.email.split('@')[0] : null;
    if (b) b.textContent = C.user ? '👤 ' + name : '👤 Iniciar sesión';
    if (pc) {
      pc.querySelector('b').textContent = C.user ? name : 'Entrenador Pokémon';
      pc.querySelector('small').textContent = C.user ? '● ' + SYNC_TXT[C.status] : (C.configured ? 'Inicia sesión para guardar tu colección' : 'Tu colección empieza aquí');
    }
    const s = $('accSync'); if (s) s.textContent = '● ' + SYNC_TXT[C.status];
  }
  if ($('accountBtn')) $('accountBtn').addEventListener('click', open);
  if ($('profileCard')) {
    $('profileCard').addEventListener('click', open);
    $('profileCard').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }
  C.onChange(refresh);
  C.onRecovery = () => { mode = 'recovery'; open(); };
  refresh();
})();

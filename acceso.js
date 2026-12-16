/* ============================================================================
   ACCESO SOLART — candado de las pantallas internas de app.solart.mx

   Las pantallas son públicas, pero no traen datos ni llaves. Este archivo:
   1. Pide entrar con una cuenta de Google @solart.mx.
   2. Manda cada consulta (Bitrix y archivos de clientes) al servidor de SOLART
      junto con la credencial de quien entró. Sin credencial no hay datos.
   Va al inicio del <head> de cada pantalla interna, antes que cualquier otro
   script:  <script src="acceso.js?v=1"></script>
   ========================================================================== */
(function () {
  'use strict';
  var CONFIG = {
    API: 'https://script.google.com/macros/s/AKfycbyQrWXXbDN1HGQsFVHlqdsILOzM8qwXMcBa7No4wsAXLHD7x14svd3rP6MeJGMisXnx9w/exec',       // dirección /exec de la implementación "API" de Apps Script
    CLIENTE: '527921819750-5n3dumjv0t22hiia8al2b9e1vvnk6pq2.apps.googleusercontent.com',   // ID de cliente de Google (Entrar con Google)
    RESPALDO: 'https://script.google.com/a/macros/solart.mx/s/AKfycbwtfW7ujkGIngozpILF9eOd85WZOJGrTd7bs5lK0NacUtXfN2VGGQSKvpuVNO9DlGv7RA/exec',
    DOMINIO: 'solart.mx'
  };
  var K = 'solart_credencial';
  var PRIV = /(?:^|\/)(consolidado|consolidado-unico|duplicados|cuentas-prioritarias)\.json/;
  var real = window.fetch.bind(window);
  var esperando = [], cred = null, capa = null;

  // ── Credencial ───────────────────────────────────────────────────────────
  function leerToken(t) {
    try {
      var p = JSON.parse(decodeURIComponent(escape(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))));
      return { t: t, exp: p.exp * 1000, correo: String(p.email || '').toLowerCase(), hd: p.hd, nombre: p.name || '' };
    } catch (e) { return null; }
  }
  function vigente(c) { return c && c.exp - Date.now() > 60000 && c.hd === CONFIG.DOMINIO; }
  try { var g = leerToken(sessionStorage.getItem(K) || ''); if (vigente(g)) cred = g; } catch (e) {}

  function credencial() {
    if (vigente(cred)) return Promise.resolve(cred.t);
    cred = null;
    return new Promise(function (ok) { esperando.push(ok); pedirEntrada(); });
  }
  function recibir(resp) {
    var c = leerToken(resp && resp.credential || '');
    if (!c) return aviso('No se pudo leer la credencial de Google. Intenta de nuevo.');
    if (c.hd !== CONFIG.DOMINIO) return aviso('Entraste con ' + c.correo + '. Usa tu cuenta @' + CONFIG.DOMINIO + '.');
    cred = c;
    try { sessionStorage.setItem(K, c.t); } catch (e) {}
    if (capa) { capa.remove(); capa = null; }
    pidiendo = false;
    var cola = esperando; esperando = [];
    cola.forEach(function (ok) { ok(c.t); });
  }

  // ── Pantalla de entrada ──────────────────────────────────────────────────
  function aviso(t) { var a = document.getElementById('acc-aviso'); if (a) { a.textContent = t; a.style.display = 'block'; } }
  function pintarCapa() {
    if (capa) return capa;
    capa = document.createElement('div');
    capa.setAttribute('style', 'position:fixed;inset:0;z-index:2147483647;background:#0b1726;display:flex;align-items:center;justify-content:center;padding:20px;font-family:Inter,-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif');
    capa.innerHTML = '<div style="background:#fff;border-radius:18px;padding:34px 30px;max-width:380px;width:100%;text-align:center;box-shadow:0 30px 80px rgba(0,0,0,.4)">' +
      '<img src="logo-color.png" alt="SOLART" style="height:34px;margin:0 auto 18px;display:block">' +
      '<div style="font-size:20px;font-weight:800;color:#0b1726">App SOLART</div>' +
      '<p id="acc-texto" style="font-size:14.5px;color:#5b6777;margin:8px 0 22px;line-height:1.5">Entra con tu cuenta de Google de SOLART para ver la información.</p>' +
      '<div id="acc-boton" style="display:flex;justify-content:center;min-height:44px"></div>' +
      '<p id="acc-aviso" style="display:none;margin-top:16px;font-size:13.5px;color:#b91c1c;font-weight:600"></p></div>';
    (document.body || document.documentElement).appendChild(capa);
    return capa;
  }
  var gsi = null;
  function cargarGoogle() {
    if (gsi) return gsi;
    gsi = new Promise(function (ok, mal) {
      var s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = ok; s.onerror = function () { mal(new Error('sin Google')); };
      document.head.appendChild(s);
    });
    return gsi;
  }
  var pidiendo = false;
  function pedirEntrada() {
    if (pidiendo && capa) return;   // varias consultas a la vez: un solo aviso
    pidiendo = true;
    var listo = function () {
      pintarCapa();
      if (!CONFIG.API || !CONFIG.CLIENTE) {
        document.getElementById('acc-texto').innerHTML = 'Estamos activando el acceso con Google en esta dirección. Mientras tanto entra aquí con tu cuenta de SOLART:';
        var p = (location.pathname.match(/([a-z-]+)\.html$/) || [0, 'front-home'])[1];
        document.getElementById('acc-boton').innerHTML = '<a href="' + CONFIG.RESPALDO + '?p=' + p + (location.search ? '&' + location.search.slice(1) : '') + '" style="background:#006099;color:#fff;font-weight:800;padding:12px 20px;border-radius:10px;text-decoration:none;font-size:15px">Abrir la app →</a>';
        return;
      }
      cargarGoogle().then(function () {
        google.accounts.id.initialize({ client_id: CONFIG.CLIENTE, callback: recibir, hd: CONFIG.DOMINIO, auto_select: true, ux_mode: 'popup', use_fedcm_for_prompt: true });
        google.accounts.id.renderButton(document.getElementById('acc-boton'), { theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'pill', locale: 'es-419' });
        google.accounts.id.prompt();
      }).catch(function () { aviso('No se pudo cargar el inicio de sesión de Google. Revisa tu conexión.'); });
    };
    if (document.body) listo(); else document.addEventListener('DOMContentLoaded', listo);
  }

  // ── Llamadas al servidor ─────────────────────────────────────────────────
  function api(datos, reintento) {
    return credencial().then(function (t) {
      datos.t = t;
      return real(CONFIG.API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(datos), redirect: 'follow' });
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.error === 'sesion' && !reintento) {
        cred = null; try { sessionStorage.removeItem(K); } catch (e) {}
        return api(datos, true);
      }
      if (!j || j.error) throw new TypeError(j && j.error || 'Error del servidor');
      return j;
    });
  }
  function cuerpo(o) {
    var b = o && o.body, h = o && o.headers || {};
    var tipo = (h.get ? h.get('Content-Type') : (h['Content-Type'] || h['content-type'])) || '';
    if (b == null) return { t: '', c: tipo };
    if (typeof b === 'string') return { t: b, c: tipo || 'application/x-www-form-urlencoded' };
    if (b instanceof URLSearchParams) return { t: b.toString(), c: 'application/x-www-form-urlencoded' };
    if (window.FormData && b instanceof FormData) {
      var u = new URLSearchParams();
      b.forEach(function (v, k) { if (typeof v === 'string') u.append(k, v); });
      return { t: u.toString(), c: 'application/x-www-form-urlencoded' };
    }
    return { t: String(b), c: tipo };
  }
  function respuesta(texto, estado) {
    return new Response(texto, { status: estado || 200, headers: { 'Content-Type': 'application/json' } });
  }

  window.fetch = function (u, o) {
    var url = String(u && u.url || u);
    var m = url.match(/^https:\/\/bx\.interno\/([a-z0-9]+)\/([^?]+)(\?.*)?$/);
    if (m) {
      var c = cuerpo(o);
      return api({ op: 'bx', n: m[1], m: m[2], q: m[3] || '', b: c.t, c: c.c }).then(function (j) { return respuesta(j.texto, j.estado); });
    }
    var d = url.match(PRIV);
    if (d && (url.indexOf('http') !== 0 || url.indexOf(location.origin + '/') === 0)) {
      return api({ op: 'archivo', f: d[1] + '.json' }).then(function (j) { return respuesta(j.texto); });
    }
    return real(u, o);
  };

  window.AccesoSolart = {
    correo: function () { return cred ? cred.correo : null; },
    credencial: credencial,                       // promesa con la credencial vigente (pide entrar si hace falta)
    vencida: function () { cred = null; try { sessionStorage.removeItem(K); } catch (e) {} },
    salir: function () { cred = null; try { sessionStorage.removeItem(K); } catch (e) {} if (window.google && google.accounts) google.accounts.id.disableAutoSelect(); location.reload(); }
  };

  // Nadie ve la pantalla sin haber entrado
  if (!vigente(cred)) credencial();
})();

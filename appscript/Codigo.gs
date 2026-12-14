/* ============================================================================
   APP SOLART — puerta de entrada con cuenta de Google (@solart.mx)

   Qué hace:
   - Sirve las pantallas internas (front-*.html) solo a quien entró con su
     cuenta de Google del dominio. Las pantallas viven en una carpeta privada
     de Drive, no en el sitio público.
   - Guarda las llaves de Bitrix en las propiedades del script. El navegador
     nunca las ve: todas las llamadas a Bitrix pasan por bx().
   - Entrega los archivos de clientes (consolidado, duplicados, cuentas) solo
     a quien ya entró.

   Publicar: Implementar → Aplicación web → Ejecutar como: yo ·
             Acceso: cualquier usuario de solart.mx
   ========================================================================== */

var ORIGEN = 'https://app.solart.mx/';          // lo público sigue aquí
var DOMINIO = 'solart.mx';
var CARPETA = 'SOLART App (privado)';
var FALSA = 'https://bx.interno/';              // lo que ven las pantallas en vez de la llave

var PAGINAS = ['front-home', 'front-dashboard', 'front-negociaciones', 'front-cambiar-etapa',
  'front-nuevo-prospecto', 'front-propuesta', 'front-recibo', 'front-ingenieria',
  'front-consolidado', 'front-cuentas', 'front-panorama', 'front-playbook'];
var DATOS = ['consolidado.json', 'consolidado-unico.json', 'duplicados.json', 'cuentas-prioritarias.json'];

// Métodos de Bitrix que la app puede usar (nada fuera de esto pasa)
var METODOS = /^(crm\.(activity|company|contact|deal|dealcategory|item|lead|timeline|status)\.[A-Za-z.]+|tasks\.task\.[A-Za-z]+|task\.commentitem\.[a-z]+|disk\.(attachedObject|file|folder|object|storage)\.[A-Za-z]+|user\.get)$/;

function props_() { return PropertiesService.getScriptProperties(); }

// ── Quién entra ────────────────────────────────────────────────────────────
function correo_() { return String(Session.getActiveUser().getEmail() || '').toLowerCase(); }

function permitido_(c) {
  c = String(c || '').toLowerCase();
  if (!c || c.split('@')[1] !== DOMINIO) return false;
  // Lista opcional: propiedad USUARIOS = "ana@solart.mx, luis@solart.mx". Vacía = todo el dominio.
  var lista = String(props_().getProperty('USUARIOS') || '').toLowerCase().split(/[\s,;]+/).filter(String);
  return !lista.length || lista.indexOf(c) >= 0;
}
function autorizado_() { return permitido_(correo_()); }

function negar_() {
  return HtmlService.createHtmlOutput(
    '<div style="font-family:sans-serif;max-width:420px;margin:80px auto;text-align:center">' +
    '<h2>Sin acceso</h2><p>Esta aplicación es solo para cuentas autorizadas de SOLART.</p>' +
    '<p style="color:#666">Entraste como: ' + (correo_() || 'cuenta no identificada') + '</p></div>'
  ).setTitle('SOLART');
}

// ── Pantallas ──────────────────────────────────────────────────────────────
function doGet(e) {
  if (!autorizado_()) return negar_();
  var p = String((e && e.parameter && e.parameter.p) || 'front-home').replace(/\.html$/, '');
  if (PAGINAS.indexOf(p) < 0) p = 'front-home';

  var html = leer_(p + '.html');
  if (html == null) {
    return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;margin:60px">Falta cargar la pantalla <b>' + p + '</b>. Corre la función <code>sincronizar</code> en el editor.</p>');
  }
  var app = ScriptApp.getService().getUrl();
  var qs = (e && e.queryString) || '';
  html = adaptar_(html, app);

  var titulo = (html.match(/<title>([^<]*)<\/title>/i) || [0, 'SOLART'])[1];
  var arranque = '<base href="' + ORIGEN + '" target="_top"><script>' +
    'window.__APP=' + js_(app) + ';window.__QS=' + js_(qs ? '?' + qs : '') + ';window.__YO=' + js_(yo_()) + ';' +
    SHIM + '</script>';
  html = html.replace(/<head[^>]*>/i, function (m) { return m + arranque; });

  return HtmlService.createHtmlOutput(html).setTitle(titulo)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function js_(v) { return JSON.stringify(v).replace(/</g, '\\u003c'); }

// Ajusta ligas y navegación para que funcionen dentro de Apps Script
function adaptar_(html, app) {
  html = limpiarLlaves_(html, false);
  // ligas entre pantallas internas → esta misma app
  var nombres = PAGINAS.join('|');
  html = html.replace(new RegExp('(?:https://app\\.solart\\.mx/)?(' + nombres + ')\\.html\\?', 'g'), app + '?p=$1&');
  html = html.replace(new RegExp('(?:https://app\\.solart\\.mx/)?(' + nombres + ')\\.html', 'g'), app + '?p=$1');
  // la base para armar ligas públicas (presentación, one pager) es el sitio público
  html = html.split("location.href.replace(/[^\\/]*([?#].*)?$/, '')").join("'" + ORIGEN + "'");
  // la página corre dentro de un marco: navegar y leer parámetros se hace sobre la ventana de arriba
  html = html.replace(/(^|[^.\w])(?:window\.)?location\.href\s*=(?!=)/g, '$1window.top.location.href =');
  html = html.replace(/(?:window\.)?location\.search/g, 'window.__QS');
  html = html.replace(/(?:window\.)?location\.hash/g, '""');
  return html;
}

// Código que se inyecta en cada pantalla: manda Bitrix y los archivos privados por el servidor
var SHIM = '(' + function () {
  if (window.__YO && window.__YO.id && !localStorage.getItem('solart_user')) {
    try { localStorage.setItem('solart_user', JSON.stringify({ id: window.__YO.id, nombre: window.__YO.nombre })); } catch (e) {}
  }
  var real = window.fetch.bind(window);
  var PRIV = /(?:^|\/)(consolidado|consolidado-unico|duplicados|cuentas-prioritarias)\.json/;
  function llamar(fn, args) {
    return new Promise(function (ok, mal) {
      var r = google.script.run.withSuccessHandler(ok).withFailureHandler(function (e) { mal(new TypeError(e && e.message || 'Error del servidor')); });
      r[fn].apply(r, args);
    });
  }
  function cuerpo(o) {
    var b = o && o.body, tipo = '';
    var h = o && o.headers || {};
    tipo = (h.get ? h.get('Content-Type') : (h['Content-Type'] || h['content-type'])) || '';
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
  window.fetch = function (u, o) {
    var url = String(u && u.url || u);
    var m = url.match(/^https:\/\/bx\.interno\/(\d+)\/([^?]+)(\?.*)?$/);
    if (m) {
      var c = cuerpo(o);
      return llamar('bx', [m[1], m[2], m[3] || '', c.t, c.c]).then(function (r) {
        return new Response(r.texto, { status: r.estado, headers: { 'Content-Type': 'application/json' } });
      });
    }
    var d = url.match(PRIV);
    if (d && url.indexOf('http') !== 0 || d && url.indexOf('https://app.solart.mx/') === 0) {
      return llamar('archivo', [d[1] + '.json']).then(function (t) {
        return new Response(t, { status: 200, headers: { 'Content-Type': 'application/json' } });
      });
    }
    return real(u, o);
  };
}.toString() + ')();';

// ── Bitrix (la llave nunca sale del servidor) ──────────────────────────────
function bx(n, metodo, qs, cuerpo, tipo) {
  if (!autorizado_()) throw new Error('Sin acceso');
  return bx_(n, metodo, qs, cuerpo, tipo);
}

function huella_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

// n puede ser el número de la llave (1, 2…) o los primeros 8 caracteres de su huella
function llave_(n) {
  var p = props_().getProperties(), i;
  if (/^\d$/.test(String(n))) return p['WEBHOOK_' + n] || null;
  for (i = 1; i <= 9; i++) if (p['WEBHOOK_' + i] && huella_(p['WEBHOOK_' + i]).slice(0, 8) === String(n)) return p['WEBHOOK_' + i];
  return null;
}

function bx_(n, metodo, qs, cuerpo, tipo) {
  var limpio = String(metodo).replace(/\.json$/, '');
  if (!METODOS.test(limpio)) throw new Error('Método no permitido: ' + limpio);
  var base = llave_(n);
  if (!base) throw new Error('Falta configurar la llave de Bitrix');
  var op = { method: 'post', muteHttpExceptions: true, payload: cuerpo || '' };
  if (tipo) op.contentType = String(tipo).split(';')[0];
  var r = UrlFetchApp.fetch(base + limpio + '.json' + (qs || ''), op);
  return { estado: r.getResponseCode(), texto: r.getContentText() };
}

/* ── ENTRADA PARA LAS PANTALLAS QUE VIVEN EN app.solart.mx ─────────────────────
   Las pantallas mandan aquí cada petición junto con la credencial de Google de
   quien inició sesión. Sin credencial válida de una cuenta @solart.mx no se
   entrega nada. Esta implementación se publica con acceso "Cualquier usuario"
   (si no, el navegador no puede llamarla desde otro sitio); la protección es
   la verificación de la credencial que se hace aquí.                          */
function doPost(e) {
  var salida = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  try {
    var d = JSON.parse(e.postData.contents);
    var c = verificar_(d.t);
    if (!c) return salida({ error: 'sesion' });
    if (d.op === 'yo') return salida({ ok: true, yo: yoDe_(c) });
    if (d.op === 'bx') { var r = bx_(d.n, d.m, d.q, d.b, d.c); return salida({ ok: true, estado: r.estado, texto: r.texto }); }
    if (d.op === 'archivo') {
      if (DATOS.indexOf(d.f) < 0) return salida({ error: 'Archivo no permitido' });
      var t = leer_(d.f);
      return t == null ? salida({ error: 'Falta cargar ' + d.f }) : salida({ ok: true, texto: t });
    }
    return salida({ error: 'Operación desconocida' });
  } catch (err) { return salida({ error: String(err && err.message || err) }); }
}

// Valida con Google la credencial y devuelve el correo, o null
function verificar_(token) {
  token = String(token || '');
  if (token.length < 100 || token.split('.').length !== 3) return null;
  var cache = CacheService.getScriptCache(), k = 'tok:' + huella_(token);
  var g = cache.get(k);
  if (g) return permitido_(g) ? g : null;
  var cliente = props_().getProperty('CLIENT_ID');
  if (!cliente) throw new Error('Falta configurar CLIENT_ID');
  var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return null;
  var p = JSON.parse(r.getContentText()), ahora = Math.floor(Date.now() / 1000);
  if (p.aud !== cliente) return null;
  if (p.iss !== 'https://accounts.google.com' && p.iss !== 'accounts.google.com') return null;
  if (String(p.email_verified) !== 'true' || p.hd !== DOMINIO) return null;
  if (!(parseInt(p.exp, 10) > ahora)) return null;
  var c = String(p.email).toLowerCase();
  if (!permitido_(c)) return null;
  cache.put(k, c, Math.max(1, Math.min(1500, parseInt(p.exp, 10) - ahora)));
  return c;
}

// Liga el correo de Google con el usuario de Bitrix (para no elegir nombre a mano)
function yo_() { return yoDe_(correo_()); }

function yoDe_(c) {
  var cache = CacheService.getScriptCache(), k = 'yo:' + c;
  var g = cache.get(k);
  if (g) return JSON.parse(g);
  var yo = { correo: c, id: null, nombre: '' };
  try {
    var base = props_().getProperty('WEBHOOK_1');
    if (base) {
      var r = JSON.parse(UrlFetchApp.fetch(base + 'user.get.json', { method: 'post', muteHttpExceptions: true, payload: { 'FILTER[EMAIL]': c } }).getContentText());
      var u = r.result && r.result[0];
      if (u) { yo.id = String(u.ID); yo.nombre = ((u.NAME || '') + ' ' + (u.LAST_NAME || '')).trim(); cache.put(k, JSON.stringify(yo), 21600); }
    }
  } catch (e) {}
  return yo;
}

// ── Archivos privados ──────────────────────────────────────────────────────
function archivo(nombre) {
  if (!autorizado_()) throw new Error('Sin acceso');
  if (DATOS.indexOf(nombre) < 0) throw new Error('Archivo no permitido');
  var t = leer_(nombre);
  if (t == null) throw new Error('Falta cargar ' + nombre);
  return t;
}

function leer_(nombre) {
  var id = props_().getProperty('F:' + nombre);
  if (!id) return null;
  try { return DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8'); } catch (e) { return null; }
}

function carpeta_() {
  var id = props_().getProperty('CARPETA_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var c = DriveApp.createFolder(CARPETA);
  props_().setProperty('CARPETA_ID', c.getId());
  return c;
}

// Quita las llaves de Bitrix de un texto. Con guardar=true las anota en las propiedades.
function limpiarLlaves_(texto, guardar) {
  return texto.replace(/https:\/\/crm-solart\.bitrix24\.mx\/rest\/\d+\/[a-z0-9]+\//g, function (url) {
    var p = props_().getProperties(), n = 0, i;
    for (i = 1; i <= 9; i++) if (p['WEBHOOK_' + i] === url) { n = i; break; }
    if (!n && guardar) {
      for (i = 1; i <= 9; i++) if (!p['WEBHOOK_' + i]) { n = i; break; }
      props_().setProperty('WEBHOOK_' + n, url);
    }
    return FALSA + (n || 1) + '/';
  });
}

function guardar_(nombre, texto) {
  var c = carpeta_(), id = props_().getProperty('F:' + nombre);
  if (id) { try { DriveApp.getFileById(id).setContent(texto); return; } catch (e) {} }
  var f = c.createFile(nombre, texto, MimeType.PLAIN_TEXT);
  props_().setProperty('F:' + nombre, f.getId());
}

/* ── CORRER A MANO DESDE EL EDITOR ────────────────────────────────────────────
   sincronizar(): copia las pantallas y los archivos de clientes desde el sitio
   público a la carpeta privada de Drive, sin llaves. Sirve para la primera
   carga, mientras el sitio público todavía los tiene.                         */
function sincronizar() {
  var hechos = [], fallas = [];
  PAGINAS.map(function (p) { return p + '.html'; }).concat(DATOS).forEach(function (n) {
    try {
      var r = UrlFetchApp.fetch(ORIGEN + n + '?nc=' + Date.now(), { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) { fallas.push(n + ' (' + r.getResponseCode() + ')'); return; }
      guardar_(n, limpiarLlaves_(r.getContentText('UTF-8'), true));
      hechos.push(n);
    } catch (e) { fallas.push(n + ' (' + e.message + ')'); }
  });
  Logger.log('Cargados: ' + hechos.length + ' → ' + hechos.join(', '));
  if (fallas.length) Logger.log('FALLARON: ' + fallas.join(', '));
  Logger.log('Carpeta: ' + carpeta_().getUrl());
}

/* actualizarDesdeCarpeta(): después de subir o reemplazar archivos a mano en la
   carpeta de Drive, vuelve a registrar cuál es cuál y les quita llaves.       */
function actualizarDesdeCarpeta() {
  var c = carpeta_(), validos = PAGINAS.map(function (p) { return p + '.html'; }).concat(DATOS), n = 0;
  var it = c.getFiles(), nuevos = {};
  while (it.hasNext()) {
    var f = it.next(), nom = f.getName();
    if (validos.indexOf(nom) < 0) continue;
    if (!nuevos[nom] || f.getLastUpdated() > nuevos[nom].getLastUpdated()) nuevos[nom] = f;
  }
  Object.keys(nuevos).forEach(function (nom) {
    var f = nuevos[nom], t = f.getBlob().getDataAsString('UTF-8'), l = limpiarLlaves_(t, true);
    if (l !== t) f.setContent(l);
    props_().setProperty('F:' + nom, f.getId()); n++;
  });
  Logger.log('Registrados: ' + n);
}

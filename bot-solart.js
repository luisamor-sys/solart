/* Asistente web de SOLART — bot de atención que perfila y convierte.
   Instalación en cualquier página:
     <script src="https://app.solart.mx/bot-solart.js" defer></script>
   Opciones (atributos del <script>):
     data-wa="5525024722"   WhatsApp al que se manda al prospecto al terminar
     data-abierto="1"       abre el chat al cargar (así lo usa bot.html)
     data-prueba="1"        no guarda nada en Bitrix; muestra lo que se enviaría (también ?botprueba=1)
   Sin IA: es una conversación guiada con respuestas a dudas por palabras clave. El perfil se guarda como
   prospecto en Bitrix (crm.lead.add) y, pase lo que pase con Bitrix, viaja completo en el mensaje de WhatsApp. */
(function () {
  if (window.__botSolart) return; window.__botSolart = true;
  var yo = document.currentScript || {};
  var ds = yo.dataset || {};
  var BASE = (yo.src || '').replace(/[^\/]*$/, '') || 'https://app.solart.mx/';
  var WA = (ds.wa || '5525024722').replace(/\D/g, '');
  var WEBHOOK = '';
  var URLP = new URLSearchParams(location.search);
  var PRUEBA = ds.prueba === '1' || URLP.get('botprueba') === '1';
  var CLAVE = 'solart_bot_v1';

  var SECTORES = [
    ['plasticos', 'Plásticos y empaque', 'En plásticos la luz es de los costos más altos: inyectoras, extrusoras y chillers trabajan todo el día.'],
    ['alimentos', 'Alimentos y bebidas', 'En alimentos la refrigeración y los procesos térmicos no se pueden apagar, así que el recibo no perdona.'],
    ['automotriz', 'Automotriz y autopartes', 'En autopartes, prensas, hornos y compresores elevan mucho el recibo, y las armadoras ya piden reducir emisiones.'],
    ['manufactura', 'Manufactura / industria', 'En manufactura, motores, compresores y maquinaria hacen de la luz uno de los mayores costos.'],
    ['logistica', 'Bodegas y logística', 'Las naves tienen techos enormes que hoy no producen nada: son ideales para generar su propia energía.'],
    ['agro', 'Agroindustria', 'En el campo, el bombeo, los cuartos fríos y el empaque concentran el gasto de luz en temporada.'],
    ['hotel', 'Hotel o restaurante', 'En hotelería, el aire acondicionado, la lavandería y las albercas trabajan todos los días del año.'],
    ['comercio', 'Comercio / tiendas', 'En comercio, iluminación, refrigeradores y clima trabajan todo el horario de venta.'],
    ['salud', 'Hospital o clínica', 'En salud, clima y equipos funcionan las 24 horas: cada peso que no se va a CFE se puede invertir en atención.'],
    ['educacion', 'Escuela o universidad', 'Las escuelas consumen de día, justo cuando hay sol: es de los casos donde mejor funciona.'],
    ['general', 'Otro giro', 'Perfecto. Casi cualquier empresa con un recibo alto y techo disponible puede generar su propia energía.']
  ];

  // Dudas frecuentes: [palabras clave (regex sin acentos), respuesta]
  var DUDAS = [
    [/cuanto cuesta|precio|costo|cuesta|cotiza|presupuesto|inversion/, 'El precio depende de cuánta luz consumes, por eso no damos un número al aire. Con tu recibo de CFE te decimos cuánto cuesta, cuánto ahorras y en cuánto tiempo se paga, con tus números y sin costo.'],
    [/financi|credito|plazo|mensualidad|enganche|pagar a meses|no tengo dinero/, 'Sí hay opciones a plazos. Buscamos que la mensualidad se cubra con lo que dejas de pagarle a CFE, para que no salga de tu bolsa de golpe.'],
    [/techo|lamina|espacio|terreno|azotea/, 'Eso lo confirma nuestra visita técnica: un ingeniero revisa tu techo y tu instalación eléctrica antes de comprometer nada. Primero vemos tu recibo y te damos una propuesta inicial.'],
    [/garantia|dura|vida util|cuantos anos/, 'Una planta solar produce durante décadas. Las garantías exactas de paneles, inversores e instalación van por escrito en tu propuesta.'],
    [/cuanto tarda|tiempo de instal|cuando instal|que tan rapido/, 'El tiempo depende del tamaño del proyecto y del trámite con CFE. Después de la visita técnica te damos un calendario con fechas.'],
    [/bateria|respaldo|apagon|sin luz|bess/, 'También manejamos baterías para empresas que no pueden quedarse sin luz o que quieren controlar sus horarios de consumo. Se evalúa caso por caso.'],
    [/mantenimiento|limpieza|falla|monitoreo/, 'Damos mantenimiento y monitoreo para que el sistema siga produciendo: limpieza, revisiones y atención de fallas.'],
    [/impuesto|deduc|fiscal|isr|iva/, 'La inversión en energía solar tiene beneficios fiscales. En tu propuesta te lo mostramos con y sin ese beneficio, y lo confirmas con tu contador.'],
    [/rent|arrend/, 'Si rentas, también se puede: lo importante es cuánto contrato te queda y que el dueño del inmueble dé su permiso.'],
    [/cfe|interconex|medidor|tramite/, 'Nosotros gestionamos el trámite de interconexión con CFE para que te reconozca la energía que generas.'],
    [/humano|asesor|persona|llamar|hablar con|telefono/, 'Claro. Déjame un par de datos y un asesor te contacta; también puedes escribirnos directo por WhatsApp al terminar.']
  ];

  var PASOS = {
    inicio: { bot: ['Hola 👋 Soy el asistente de SOLART.', 'Ayudamos a empresas a pagar menos luz generando su propia energía. ¿Qué te trae por aquí?'],
      op: [['Quiero bajar mi recibo de luz', 'bajar'], ['Tengo dudas de cómo funciona', 'dudas'], ['Ya soy cliente', 'cliente']], campo: 'motivo',
      sig: function (v) { return v === 'cliente' ? 'cliente' : v === 'dudas' ? 'dudas' : 'tipo'; } },
    dudas: { bot: ['Pregúntame lo que quieras: precio, financiamiento, techo, garantías, baterías…', 'O si prefieres, en un minuto te digo si tu empresa es candidata.'],
      op: [['Ver si soy candidato', 'ok']], libre: true, sig: function () { return 'tipo'; } },
    cliente: { bot: ['¡Gracias por ser cliente! Para soporte o mantenimiento, lo más rápido es WhatsApp con nuestro equipo.'], fin: 'soporte' },
    tipo: { bot: ['Para orientarte bien: ¿es para una empresa o negocio, o para tu casa?'],
      op: [['Empresa o negocio', 'empresa'], ['Mi casa', 'casa']], campo: 'tipo', sig: function (v) { return v === 'casa' ? 'casa' : 'sector'; } },
    casa: { bot: ['Gracias por decirme. En SOLART nos especializamos en empresas y negocios, donde el ahorro es mayor.', 'Si quieres, déjame tus datos y te decimos si podemos ayudarte o te recomendamos con alguien.'],
      op: [['Dejar mis datos', 'ok'], ['No, gracias', 'no']], sig: function (v) { return v === 'no' ? 'adios' : 'ciudad'; } },
    adios: { bot: ['¡Gracias por escribirnos! Aquí estaremos si cambia algo. ☀️'], fin: 'nada' },
    sector: { bot: ['¿A qué se dedica tu empresa?'], op: SECTORES.map(function (s) { return [s[1], s[0]]; }), campo: 'sector',
      eco: function (v) { var s = SECTORES.filter(function (x) { return x[0] === v; })[0]; return s ? s[2] : ''; }, sig: function () { return 'recibo'; } },
    recibo: { bot: ['¿Más o menos cuánto pagan de luz al mes?'],
      op: [['Menos de $50,000', 'a'], ['$50,000 a $150,000', 'b'], ['$150,000 a $500,000', 'c'], ['Más de $500,000', 'd'], ['No lo sé', 'x']], campo: 'recibo', sig: function () { return 'inmueble'; } },
    inmueble: { bot: ['¿El inmueble donde operan es propio o rentado?'],
      op: [['Es propio', 'propio'], ['Lo estamos pagando', 'credito'], ['Rentado, contrato largo', 'renta_larga'], ['Rentado, contrato corto', 'renta_corta'], ['No lo sé', 'x']], campo: 'inmueble',
      eco: function (v) { return v === 'renta_corta' ? 'Entendido. Con contrato corto conviene revisar primero el permiso del dueño; lo vemos contigo.' : v === 'renta_larga' ? 'Bien. Solo necesitaremos el permiso del dueño del inmueble.' : ''; },
      sig: function () { return 'decide'; } },
    decide: { bot: ['¿Tú participas en la decisión de un proyecto así?'],
      op: [['Sí, yo decido', 'si'], ['Decido junto con alguien más', 'junto'], ['Yo lo paso a quien decide', 'no']], campo: 'decide', sig: function () { return 'ciudad'; } },
    ciudad: { bot: ['¿En qué ciudad y estado están?'], texto: 'Ciudad y estado', campo: 'ciudad', sig: function () { return 'nombre'; } },
    nombre: { bot: ['Ya casi. ¿Cómo te llamas?'], texto: 'Tu nombre', campo: 'nombre', sig: function (v, d) { return d.tipo === 'casa' ? 'telefono' : 'empresa'; } },
    empresa: { bot: function (d) { return ['Mucho gusto, ' + d.nombre.split(' ')[0] + '. ¿Cómo se llama tu empresa?']; }, texto: 'Nombre de la empresa', campo: 'empresa', sig: function () { return 'telefono'; } },
    telefono: { bot: ['¿A qué número de WhatsApp o teléfono te contactamos? (10 dígitos)'], texto: 'Tu teléfono', tipoInput: 'tel', campo: 'telefono',
      valida: function (v) { var n = v.replace(/\D/g, ''); if (n.length > 10 && n.indexOf('52') === 0) n = n.slice(-10); return n.length === 10 ? n : null; },
      error: 'Ese número no parece de 10 dígitos. ¿Me lo escribes de nuevo?', sig: function () { return 'correo'; } },
    correo: { bot: ['¿Y un correo para mandarte la propuesta? (opcional)'], texto: 'tu@empresa.com', tipoInput: 'email', campo: 'correo', op: [['Prefiero solo WhatsApp', '']],
      valida: function (v) { return !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null; }, error: 'Ese correo no se ve completo. Escríbelo de nuevo o elige "Prefiero solo WhatsApp".',
      sig: function () { return 'cierre'; } },
    cierre: { fin: 'lead' }
  };

  var ETQ = { recibo: { a: 'Menos de $50,000', b: '$50,000 a $150,000', c: '$150,000 a $500,000', d: 'Más de $500,000', x: 'No lo sabe' },
    inmueble: { propio: 'Propio', credito: 'Lo están pagando', renta_larga: 'Rentado, contrato largo', renta_corta: 'Rentado, contrato corto', x: 'No lo sabe' },
    decide: { si: 'Decide', junto: 'Decide junto con alguien más', no: 'Lo pasa a quien decide' } };

  // Calificación sugerida, con el semáforo del playbook.
  function calificar(d) {
    if (d.tipo === 'casa') return ['ROJO', 'Es para casa (SOLART atiende empresas)'];
    if (d.inmueble === 'renta_corta') return ['ROJO', 'Renta con contrato corto'];
    var falta = [];
    if (d.recibo === 'a') falta.push('recibo menor a $50,000');
    if (d.recibo === 'x') falta.push('no sabe cuánto paga');
    if (d.inmueble === 'x') falta.push('no sabe de quién es el inmueble');
    if (d.inmueble === 'renta_larga') falta.push('falta permiso del dueño');
    if (d.decide === 'no') falta.push('no es quien decide');
    return falta.length ? ['AMARILLO', falta.join('; ')] : ['VERDE', 'Recibo alto, inmueble viable y habla quien decide'];
  }
  function sectorNombre(k) { var s = SECTORES.filter(function (x) { return x[0] === k; })[0]; return s ? s[1] : ''; }
  function resumen(d) {
    var c = calificar(d), l = [];
    l.push('Calificación sugerida: ' + c[0] + ' (' + c[1] + ')');
    if (d.tipo) l.push('Tipo: ' + (d.tipo === 'casa' ? 'Casa' : 'Empresa'));
    if (d.sector) l.push('Giro: ' + sectorNombre(d.sector));
    if (d.recibo) l.push('Paga de luz al mes: ' + ETQ.recibo[d.recibo]);
    if (d.inmueble) l.push('Inmueble: ' + ETQ.inmueble[d.inmueble]);
    if (d.decide) l.push('Decisión: ' + ETQ.decide[d.decide]);
    if (d.ciudad) l.push('Ubicación: ' + d.ciudad);
    if (d.preguntas && d.preguntas.length) l.push('Preguntó: ' + d.preguntas.join(' | '));
    return l;
  }

  // ── Interfaz ──────────────────────────────────────────────────────────
  var css = '.sb-btn{position:fixed;right:20px;bottom:20px;z-index:2147483000;background:#f2c94c;color:#0f1b2b;border:none;border-radius:40px;padding:14px 20px;font:800 15px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;cursor:pointer;box-shadow:0 8px 28px rgba(15,27,43,.3);display:flex;align-items:center;gap:8px}' +
    '.sb-caja{position:fixed;right:20px;bottom:20px;z-index:2147483001;width:380px;max-width:calc(100vw - 24px);height:600px;max-height:calc(100vh - 32px);background:#fff;border-radius:20px;box-shadow:0 18px 60px rgba(15,27,43,.35);display:none;flex-direction:column;overflow:hidden;font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#111827}' +
    '.sb-caja.on{display:flex}.sb-caja *{box-sizing:border-box}' +
    '.sb-top{background:#0f1b2b;color:#fff;padding:14px 16px;display:flex;align-items:center;gap:10px}.sb-top img{height:22px;filter:brightness(0) invert(1)}' +
    '.sb-top div{flex:1}.sb-top b{display:block;font-size:14.5px}.sb-top span{font-size:12px;color:#94a3b8}.sb-top button{background:none;border:none;color:#cbd5e1;font-size:22px;cursor:pointer;line-height:1;padding:4px}' +
    '.sb-msgs{flex:1;overflow-y:auto;padding:16px 14px;background:#f3f5f9;display:flex;flex-direction:column;gap:8px}' +
    '.sb-m{max-width:86%;padding:10px 13px;border-radius:16px;white-space:pre-wrap;word-wrap:break-word}.sb-m.b{background:#fff;border-bottom-left-radius:5px;align-self:flex-start;box-shadow:0 1px 3px rgba(15,27,43,.08)}' +
    '.sb-m.u{background:#006099;color:#fff;border-bottom-right-radius:5px;align-self:flex-end}.sb-m.n{align-self:center;background:none;color:#6b7280;font-size:12px;text-align:center;max-width:100%}' +
    '.sb-ops{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}.sb-ops button{background:#fff;border:1.5px solid #006099;color:#006099;border-radius:30px;padding:8px 13px;font:700 13.5px/1.2 inherit;font-family:inherit;cursor:pointer}.sb-ops button:hover{background:#006099;color:#fff}' +
    '.sb-cta{display:block;text-align:center;background:#25d366;color:#04240f;text-decoration:none;font-weight:800;border-radius:30px;padding:12px 16px;margin-top:4px}.sb-cta.s{background:#fff;color:#006099;border:1.5px solid #006099}' +
    '.sb-pie{border-top:1px solid #e5e7eb;padding:10px;display:flex;gap:8px;background:#fff}.sb-pie input{flex:1;border:1.5px solid #d1d5db;border-radius:24px;padding:10px 14px;font:16px inherit;font-family:inherit;outline:none;min-width:0}.sb-pie input:focus{border-color:#006099}' +
    '.sb-pie button{background:#006099;color:#fff;border:none;border-radius:50%;width:42px;height:42px;font-size:18px;cursor:pointer;flex-shrink:0}' +
    '.sb-legal{font-size:10.5px;color:#9ca3af;text-align:center;padding:0 12px 8px;background:#fff}' +
    '@media(max-width:520px){.sb-caja{right:0;bottom:0;width:100vw;max-width:100vw;height:100%;max-height:100%;border-radius:0}.sb-btn{right:14px;bottom:14px}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var btn = document.createElement('button'); btn.className = 'sb-btn'; btn.innerHTML = '💬 ¿Cuánto puedes ahorrar?';
  var caja = document.createElement('div'); caja.className = 'sb-caja'; caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-label', 'Asistente SOLART');
  caja.innerHTML = '<div class="sb-top"><img src="' + BASE + 'logo-color.png" alt=""><div><b>Asistente SOLART</b><span>Respuesta inmediata</span></div><button title="Empezar de nuevo" data-a="reset">↺</button><button title="Cerrar" data-a="cerrar">×</button></div>' +
    '<div class="sb-msgs" aria-live="polite"></div><div class="sb-pie"><input type="text" placeholder="Escribe aquí…" aria-label="Mensaje"><button aria-label="Enviar">➤</button></div>' +
    '<div class="sb-legal">Usamos tus datos solo para contactarte sobre tu solicitud.</div>';
  document.body.appendChild(btn); document.body.appendChild(caja);
  var msgs = caja.querySelector('.sb-msgs'), input = caja.querySelector('input'), enviar = caja.querySelector('.sb-pie button');

  var E = { paso: 'inicio', d: {}, hist: [], enviado: false };
  try { var g = JSON.parse(localStorage.getItem(CLAVE) || 'null'); if (g && g.hist && Date.now() - (g.t || 0) < 7 * 864e5) E = g; } catch (e) {}
  function guardar() { E.t = Date.now(); try { localStorage.setItem(CLAVE, JSON.stringify(E)); } catch (e) {} }

  function burbuja(quien, txt) { var m = document.createElement('div'); m.className = 'sb-m ' + quien; m.textContent = txt; msgs.appendChild(m); msgs.scrollTop = msgs.scrollHeight; return m; }
  function decir(quien, txt) { E.hist.push([quien, txt]); burbuja(quien, txt); }
  function quitarOps() { var o = msgs.querySelector('.sb-ops'); if (o) o.remove(); }
  function opciones(lista) {
    quitarOps(); if (!lista) return;
    var c = document.createElement('div'); c.className = 'sb-ops';
    lista.forEach(function (o) { var b = document.createElement('button'); b.textContent = o[0]; b.onclick = function () { responder(o[1], o[0]); }; c.appendChild(b); });
    msgs.appendChild(c); msgs.scrollTop = msgs.scrollHeight;
  }
  function mostrar(paso) {
    E.paso = paso; var p = PASOS[paso];
    if (p.fin) { terminar(p.fin); return; }
    var lineas = typeof p.bot === 'function' ? p.bot(E.d) : p.bot;
    lineas.forEach(function (l) { decir('b', l); });
    pintarEntrada(); guardar();
  }
  function pintarEntrada() {
    var p = PASOS[E.paso] || {};
    opciones(p.op);
    input.type = p.tipoInput || 'text';
    input.placeholder = p.texto || (p.op ? 'O escribe tu duda…' : 'Escribe aquí…');
  }
  var norm = function (s) { return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
  function buscarDuda(txt) { var n = norm(txt); for (var i = 0; i < DUDAS.length; i++) if (DUDAS[i][0].test(n)) return DUDAS[i][1]; return null; }

  function responder(valor, etiqueta) {
    var p = PASOS[E.paso]; if (!p || p.fin) return;
    quitarOps(); decir('u', etiqueta == null ? valor : etiqueta);
    if (p.valida) { var ok = p.valida(valor); if (ok === null) { decir('b', p.error); pintarEntrada(); guardar(); return; } valor = ok; }
    if (p.campo) E.d[p.campo] = valor;
    var eco = p.eco && p.eco(valor); if (eco) decir('b', eco);
    mostrar(p.sig(valor, E.d));
  }
  function textoLibre(txt) {
    txt = txt.trim(); if (!txt) return;
    var p = PASOS[E.paso];
    if (!p || p.fin) { decir('u', txt); var r0 = buscarDuda(txt); decir('b', r0 || 'Para eso lo mejor es que te atienda un asesor por WhatsApp. Usa el botón verde de arriba.'); guardar(); return; }
    if (p.texto) {                       // el paso espera texto (ciudad, nombre, teléfono…)
      var duda = /\?|¿/.test(txt) && buscarDuda(txt);
      if (duda) { decir('u', txt); (E.d.preguntas = E.d.preguntas || []).push(txt); decir('b', duda); decir('b', typeof p.bot === 'function' ? p.bot(E.d)[0] : p.bot[p.bot.length - 1]); guardar(); return; }
      responder(txt); return;
    }
    // el paso espera un botón: intentamos casar con una opción, si no, respondemos la duda y repetimos
    var n = norm(txt), op = (p.op || []).filter(function (o) { return norm(o[0]) === n || norm(o[0]).indexOf(n) === 0; })[0];
    if (op) { responder(op[1], op[0]); return; }
    decir('u', txt); (E.d.preguntas = E.d.preguntas || []).push(txt);
    var r = buscarDuda(txt);
    decir('b', r || 'Buena pregunta. Esa te la responde mejor un asesor; la dejo anotada para que te la contesten.');
    decir('b', p.libre ? '¿Algo más? O dime y vemos si tu empresa es candidata.' : (typeof p.bot === 'function' ? p.bot(E.d) : p.bot).slice(-1)[0]);
    pintarEntrada(); guardar();
  }

  function ligaWA(txt) { return 'https://wa.me/' + (WA.length === 10 ? '52' + WA : WA) + '?text=' + encodeURIComponent(txt); }
  function cta(txt, href, sec) { var a = document.createElement('a'); a.className = 'sb-cta' + (sec ? ' s' : ''); a.textContent = txt; a.href = href; a.target = '_blank'; a.rel = 'noopener'; msgs.appendChild(a); msgs.scrollTop = msgs.scrollHeight; }

  function terminar(tipo) {
    quitarOps(); input.placeholder = 'Escribe otra duda…'; input.type = 'text';
    var d = E.d;
    if (tipo === 'soporte') { if (!E.cerrado) decir('b', PASOS.cliente.bot[0]); cta('💬 Escribir a SOLART por WhatsApp', ligaWA('Hola, soy cliente de SOLART y necesito apoyo.')); E.cerrado = true; guardar(); return; }
    if (tipo === 'nada') { if (!E.cerrado) decir('b', PASOS.adios.bot[0]); E.cerrado = true; guardar(); return; }
    var c = calificar(d);
    if (!E.cerrado) {
      decir('b', '¡Listo, ' + d.nombre.split(' ')[0] + '! Ya tengo lo necesario.');
      decir('b', c[0] === 'ROJO' ? 'Un asesor revisa tu caso y te dice con honestidad si podemos ayudarte.' :
        'El siguiente paso es tu recibo de CFE: con él te decimos cuánto ahorras, cuánto cuesta y en cuánto tiempo se paga. Mándalo por WhatsApp y un asesor te atiende.');
      E.cerrado = true;
    }
    var txt = 'Hola, soy ' + d.nombre + (d.empresa ? ' de ' + d.empresa : '') + '. Platiqué con el asistente de la página y quiero mi propuesta de energía solar.\n' +
      resumen(d).slice(1).join('\n') + (d.tipo === 'casa' ? '' : '\nEn seguida les mando mi recibo de CFE.');
    cta(c[0] === 'ROJO' ? '💬 Escribir a SOLART por WhatsApp' : '💬 Mandar mi recibo por WhatsApp', ligaWA(txt));
    if (d.sector && d.tipo !== 'casa') cta('📄 Ver cómo ayudamos a tu sector', BASE + 'onepager.html?s=' + d.sector, true);
    guardar(); registrar();
  }

  // Guarda el prospecto en Bitrix una sola vez. Si Bitrix falla, el perfil ya va en el mensaje de WhatsApp.
  function registrar() {
    if (E.enviado) return;
    var d = E.d, c = calificar(d), partes = d.nombre.split(' ');
    var campos = {
      TITLE: 'WEB_' + (d.empresa || d.nombre) + '_' + c[0],
      NAME: partes[0], LAST_NAME: partes.slice(1).join(' '), COMPANY_TITLE: d.empresa || '',
      PHONE: [{ VALUE: d.telefono, VALUE_TYPE: 'WORK' }], STATUS_ID: 'NEW', SOURCE_ID: 'WEB',
      SOURCE_DESCRIPTION: 'Asistente web · ' + c[0] + ' · ' + location.hostname + location.pathname,
      COMMENTS: resumen(d).join('<br>') + '<br>Página: ' + location.href.split('#')[0] + (document.referrer ? '<br>Llegó desde: ' + document.referrer : '')
    };
    if (d.correo) campos.EMAIL = [{ VALUE: d.correo, VALUE_TYPE: 'WORK' }];
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(function (u) { if (URLP.get(u)) campos[u.toUpperCase()] = URLP.get(u); });
    window.__botSolartUltimo = campos;
    if (!WEBHOOK) { E.enviado = true; guardar(); return; }  // sin conexión al CRM: el perfil viaja por WhatsApp
    if (PRUEBA) { E.enviado = true; guardar(); burbuja('n', 'Modo prueba: no se guardó en Bitrix.\n' + campos.TITLE + '\n' + resumen(d).join('\n')); return; }
    fetch(WEBHOOK + 'crm.lead.add.json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: campos, params: { REGISTER_SONET_EVENT: 'Y' } }) })
      .then(function (r) { return r.json(); }).then(function (r) { if (r.result) { E.enviado = true; E.leadId = r.result; guardar(); } })
      .catch(function () {});
  }

  function abrir() {
    caja.classList.add('on'); btn.style.display = 'none';
    if (!msgs.children.length) {
      if (E.hist.length) { E.hist.forEach(function (h) { burbuja(h[0], h[1]); }); var p = PASOS[E.paso]; if (p && p.fin) terminar(p.fin); else pintarEntrada(); }
      else mostrar('inicio');
    }
    msgs.scrollTop = msgs.scrollHeight;
  }
  function cerrar() { caja.classList.remove('on'); btn.style.display = ''; }
  function reiniciar() { E = { paso: 'inicio', d: {}, hist: [], enviado: false }; msgs.innerHTML = ''; guardar(); mostrar('inicio'); }
  btn.onclick = abrir;
  caja.querySelector('[data-a=cerrar]').onclick = cerrar;
  caja.querySelector('[data-a=reset]').onclick = reiniciar;
  function mandar() { var t = input.value; input.value = ''; textoLibre(t); }
  enviar.onclick = mandar;
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); mandar(); } });
  window.BotSolart = { abrir: abrir, cerrar: cerrar, reiniciar: reiniciar, estado: function () { return E; }, calificar: calificar };
  if (ds.abierto === '1') abrir();
})();

/* Panel de organización · Concurso de Miniplatos UFV × 80 Grados
   Todo lo que escribe un participante se pinta siempre como texto, nunca como HTML. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const cfg = window.CONCURSO_CONFIG || {};
  const DEMO = !(cfg.supabaseUrl && cfg.supabaseAnonKey) || new URLSearchParams(location.search).has('demo');
  const sb = !DEMO && window.supabase ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  const BUCKET = cfg.bucket || 'candidaturas';

  // Crea un elemento: h('p', { class: 'x', onclick: fn }, 'texto', otroElemento)
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach((k) => { if (k != null && k !== false) el.append(k); });
    return el;
  }

  const ESTADOS = { recibida: 'Recibida', finalista: 'Finalista', ganadora: 'Ganadora', lista_espera: 'Lista de espera', descartada: 'Descartada' };
  const EN_PLAZA = ['recibida', 'finalista', 'ganadora'];
  // Rúbrica de la fase de selección (la misma que se explica en la web)
  const CRITERIOS = [
    ['viabilidad', 'Viabilidad', 'Menos es más: coste contenido y elaboración sencilla.'],
    ['creatividad', 'Creatividad', 'Idea propia, algo que sorprenda en el primer bocado.'],
    ['presentacion', 'Presentación', 'Cómo entra por los ojos: emplatado, color y la foto.'],
  ];
  const notaEval = (e) => (e.viabilidad + e.creatividad + e.presentacion) / 3;
  const fmtNota = (n) => n.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fecha = (iso) => new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  /* ==========================================================
     DATOS: base de datos real o ejemplos
     ========================================================== */
  const plateSvg = (a, b) => 'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#f7f5f1"/><circle cx="100" cy="100" r="82" fill="#fff"/><circle cx="100" cy="100" r="60" fill="#f1eee8"/><circle cx="92" cy="96" r="30" fill="${a}"/><circle cx="122" cy="118" r="16" fill="${b}"/></svg>`);

  function demoApi() {
    const ej = (n, estado, plato, resumen, grado, curso, a, b, video) => ({
      id: 'ejemplo-' + n, numero: n, estado, creado: new Date(2026, 11, n, 18, 20 + n).toISOString(),
      nombre: 'Participante', apellidos: 'de ejemplo ' + n, email: `ejemplo${n}@example.com`, telefono: '600 000 00' + n,
      grado, curso, plato, resumen,
      concepto: 'Texto de ejemplo: aquí aparece la explicación que escribe cada participante sobre la idea de su plato.',
      ingredientes: [{ n: 'Ingrediente principal', q: '120', u: 'g' }, { n: 'Aceite de oliva', q: '2', u: 'cda' }, { n: 'Sal', q: '1', u: 'pizca' }],
      elaboracion: 'Texto de ejemplo: aquí aparecen los pasos de elaboración.',
      alergenos: n % 2 ? ['Gluten', 'Huevo'] : ['Lácteos'],
      foto: plateSvg(a, b), fotos: n % 3 === 0 ? [plateSvg(b, a), plateSvg(a, a)] : [], video: video ? 'ejemplo' : null,
      notas: '',
      modalidad: n % 2 ? 'individual' : 'pareja',
      pareja: n % 2 ? null : { nombre: 'Compañera', apellidos: 'de ejemplo ' + n, email: `pareja${n}@example.com`, estudios: grado, curso },
      editado: n === 3 ? new Date(2026, 11, 13, 20, 15).toISOString() : null,
    });
    let rows = [
      ej(1, 'recibida', 'Croqueta líquida de cocido', 'El cocido del domingo, en un bocado.', 'Gastronomía', '3.º', '#c98a4b', '#ef544e', true),
      ej(2, 'recibida', 'Tartar de tomate y albahaca', 'Fresco, rojo y sin horno.', 'ADE', '2.º', '#ef544e', '#3e8e45', false),
      ej(3, 'recibida', 'Mini bao de rabo de toro', 'Guiso de siempre en pan al vapor.', 'Derecho', '4.º', '#7a4a2a', '#f3e3bd', true),
      ej(4, 'recibida', 'Gilda templada', 'La gilda, pasada por la plancha.', 'Marketing', '1.º', '#6c9a3a', '#c8362e', false),
      ej(5, 'descartada', 'Tosta de sardina ahumada', 'Mar, humo y pan de masa madre.', 'Periodismo', '2.º', '#8d939b', '#d7a163', false),
      ej(6, 'lista_espera', 'Torrija salada de queso', 'Postre de abuela convertido en miniplato.', 'Medicina', '5.º', '#e6c15a', '#fff', true),
      ...[['Ceviche de melón', '#f0a35e', '#3e8e45'], ['Taco de pulpo a la brasa', '#8c3b2e', '#f3e3bd'], ['Coca de escalivada', '#c8362e', '#6c9a3a'],
        ['Brioche de calamar', '#e6c15a', '#1b1b1b'], ['Arroz meloso de setas', '#9a7448', '#f1eee8'], ['Cremoso de chocolate y aceite', '#4a2a1a', '#c9b03b'],
        ['Steak tartar en hoja de shiso', '#a8322d', '#3e8e45'], ['Flan de queso de cabra', '#f3d27a', '#7a4a2a']]
        .map(([plato, a, b], i) => ej(7 + i, 'recibida', plato, 'Plato de ejemplo.', ['ADE', 'Derecho', 'Gastronomía', 'Biotecnología'][i % 4], `${1 + (i % 4)}.º`, a, b, i % 3 === 0)),
    ];
    const YO = 'modo demostración';
    let evals = [
      [1, 'jurado@80grados.es', 8, 9, 8, 'Muy buena idea, fácil de servir.'], [1, YO, 7, 9, 9, ''],
      [2, 'jurado@80grados.es', 9, 6, 7, ''], [3, 'jurado@80grados.es', 6, 8, 9, 'El bao encarece el plato.'],
      [4, 'jurado@80grados.es', 9, 7, 6, ''],
      [7, 'jurado@80grados.es', 8, 8, 7, ''], [8, 'jurado@80grados.es', 6, 7, 6, ''], [9, 'jurado@80grados.es', 9, 8, 8, 'Muy viable.'],
      [10, 'jurado@80grados.es', 5, 6, 7, ''], [11, 'jurado@80grados.es', 7, 6, 5, ''], [12, 'jurado@80grados.es', 6, 9, 8, ''],
      [13, 'jurado@80grados.es', 4, 8, 9, 'Caro de hacer.'],
    ].map(([n, evaluador, viabilidad, creatividad, presentacion, comentario]) => ({ candidatura_id: 'ejemplo-' + n, evaluador, viabilidad, creatividad, presentacion, comentario, actualizado: new Date().toISOString() }));
    // Mismo cálculo que recalcular_finalistas() en la base de datos
    function recalc() {
      const max = 8;
      const nota = (id) => { const es = evals.filter((e) => e.candidatura_id === id); return es.length ? es.reduce((a, e) => a + notaEval(e), 0) / es.length : null; };
      const eleg = rows.filter((r) => EN_PLAZA.includes(r.estado));
      const fijos = eleg.filter((r) => r.estado === 'ganadora' || r.fijado === 'dentro').map((r) => r.id);
      const auto = eleg.filter((r) => r.estado !== 'ganadora' && !r.fijado && nota(r.id) != null)
        .sort((a, b) => nota(b.id) - nota(a.id) || a.numero - b.numero).slice(0, Math.max(0, max - fijos.length)).map((r) => r.id);
      const dentro = new Set([...fijos, ...auto]);
      rows = rows.map((r) => (r.estado === 'recibida' || r.estado === 'finalista' ? { ...r, estado: dentro.has(r.id) ? 'finalista' : 'recibida' } : r));
    }
    recalc();
    return {
      demo: true,
      async session() { return { email: YO }; },
      async admins() { return [{ email: 'jurado@80grados.es', nombre: 'Jurado de ejemplo' }, { email: YO, nombre: 'Tú (demostración)' }]; },
      async login() { return {}; },
      async logout() {},
      async settings() { return { max_plazas: 80, max_finalistas: 8 }; },
      async list() { return rows; },
      async emails() { return [{ candidatura_id: 'ejemplo-1', tipo: 'confirmacion', asunto: 'Hemos recibido tu plato', estado: 'enviado', creado: rows[0].creado }]; },
      async update(id, patch) { rows = rows.map((r) => (r.id === id ? { ...r, ...patch } : r)); recalc(); return rows.find((r) => r.id === id); },
      async updateMany(ids, patch) { rows = rows.map((r) => (ids.includes(r.id) ? { ...r, ...patch } : r)); recalc(); },
      async evals() { return evals; },
      async saveEval(e) { evals = [...evals.filter((x) => !(x.candidatura_id === e.candidatura_id && x.evaluador === YO)), { ...e, evaluador: YO, actualizado: new Date().toISOString() }]; recalc(); },
      async deleteEval(id) { evals = evals.filter((x) => !(x.candidatura_id === id && x.evaluador === YO)); recalc(); },
      async urls(paths) { return Object.fromEntries(paths.map((p) => [p, p])); },
      async send() { return { demo: true }; },
    };
  }

  function liveApi() {
    const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    return {
      demo: false,
      async session() {
        const { data } = await sb.auth.getSession();
        if (!data.session) return null;
        const ok = must(await sb.rpc('es_admin'));
        if (!ok) { await sb.auth.signOut(); throw new Error('SIN_ACCESO'); }
        return { email: data.session.user.email };
      },
      async login(email, password) {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw new Error('CREDENCIALES');
      },
      async logout() { await sb.auth.signOut(); },
      // Nombre con el que sale cada organizador (columna  nombre  de la tabla admins)
      async admins() { const { data } = await sb.from('admins').select('*'); return data || []; },
      async settings() { return must(await sb.from('ajustes').select('*').eq('id', 1).single()); },
      async list() { return must(await sb.from('candidaturas').select('*').order('numero', { ascending: true })); },
      async emails() { return must(await sb.from('emails').select('*').order('creado', { ascending: false })); },
      async update(id, patch) { return must(await sb.from('candidaturas').update(patch).eq('id', id).select().single()); },
      async updateMany(ids, patch) { must(await sb.from('candidaturas').update(patch).in('id', ids)); },
      async evals() { return must(await sb.from('evaluaciones').select('*')); },
      // Cada organizador solo puede escribir su propia evaluación (lo comprueba la base de datos)
      async saveEval(e) {
        must(await sb.from('evaluaciones').upsert({ ...e, evaluador: state.me, actualizado: new Date().toISOString() }, { onConflict: 'candidatura_id,evaluador' }));
      },
      async deleteEval(id) { must(await sb.from('evaluaciones').delete().eq('candidatura_id', id).eq('evaluador', state.me)); },
      // Los archivos son privados: se piden enlaces temporales (1 hora)
      async urls(paths) {
        if (!paths.length) return {};
        const data = must(await sb.storage.from(BUCKET).createSignedUrls(paths, 3600));
        return Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
      },
      async send(body) {
        const { data, error } = await sb.functions.invoke('enviar-email', { body });
        if (error) throw new Error('EMAIL_NO_DISPONIBLE');
        return data;
      },
    };
  }

  if (!DEMO && !sb) {
    document.body.append(h('p', { class: 'empty' }, 'No se ha podido cargar la conexión con la base de datos. Recarga la página.'));
    return;
  }
  const api = DEMO ? demoApi() : liveApi();

  /* ==========================================================
     ESTADO Y ARRANQUE
     ========================================================== */
  const state = { rows: [], emails: [], evals: [], me: '', names: {}, navIds: [], visible: [], settings: { max_plazas: 80, max_finalistas: 8 }, urls: {}, filter: 'activas', sort: 'numero', q: '', open: null };

  const toastEl = $('#toast');
  let toastTimer = 0;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3600);
  }

  async function boot() {
    let me = null;
    try { me = await api.session(); }
    catch (e) { showLogin(e.message === 'SIN_ACCESO' ? 'Esta cuenta no tiene acceso al panel.' : ''); return; }
    if (!me) { showLogin(''); return; }
    $('#login').hidden = true; $('#app').hidden = false;
    state.me = String(me.email || '').toLowerCase();
    try { (await api.admins()).forEach((a) => { if (a.nombre) state.names[String(a.email).toLowerCase()] = a.nombre; }); } catch { /* sin nombres: se ve el email */ }
    $('#who').textContent = state.names[state.me] || me.email;
    $('#demoBanner').hidden = !api.demo;
    await reload();
  }

  function showLogin(msg) {
    $('#app').hidden = true; $('#login').hidden = false;
    const err = $('#loginError'); err.textContent = msg; err.hidden = !msg;
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#loginBtn'); btn.disabled = true;
    try { await api.login($('#loginEmail').value.trim(), $('#loginPass').value); $('#loginPass').value = ''; await boot(); }
    catch { showLogin('Email o contraseña incorrectos.'); }
    finally { btn.disabled = false; }
  });
  $('#logout').addEventListener('click', async () => { await api.logout(); if (api.demo) toast('En modo demostración no hay sesión que cerrar.'); else showLogin(''); });

  async function reload() {
    try {
      const [rows, emails, settings, evals] = await Promise.all([api.list(), api.emails(), api.settings(), api.evals()]);
      state.rows = rows; state.emails = emails; state.settings = settings; state.evals = evals;
      calcNotas();
      state.urls = { ...state.urls, ...(await api.urls(rows.map((r) => r.foto).filter((p) => !state.urls[p]))) };
      render();
      if (state.open) openDetail(state.open, true);
    } catch {
      $('#list').replaceChildren();
      const empty = $('#empty'); empty.textContent = 'No se han podido cargar las candidaturas. Recarga la página.'; empty.hidden = false;
    }
  }

  /* ==========================================================
     NOTAS Y PUESTOS
     ========================================================== */
  // r._nota (media de todos los evaluadores), r._evals, r._mia, r._puesto (entre las que tienen plaza)
  function calcNotas() {
    state.rows.forEach((r) => {
      const es = state.evals.filter((e) => e.candidatura_id === r.id);
      r._evals = es;
      r._nota = es.length ? es.reduce((a, e) => a + notaEval(e), 0) / es.length : null;
      r._mia = es.find((e) => e.evaluador === state.me) || null;
      r._puesto = null;
    });
    state.rows.filter((r) => EN_PLAZA.includes(r.estado) && r._nota != null)
      .sort((a, b) => b._nota - a._nota || a.numero - b.numero)
      .forEach((r, i) => { r._puesto = i + 1; });
  }

  /* ==========================================================
     LISTA
     ========================================================== */
  const FILTERS = [
    ['activas', 'Activas', (r) => EN_PLAZA.includes(r.estado)],
    ['por_evaluar', 'Sin tu nota', (r) => EN_PLAZA.includes(r.estado) && !r._mia],
    ['finalista', 'Finalistas', (r) => r.estado === 'finalista' || r.estado === 'ganadora'],
    ['lista_espera', 'Lista de espera', (r) => r.estado === 'lista_espera'],
    ['descartada', 'Descartadas', (r) => r.estado === 'descartada'],
    ['todas', 'Todas', () => true],
  ];
  const count = (fn) => state.rows.filter(fn).length;
  const finalistas = () => count((r) => r.estado === 'finalista' || r.estado === 'ganadora');
  const enPlaza = () => count((r) => EN_PLAZA.includes(r.estado));

  function matches(r) {
    if (!state.q) return true;
    const pa = r.pareja || {};
    const hay = [r.plato, r.nombre, r.apellidos, r.email, r.grado, r.resumen, String(r.numero), pa.nombre, pa.apellidos, pa.email, r.modalidad === 'pareja' ? 'pareja' : 'individual'].join(' ').toLowerCase();
    return state.q.split(/\s+/).every((w) => hay.includes(w));
  }

  function render() {
    const stat = (id, n, of) => $(id).replaceChildren(String(n), ...(of != null ? [h('small', null, ' / ' + of)] : []));
    stat('#stPlazas', enPlaza(), state.settings.max_plazas);
    stat('#stFinal', finalistas(), state.settings.max_finalistas);
    stat('#stEspera', count((r) => r.estado === 'lista_espera'));
    const faltan = count((r) => EN_PLAZA.includes(r.estado) && !r._mia);
    stat('#stMine', faltan);
    $('#stMineL').textContent = faltan === 1 ? 'te falta por puntuar' : faltan ? 'te faltan por puntuar' : 'has puntuado todos';

    $('#filters').replaceChildren(...FILTERS.map(([key, label, fn]) => h('button', {
      class: 'fchip', type: 'button', 'aria-pressed': String(state.filter === key),
      onclick: () => { state.filter = key; render(); },
    }, label, h('b', null, String(count(fn))))));

    const fn = FILTERS.find((f) => f[0] === state.filter)[2];
    const rows = state.rows.filter((r) => fn(r) && matches(r));
    if (state.sort === 'nota') rows.sort((a, b) => (b._nota ?? -1) - (a._nota ?? -1) || a.numero - b.numero);
    const pendientes = state.rows.filter((r) => r.estado === 'finalista' && !r.fijado).length;
    const fixBtn = $('#fixBtn');
    fixBtn.hidden = !pendientes;
    if (!fixBtn.dataset.armed) fixBtn.textContent = `Fijar los ${pendientes} finalistas`;
    state.visible = rows.map((r) => r.id);
    $('#list').replaceChildren(...rows.map(rowEl));
    const empty = $('#empty');
    empty.hidden = rows.length > 0;
    empty.textContent = state.rows.length ? 'Ninguna candidatura coincide con la búsqueda o el filtro.' : 'Todavía no ha llegado ninguna candidatura. Aparecerán aquí en cuanto alguien envíe su plato.';
  }

  const quienes = (r) => r.modalidad === 'pareja' && r.pareja
    ? `${r.nombre} ${r.apellidos} y ${r.pareja.nombre} ${r.pareja.apellidos}`
    : `${r.nombre} ${r.apellidos}`;

  function rowEl(r) {
    const isFinal = r.estado === 'finalista' || r.estado === 'ganadora';
    return h('article', { class: 'row' },
      h('button', { class: 'row__main', type: 'button', onclick: () => { state.navIds = [...state.visible]; openDetail(r.id); } },
        h('img', { class: 'row__thumb', src: state.urls[r.foto] || '', alt: '', loading: 'lazy' }),
        h('span', { class: 'row__num' }, 'n.º ' + r.numero),
        h('span', { class: 'row__dish' }, h('strong', null, h('em', { class: 'row__n' }, `n.º ${r.numero} · `), r.plato), h('span', null, quienes(r))),
        h('span', { class: 'row__who' }, r.grado, h('span', null, r.curso + ' · ' + fecha(r.creado))),
        h('span', { class: 'row__score' + (r._nota == null ? ' is-empty' : '') },
          r._nota == null ? '–' : fmtNota(r._nota),
          h('small', null, r._nota == null ? 'sin nota' : `${r._evals.length} ${r._evals.length === 1 ? 'nota' : 'notas'}${r._mia ? '' : ' · falta la tuya'}`)),
        h('span', { class: 'row__tags' },
          r.modalidad === 'pareja' && h('span', { class: 'pill pill--pareja' }, 'Pareja'),
          r.video && h('span', { class: 'pill pill--video' }, 'Vídeo'),
          r.estado !== 'recibida' && h('span', { class: 'pill pill--' + r.estado }, ESTADOS[r.estado]),
          r.fijado === 'dentro' && EN_PLAZA.includes(r.estado) && h('span', { class: 'pill pill--fijado', title: 'Finalista elegido a mano' }, 'A mano'),
          r.fijado === 'fuera' && EN_PLAZA.includes(r.estado) && h('span', { class: 'pill pill--fuera', title: 'Quitado de la final a mano' }, 'Fuera'))),
      h('button', {
        class: 'row__star', type: 'button', 'aria-pressed': String(isFinal),
        'aria-label': isFinal ? `Quitar «${r.plato}» de finalistas` : `Hacer finalista «${r.plato}»`,
        title: isFinal ? 'Quitar de finalistas' : 'Hacer finalista',
        disabled: !EN_PLAZA.includes(r.estado) || r.estado === 'ganadora',
        onclick: () => (isFinal ? setFijado(r, 'fuera') : setFijado(r, 'dentro')),
      }, isFinal ? '★' : '☆'));
  }

  $('#search').addEventListener('input', (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
  $('#sort').addEventListener('change', (e) => { state.sort = e.target.value; render(); });

  /* ==========================================================
     CAMBIOS DE ESTADO
     ========================================================== */
  // Cualquier cambio vuelve a leer la lista: la base de datos recalcula sola los finalistas
  const finalIds = () => new Set(state.rows.filter((x) => x.estado === 'finalista' || x.estado === 'ganadora').map((x) => x.id));
  function cambios(antes) {
    const despues = finalIds();
    const entran = state.rows.filter((x) => despues.has(x.id) && !antes.has(x.id)).map((x) => `«${x.plato}»`);
    const salen = state.rows.filter((x) => antes.has(x.id) && !despues.has(x.id)).map((x) => `«${x.plato}»`);
    return [entran.length && `Entra en la final: ${entran.join(', ')}.`, salen.length && `Sale de la final: ${salen.join(', ')}.`].filter(Boolean).join(' ');
  }
  async function guardar(fn, msg) {
    const antes = finalIds();
    try { await fn(); } catch { toast('No se ha podido guardar el cambio.'); return false; }
    await reload();
    toast([msg, cambios(antes)].filter(Boolean).join(' '));
    return true;
  }
  const setEstado = (r, estado, msg) => guardar(() => api.update(r.id, { estado }), msg);

  // fijado: 'dentro' (finalista sí o sí), 'fuera' (nunca) o null (según la nota)
  function setFijado(r, fijado) {
    const fijos = state.rows.filter((x) => x.id !== r.id && ((x.fijado === 'dentro' && EN_PLAZA.includes(x.estado)) || x.estado === 'ganadora')).length;
    if (fijado === 'dentro' && fijos >= state.settings.max_finalistas) {
      return toast(`Ya hay ${state.settings.max_finalistas} finalistas elegidos a mano. Quita uno antes de añadir otro.`);
    }
    const msg = fijado === 'dentro' ? 'Elegido a mano como finalista.' : fijado === 'fuera' ? 'Quitado de la final a mano.' : 'Vuelve a contar solo su nota.';
    return guardar(() => api.update(r.id, { fijado }), msg);
  }

  // Deja fijos los finalistas actuales para que nuevas notas ya no los cambien
  const fixBtn = $('#fixBtn');
  fixBtn.addEventListener('click', () => {
    const ids = state.rows.filter((r) => r.estado === 'finalista' && !r.fijado).map((r) => r.id);
    if (!ids.length) return;
    if (!fixBtn.dataset.armed) {
      fixBtn.dataset.armed = '1'; fixBtn.textContent = '¿Seguro? Pulsa otra vez';
      setTimeout(() => { delete fixBtn.dataset.armed; render(); }, 4000);
      return;
    }
    delete fixBtn.dataset.armed;
    guardar(() => api.updateMany(ids, { fijado: 'dentro' }), `Fijados ${ids.length} finalistas: las notas nuevas ya no los cambian.`);
  });

  /* ==========================================================
     FICHA
     ========================================================== */
  const drawer = $('#drawer');
  let lastFocus = null;
  const closeAll = () => {
    const wasOpen = !drawer.hidden || !$('#mailer').hidden;
    drawer.hidden = true; $('#mailer').hidden = true; state.open = null;
    document.documentElement.classList.remove('has-modal');
    if (wasOpen && lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  };
  document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeAll(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return closeAll();
    // Flechas ← → para pasar de plato con la ficha abierta (no mientras se escribe o se elige una nota)
    if (drawer.hidden || !['ArrowLeft', 'ArrowRight'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest('input, textarea, select')) return;
    const otro = vecino(state.open, e.key === 'ArrowLeft' ? -1 : 1);
    if (otro) { e.preventDefault(); openDetail(otro); }
  });

  // Anterior / siguiente dentro de la lista que se estaba viendo al abrir la ficha
  function vecino(id, paso) {
    const ids = state.navIds.filter((x) => x === id || state.rows.some((r) => r.id === x));
    const i = ids.indexOf(id);
    return i < 0 ? null : ids[i + paso] || null;
  }
  function navBtns(id) {
    const ids = state.navIds.filter((x) => x === id || state.rows.some((r) => r.id === x));
    const i = ids.indexOf(id);
    if (i < 0 || ids.length < 2) return null;
    const btn = (paso, label, txt) => {
      const otro = vecino(id, paso);
      return h('button', { class: 'icon-btn d-nav__btn', type: 'button', 'aria-label': label, title: `${label} (tecla ${paso < 0 ? '←' : '→'})`, disabled: !otro, onclick: async () => {
        if (!otro) return;
        await openDetail(otro);
        const b = $(`.d-nav__btn[aria-label="${label}"]`, drawer);
        (b && !b.disabled ? b : $('.d-head .icon-btn[data-close]', drawer)).focus({ preventScroll: true });
      } }, txt);
    };
    return h('div', { class: 'd-nav' }, btn(-1, 'Plato anterior', '‹'), h('span', null, `${i + 1} de ${ids.length}`), btn(1, 'Plato siguiente', '›'));
  }

  async function openDetail(id, keepScroll) {
    const r = state.rows.find((x) => x.id === id);
    if (!r) return;
    state.open = id;
    const paths = [r.foto, ...(r.fotos || []), r.video].filter((p) => p && !state.urls[p]);
    if (paths.length) { try { Object.assign(state.urls, await api.urls(paths)); } catch { /* se pinta sin archivos */ } }
    if (state.open !== id) return;

    const sec = (title, ...kids) => h('section', { class: 'd-sec' }, title && h('h3', null, title), ...kids);
    const mails = state.emails.filter((m) => m.candidatura_id === r.id);
    const isFinal = r.estado === 'finalista';
    let confirmDiscard = false;

    const discardBtn = h('button', { class: 'btn btn--sm btn--danger', type: 'button', onclick: () => {
      if (!confirmDiscard) { confirmDiscard = true; discardBtn.textContent = '¿Seguro? Pulsa otra vez para descartar'; return; }
      setEstado(r, 'descartada', 'Candidatura descartada. Su plaza queda libre.');
    } }, 'Descartar');

    const actions = [];
    if (r.estado === 'recibida' || isFinal) actions.push(h('button', { class: 'btn btn--sm ' + (isFinal ? 'btn--ghost' : 'btn--primary'), type: 'button', onclick: () => setFijado(r, isFinal ? 'fuera' : 'dentro') }, isFinal ? 'Quitar de finalistas' : 'Hacer finalista'));
    if (r.fijado && EN_PLAZA.includes(r.estado) && r.estado !== 'ganadora') actions.push(h('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => setFijado(r, null) }, 'Volver a automático'));
    if (isFinal && !state.rows.some((x) => x.estado === 'ganadora')) actions.push(h('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => setEstado(r, 'ganadora', 'Marcada como ganadora.') }, 'Marcar como ganadora'));
    if (r.estado === 'ganadora') actions.push(h('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => setEstado(r, 'finalista', 'Vuelve a finalista.') }, 'Quitar ganadora'));
    if (r.estado === 'lista_espera' || r.estado === 'descartada') {
      const hayPlaza = enPlaza() < state.settings.max_plazas;
      actions.push(h('button', { class: 'btn btn--sm btn--primary', type: 'button', onclick: () => (hayPlaza
        ? setEstado(r, 'recibida', 'Candidatura con plaza.')
        : (r.estado === 'descartada' ? setEstado(r, 'lista_espera', 'No quedan plazas: pasa a lista de espera.') : toast('No quedan plazas libres.'))) },
      r.estado === 'descartada' ? 'Recuperar' : 'Dar plaza'));
    }
    if (r.estado !== 'descartada') actions.push(discardBtn);

    // Situación respecto a la final
    const max = state.settings.max_finalistas;
    const situacion = !EN_PLAZA.includes(r.estado) ? null
      : r.estado === 'ganadora' ? 'Ganadora del concurso.'
      : r.fijado === 'dentro' ? 'Finalista elegido a mano: entra en la final tenga la nota que tenga.'
      : r.fijado === 'fuera' ? 'Quitado de la final a mano: no entra aunque tenga buena nota.'
      : isFinal ? `Finalista automático: es el n.º ${r._puesto} por nota. Entran los ${max} mejores.`
      : r._nota != null ? `Puesto ${r._puesto} por nota. Entran los ${max} mejores.`
      : 'Todavía no tiene nota. Cuando la tenga, entra en el cálculo de finalistas.';

    const notes = h('textarea', { id: 'dNotes', placeholder: 'Escribe aquí lo que quieras recordar de este plato.' });
    notes.value = r.notas || '';
    notes.addEventListener('change', async () => {
      try { const u = await api.update(r.id, { notas: notes.value }); state.rows = state.rows.map((x) => (x.id === r.id ? u : x)); toast('Notas guardadas.'); }
      catch { toast('No se han podido guardar las notas.'); }
    });

    const nEv = r._evals.length;
    const persona = r.modalidad === 'pareja' && r.pareja;
    // Dos columnas en pantallas anchas: a la izquierda el plato, a la derecha la nota y la evaluación
    const main = [
      sec(null, h('div', { class: 'd-gallery' }, ...[r.foto, ...(r.fotos || [])].map((p, i) => h('a', { href: state.urls[p] || '#', target: '_blank', rel: 'noopener', title: 'Abrir la foto en grande' }, h('img', { src: state.urls[p] || '', alt: i ? `Foto ${i + 1} del plato` : 'Foto principal del plato' }))))),
      r.video && sec('Vídeo', api.demo ? h('p', { class: 'hint' }, 'En el panel real aquí se reproduce el vídeo del participante.') : h('video', { src: state.urls[r.video] || '', controls: true, preload: 'metadata' })),
      sec(null, h('p', { class: 'd-lead' }, r.resumen)),
      sec('La idea', h('p', null, r.concepto)),
      sec('Ingredientes', (r.ingredientes || []).length
        ? h('table', { class: 'd-ings' }, h('tbody', null, ...r.ingredientes.map((i) => h('tr', null, h('td', null, i.n), h('td', null, `${i.q || ''} ${i.u || ''}`.trim())))))
        : h('p', { class: 'hint' }, 'No ha indicado ingredientes.')),
      sec('Elaboración', h('p', null, r.elaboracion)),
      sec('Alérgenos', (r.alergenos || []).length ? h('div', { class: 'd-chips' }, ...r.alergenos.map((a) => h('span', { class: 'pill' }, a))) : h('p', { class: 'hint' }, 'No ha marcado ninguno.')),
      sec(persona ? 'Participante que inscribe' : 'Participante', h('dl', { class: 'd-facts' },
        h('dt', null, 'Modalidad'), h('dd', null, persona ? 'En pareja' : 'Individual'),
        h('dt', null, 'Nombre'), h('dd', null, `${r.nombre} ${r.apellidos}`),
        h('dt', null, 'Email'), h('dd', null, r.email),
        h('dt', null, 'Teléfono'), h('dd', null, r.telefono),
        h('dt', null, 'Estudios'), h('dd', null, `${r.grado} · ${r.curso}`))),
      persona && sec('Su pareja', h('dl', { class: 'd-facts' },
        h('dt', null, 'Nombre'), h('dd', null, `${r.pareja.nombre} ${r.pareja.apellidos}`),
        h('dt', null, 'Email'), h('dd', null, r.pareja.email),
        h('dt', null, 'Estudios'), h('dd', null, [r.pareja.estudios || r.pareja.grupo, r.pareja.curso].filter(Boolean).join(' · ')))),
    ];
    const side = [
      sec(null,
        h('div', { class: 'd-score' },
          h('strong', null, r._nota == null ? '–' : fmtNota(r._nota)),
          h('span', null, r._nota == null ? 'Sin nota todavía' : `Nota media de ${nEv} ${nEv === 1 ? 'organizador' : 'organizadores'}`),
          situacion && h('p', null, situacion)),
        actions.length > 0 && h('div', { class: 'd-actions' }, ...actions)),
      EN_PLAZA.includes(r.estado) && evalSection(r),
      h('section', { class: 'd-sec d-notes' }, h('h3', null, h('label', { for: 'dNotes' }, 'Notas internas')), notes, h('p', { class: 'hint' }, 'Solo las ven los organizadores. Se guardan solas al salir del cuadro.')),
      sec('Emails enviados', mails.length
        ? h('ul', { class: 'd-mails' }, ...mails.map((m) => h('li', null, h('span', null, m.asunto || m.tipo), h('span', { class: m.estado === 'enviado' ? '' : 'bad' }, `${m.estado === 'enviado' ? 'Enviado' : 'Error'} · ${fecha(m.creado)}`))))
        : h('p', { class: 'hint' }, persona ? 'Todavía no se les ha enviado ningún email.' : 'Todavía no se le ha enviado ningún email.')),
    ];

    $('#drawerBody').replaceChildren(
      h('header', { class: 'd-head' },
        h('div', null,
          h('h2', { id: 'dTitle' }, r.plato),
          h('p', null, h('span', { class: 'pill pill--' + r.estado }, ESTADOS[r.estado]), `n.º ${r.numero} · ${fecha(r.creado)}`, persona && h('span', { class: 'pill pill--pareja' }, 'Pareja'),
            r.editado && h('span', { class: 'd-edited' }, `Cambiada por el participante el ${fecha(r.editado)}`))),
        navBtns(r.id),
        h('button', { class: 'icon-btn', type: 'button', 'data-close': true, 'aria-label': 'Cerrar' }, '×')),
      // h() ya descarta los huecos (null/false); replaceChildren los pintaría como texto
      h('div', { class: 'd-grid' }, h('div', { class: 'd-main' }, ...main), h('div', { class: 'd-side' }, ...side)),
    );
    if (drawer.hidden) {
      lastFocus = document.activeElement;
      drawer.hidden = false;
      document.documentElement.classList.add('has-modal');
      $('.d-head .icon-btn[data-close]', drawer).focus({ preventScroll: true });
    }
    if (!keepScroll) $('.drawer__panel', drawer).scrollTop = 0;
  }

  /* ==========================================================
     EVALUACIÓN (rúbrica de selección, del 1 al 10)
     ========================================================== */
  function evalSection(r) {
    const mia = r._mia || {};
    const vals = Object.fromEntries(CRITERIOS.map(([k]) => [k, mia[k] || null]));
    const media = h('strong', { class: 'ev-total__n' });
    const saveBtn = h('button', { class: 'btn btn--primary btn--sm', type: 'button' }, r._mia ? 'Guardar cambios' : 'Guardar mi nota');
    const comment = h('textarea', { id: 'evComment', rows: 2, placeholder: 'Opcional. Lo ven el resto de organizadores.' });
    comment.value = mia.comentario || '';
    const pinta = () => {
      const ok = CRITERIOS.every(([k]) => vals[k]);
      media.textContent = ok ? fmtNota((vals.viabilidad + vals.creatividad + vals.presentacion) / 3) : '–';
      saveBtn.disabled = !ok;
    };
    const escalas = CRITERIOS.map(([k, label, desc]) => h('fieldset', { class: 'ev-crit' },
      h('legend', null, h('strong', null, label), h('span', null, desc)),
      h('div', { class: 'ev-scale' }, ...Array.from({ length: 10 }, (_, i) => {
        const n = i + 1;
        const input = h('input', { type: 'radio', name: 'ev_' + k, value: String(n), 'aria-label': `${label}: ${n}`, checked: vals[k] === n });
        input.addEventListener('change', () => { vals[k] = n; pinta(); });
        return h('label', null, input, h('span', null, String(n)));
      }))));
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      const ok = await guardar(() => api.saveEval({ candidatura_id: r.id, ...vals, comentario: comment.value.trim() }), 'Nota guardada.');
      if (!ok) saveBtn.disabled = false;
    });
    const borrar = r._mia && h('button', { class: 'link-btn', type: 'button', onclick: () => guardar(() => api.deleteEval(r.id), 'Tu nota se ha borrado.') }, 'Borrar mi nota');
    pinta();

    const otras = r._evals.filter((e) => e.evaluador !== state.me);
    return h('section', { class: 'd-sec d-eval' },
      h('h3', null, r._mia ? 'Tu evaluación' : 'Evalúa este plato'),
      h('p', { class: 'hint' }, 'Del 1 (muy flojo) al 10 (excelente). La nota es la media de los tres criterios, que pesan lo mismo.'),
      r._mia && r.editado && new Date(r.editado) > new Date(r._mia.actualizado) && h('p', { class: 'warn' }, 'El participante ha cambiado su candidatura después de tu nota. Revísala por si quieres cambiarla.'),
      ...escalas,
      h('div', { class: 'field' }, h('label', { for: 'evComment' }, 'Comentario'), comment),
      h('div', { class: 'ev-total' }, h('span', null, 'Tu nota'), media, h('div', { class: 'ev-total__act' }, borrar, saveBtn)),
      otras.length > 0 && h('div', { class: 'ev-others' },
        h('h3', null, 'Notas del resto de organizadores'),
        h('ul', null, ...otras.map((e) => h('li', null,
          h('div', null, h('strong', null, state.names[String(e.evaluador).toLowerCase()] || e.evaluador), h('span', null, CRITERIOS.map(([k, label]) => `${label} ${e[k]}`).join(' · '))),
          h('b', null, fmtNota(notaEval(e))),
          e.comentario && h('p', null, e.comentario))))));
  }

  /* ==========================================================
     EXPORTAR
     ========================================================== */
  $('#exportBtn').addEventListener('click', () => {
    const cols = ['numero', 'estado', 'nota', 'evaluaciones', 'eleccion_final', 'creado', 'modalidad', 'nombre', 'apellidos', 'email', 'telefono', 'grado', 'curso',
      'pareja_nombre', 'pareja_apellidos', 'pareja_email', 'pareja_estudios', 'pareja_curso', 'editado', 'plato', 'resumen', 'concepto', 'ingredientes', 'elaboracion', 'alergenos', 'video', 'notas'];
    const cell = (r, c) => {
      let v = c.startsWith('pareja_') ? (r.pareja || {})[c.slice(7)] : r[c];
      if (c === 'pareja_estudios') v = (r.pareja || {}).estudios || (r.pareja || {}).grupo;
      else if (c === 'editado') v = v ? fecha(v) : '';
      if (c === 'ingredientes') v = (v || []).map((i) => `${i.n} (${`${i.q || ''} ${i.u || ''}`.trim()})`).join('; ');
      else if (c === 'alergenos') v = (v || []).join('; ');
      else if (c === 'video') v = v ? 'sí' : 'no';
      else if (c === 'estado') v = ESTADOS[v] || v;
      else if (c === 'nota') v = r._nota == null ? '' : fmtNota(r._nota);
      else if (c === 'evaluaciones') v = r._evals.length;
      else if (c === 'eleccion_final') v = r.fijado === 'dentro' ? 'a mano: dentro' : r.fijado === 'fuera' ? 'a mano: fuera' : 'automática';
      v = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(v)) v = "'" + v; // evita que Excel lo interprete como fórmula
      return '"' + v.replace(/"/g, '""') + '"';
    };
    const csv = '﻿' + [cols.join(';'), ...state.rows.map((r) => cols.map((c) => cell(r, c)).join(';'))].join('\r\n');
    const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: 'candidaturas-concurso-miniplatos.csv' });
    document.body.append(a); a.click(); a.remove();
    toast(`Exportadas ${state.rows.length} candidaturas.`);
  });

  /* ==========================================================
     EMAILS
     ========================================================== */
  const AUDIENCES = [
    ['finalistas', 'Finalistas', (r) => r.estado === 'finalista' || r.estado === 'ganadora'],
    ['no_finalistas', 'Con plaza que no son finalistas', (r) => r.estado === 'recibida'],
    ['espera', 'Lista de espera', (r) => r.estado === 'lista_espera'],
    ['activas', 'Todas las candidaturas con plaza', (r) => EN_PLAZA.includes(r.estado)],
  ];
  const TEMPLATES = {
    finalistas: ['Tu plato es finalista del Concurso de Miniplatos UFV',
      'Hola {{nombre}}:\n\nEl jurado de 80 Grados ha elegido «{{plato}}» como uno de los 8 miniplatos finalistas.\n\nLa final en directo será el martes 2 de febrero de 11:30 a 13:30 aproximadamente, en las cocinas centrales de 80 Grados: [DIRECCIÓN]. Cocinarás y emplatarás tu miniplato delante del jurado. 80 Grados pone las herramientas de cocina y la vajilla; los ingredientes los traes tú. Puedes traer hechas algunas elaboraciones, como una salsa, pero el grueso del plato se cocina en directo.\n\nConfírmanos tu asistencia respondiendo a este email.\n\nEnhorabuena,\nInvesting UFV × 80 Grados'],
    no_finalistas: ['Gracias por participar en el Concurso de Miniplatos UFV',
      'Hola {{nombre}}:\n\nGracias por presentar «{{plato}}». Esta vez no ha sido seleccionado entre los 8 finalistas, pero el jurado ha valorado cada propuesta.\n\nLa final se emitirá en directo por Instagram el martes 2 de febrero a las 11:30. ¡No te la pierdas!\n\nInvesting UFV × 80 Grados'],
    espera: ['Tu plato sigue en lista de espera', 'Hola {{nombre}}:\n\n«{{plato}}» sigue en lista de espera. Te avisaremos si queda una plaza libre.\n\nInvesting UFV × 80 Grados'],
    activas: ['Concurso de Miniplatos UFV', 'Hola {{nombre}}:\n\n[MENSAJE]\n\nInvesting UFV × 80 Grados'],
  };
  const mailer = $('#mailer');
  const mAudience = $('#mAudience'), mSubject = $('#mSubject'), mBody = $('#mBody'), mSend = $('#mSend'), mError = $('#mError');
  AUDIENCES.forEach(([k, label]) => mAudience.add(new Option(label, k)));
  const recipients = () => state.rows.filter(AUDIENCES.find((a) => a[0] === mAudience.value)[2]);
  const fill = (t, r) => t.replace(/\{\{\s*nombre\s*\}\}/g, r.nombre).replace(/\{\{\s*plato\s*\}\}/g, r.plato);
  // En las candidaturas en pareja el email llega a las dos personas
  const people = (rows) => rows.reduce((n, r) => n + (r.modalidad === 'pareja' && r.pareja ? 2 : 1), 0);
  const personasTxt = (n) => `${n} ${n === 1 ? 'persona' : 'personas'}`;
  let armed = false;

  function refreshMailer() {
    const to = recipients();
    armed = false;
    mError.hidden = true;
    mSend.disabled = !to.length;
    mSend.textContent = to.length ? `Enviar a ${personasTxt(people(to))}` : 'Nadie en este grupo';
    const autos = mAudience.value === 'finalistas' ? to.filter((r) => r.estado === 'finalista' && !r.fijado).length : 0;
    $('#mPreview').replaceChildren(...(autos ? [h('p', { class: 'warn' }, `Ojo: ${autos} de estos finalistas son automáticos y pueden cambiar si llegan notas nuevas. Antes de avisarles, pulsa «Fijar los ${autos} finalistas» en la lista.`)] : []), ...(to.length
      ? [h('strong', null, `Así lo recibirá ${to[0].nombre} ${to[0].apellidos}`), h('pre', null, fill(mSubject.value, to[0]) + '\n\n' + fill(mBody.value, to[0]))]
      : ['No hay nadie en este grupo todavía.']));
  }
  function loadTemplate() { [mSubject.value, mBody.value] = TEMPLATES[mAudience.value]; refreshMailer(); }
  mAudience.addEventListener('change', loadTemplate);
  mSubject.addEventListener('input', refreshMailer);
  mBody.addEventListener('input', refreshMailer);
  $('#mailBtn').addEventListener('click', () => {
    closeAll(); lastFocus = $('#mailBtn');
    mAudience.value = 'finalistas'; loadTemplate(); mailer.hidden = false;
    document.documentElement.classList.add('has-modal'); mAudience.focus();
  });

  mSend.addEventListener('click', async () => {
    const to = recipients();
    const fail = (msg) => { mError.textContent = msg; mError.hidden = false; armed = false; refreshSendLabel(to); };
    const refreshSendLabel = (list) => { mSend.textContent = `Enviar a ${personasTxt(people(list))}`; };
    if (!mSubject.value.trim() || !mBody.value.trim()) return fail('Faltan el asunto o el mensaje.');
    if (/\[[A-ZÁÉÍÓÚÑ ]+\]/.test(mSubject.value + mBody.value)) return fail('Quedan datos por completar entre corchetes (por ejemplo [FECHA]).');
    if (!armed) { armed = true; mError.hidden = true; mSend.textContent = `Confirmar envío a ${personasTxt(people(to))}`; return; }
    mSend.disabled = true; mSend.textContent = 'Enviando…';
    try {
      const res = await api.send({ tipo: 'personalizado', etiqueta: mAudience.value === 'finalistas' ? 'finalista' : 'personalizado', ids: to.map((r) => r.id), asunto: mSubject.value.trim(), cuerpo: mBody.value.trim() });
      mailer.hidden = true;
      if (res && res.demo) toast('Modo demostración: no se ha enviado ningún email.');
      else { toast(`Enviados: ${res.enviados}. Errores: ${res.errores}.`); state.emails = await api.emails(); }
    } catch {
      fail('El envío de emails todavía no está activado o ha fallado. No se ha enviado nada.');
    } finally { mSend.disabled = false; }
  });

  boot();
})();

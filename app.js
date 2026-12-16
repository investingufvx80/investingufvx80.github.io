/* Concurso de Miniplatos UFV × 80 Grados */
(() => {
  'use strict';

  // Sin servidor conectado: el formulario se recorre entero pero no envía ni guarda nada fuera del dispositivo.
  // La conexión se define en config.js. Con ella puesta, el formulario guarda de verdad.
  const cfg = window.CONCURSO_CONFIG || {};
  const DEMO = !(cfg.supabaseUrl && cfg.supabaseAnonKey);
  const sb = !DEMO && window.supabase
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: false } })
    : null;
  const BUCKET = cfg.bucket || 'candidaturas';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('#demoNote').hidden = !DEMO;

  /* ==========================================================
     ESCENA FLOTANTE
     ========================================================== */
  // Los dibujos viven en art.js
  const { defs: SCENE_DEFS, art: ART } = window.SCENE_ART;
  $("#sceneDefs").innerHTML = `<defs>${SCENE_DEFS}</defs>`;

  // Miniplatos de 80 Grados. a: proporción ancho/alto de su imagen · k: cuánto gira (1 = normal)
  // Cada uno tiene en la carpeta modelos-miniplatos su modelo 3D (.glb) y su imagen (.webp)
  const MINIPLATOS = {
    'steak-tartar':    { a: 1.232, k: 1 },
    'distinto-verano': { a: .770,  k: .6 },
    'huevo-trufado':   { a: .892,  k: .9 },
    'croquetas':       { a: 1.412, k: .9 },
    'carpaccio':       { a: 1,     k: 1 },
    'falafel':         { a: 1.452, k: .7 },
    'leche-galletas':  { a: .678,  k: .6 },
    'puerros':         { a: 1.384, k: .9 },
    'cordero':         { a: 1.240, k: 1 },
    'albondigas-mole': { a: .986,  k: .9 },
    'ensaladilla':     { a: 1.342, k: .55 },
    'raviolis':        { a: 1.009, k: 1 },
    'salmorejo':       { a: 1.588, k: 1 },
    'blanco-limon':    { a: 1.210, k: .7 },
  };

  // t: miniplato (o 'pepper', el grano de pimienta) · d: [x %, y %, ancho] en escritorio · m: lo mismo en móvil (sin m = solo escritorio)
  // r: rotación · z: profundidad (más = más cerca, se mueve más) · b: desenfoque · o: opacidad
  const SCENE = [
    { t: 'raviolis',        d: [3, 22, 300],  m: [-1, 35, 150], r: 18,  z: 1.5, b: 7, o: .9 },
    { t: 'salmorejo',       d: [96, 88, 300], m: [101, 30, 150], r: -6, z: 1.5, b: 8, o: .9 },
    { t: 'steak-tartar',    d: [10, 82, 330], m: [22, 96, 220], r: -10, z: 1 },
    { t: 'distinto-verano', d: [87, 30, 140], m: [89, 83, 84],  r: 8,   z: .7 },
    { t: 'huevo-trufado',   d: [21, 24, 128], m: [13, 17, 74],  r: -8,  z: .8 },
    { t: 'croquetas',       d: [77, 71, 150], r: 6, z: .5 },
    { t: 'carpaccio',       d: [33, 11, 128], m: [80, 14, 90],  r: -14, z: .55 },
    { t: 'falafel',         d: [66, 13, 124], r: 8, z: .35, b: 1.2 },
    { t: 'leche-galletas',  d: [13, 44, 96],  r: 10, z: .6 },
    { t: 'puerros',         d: [90, 61, 150], r: -8, z: .75 },
    { t: 'cordero',         d: [68, 91, 150], r: -10, z: .55 },
    { t: 'albondigas-mole', d: [81, 11, 132], m: [74, 95, 88],  r: 14,  z: .5 },
    { t: 'ensaladilla',     d: [35, 92, 136], r: -6, z: .4 },
    { t: 'pepper',  d: [27, 62, 12],  m: [31, 21, 8],   z: .9 },
    { t: 'pepper',  d: [73, 45, 9],   m: [88, 66, 7],   z: .6 },
    { t: 'pepper',  d: [43, 7, 8],    z: .4, b: .6 },
    { t: 'pepper',  d: [58, 95, 10],  m: [44, 82, 7],   z: .7 },
    { t: 'pepper',  d: [17, 68, 7],   z: .3, b: .8 },
    { t: 'pepper',  d: [62, 24, 6],   z: .3, b: 1 },
  ];
  const V3D = '?v=5';      // cambiar el número al sustituir un modelo, para que los navegadores lo vuelvan a descargar
  const miniplatos3d = [];      // los miniplatos que se dibujan en 3D (los muy desenfocados se quedan en imagen)

  const hero = $('#inicio');
  const scene = $('#scene');

  SCENE.forEach((o, i) => {
    const el = document.createElement('div');
    el.className = 'obj' + (o.m ? '' : ' obj--desk');
    const set = (k, v) => el.style.setProperty(k, v);
    set('--x', o.d[0]); set('--y', o.d[1]); set('--s', o.d[2]);
    if (o.m) { set('--mx', o.m[0]); set('--my', o.m[1]); set('--ms', o.m[2]); }
    set('--rot', (o.r || 0) + 'deg');
    set('--amp', (o.z * 26).toFixed(1) + 'px');
    set('--blur', (o.b || 0) + 'px');
    set('--o', o.o || 1);
    set('--fy', (5 + o.z * 7).toFixed(1) + 'px');
    set('--fr', (1.2 + (i % 3) * .9).toFixed(1) + 'deg');
    set('--dur', (6.5 + ((i * 1.7) % 5)).toFixed(1) + 's');
    set('--delay', (-((i * 1.3) % 7)).toFixed(1) + 's');
    set('--i', i);
    const mini = MINIPLATOS[o.t];
    if (mini) {
      el.innerHTML = `<div class="obj__float"><div class="obj__art obj__art--miniplato" style="aspect-ratio:${mini.a}">`
        + `<img src="modelos-miniplatos/${o.t}.webp${V3D}" alt="" decoding="async" draggable="false"><canvas></canvas></div></div>`;
      if (!(o.b >= 5)) miniplatos3d.push({ slug: o.t, caja: $('.obj__art', el), canvas: $('canvas', el), giro: mini.k, fase: i * 1.9 });
    } else {
      el.innerHTML = `<div class="obj__float"><div class="obj__art">${ART[o.t]}</div></div>`;
    }
    scene.append(el);
  });

  // Paralaje: ratón en escritorio, scroll en todos
  if (!reduceMotion) {
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    const tick = () => {
      cx += (tx - cx) * .06; cy += (ty - cy) * .06;
      hero.style.setProperty('--px', cx.toFixed(4));
      hero.style.setProperty('--py', cy.toFixed(4));
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > .001 ? requestAnimationFrame(tick) : 0;
    };
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      tx = (e.clientX / innerWidth - .5) * 2;
      ty = (e.clientY / innerHeight - .5) * 2;
      if (!raf) raf = requestAnimationFrame(tick);
    }, { passive: true });

    let ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        hero.style.setProperty('--sy', Math.min(scrollY / innerHeight, 1).toFixed(4));
        ticking = false;
      });
    }, { passive: true });
  }

  // Miniplatos en 3D: se descargan cuando la página ya está pintada. Mientras tanto (y si algo falla) se ven sus imágenes.
  // No se cargan si el usuario pide menos movimiento o ahorro de datos, ni con ?sin3d en la dirección.
  const ahorro = navigator.connection && navigator.connection.saveData;
  if (!reduceMotion && !ahorro && !/[?&]sin3d\b/.test(location.search) && miniplatos3d.length) {
    const aviso = $('#load3d');
    let visible = 0;
    const alProgresar = (hechos, total) => {
      if (hechos >= total) { clearTimeout(visible); aviso.classList.remove('is-on'); setTimeout(() => { aviso.hidden = true; }, 400); }
    };
    const arrancar = () => {
      visible = setTimeout(() => { aviso.hidden = false; requestAnimationFrame(() => aviso.classList.add('is-on')); }, 350);
      import('./miniplatos3d.js' + V3D)
        .then((m) => m.iniciar({ items: miniplatos3d, hero, version: V3D, alProgresar }))
        .catch(() => alProgresar(1, 1));
    };
    if (document.readyState === 'complete') arrancar();
    else window.addEventListener('load', arrancar, { once: true });
  }

  /* ==========================================================
     CIFRAS 80 · 8 · 1
     ========================================================== */
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      if (+e.target.dataset.count < 2) return;
      const t0 = performance.now(), dur = 1100;
      const frame = (t) => {
        const p = Math.min((t - t0) / dur, 1);
        const n = +e.target.dataset.count; // puede cambiar a mitad (plazas libres leídas de la base de datos)
        e.target.textContent = Math.max(Math.min(1, n), Math.round(n * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }), { threshold: .6 });
    $$('.count__n').forEach((n) => io.observe(n));
  }

  /* ==========================================================
     BOTÓN FIJO EN MÓVIL
     ========================================================== */
  const sticky = $('#stickyCta');
  if ('IntersectionObserver' in window) {
    const seen = new Map();
    const io2 = new IntersectionObserver((entries) => {
      entries.forEach((e) => seen.set(e.target.id, e.isIntersecting));
      sticky.classList.toggle('is-visible', !seen.get('heroCta') && !seen.get('closeCard'));
    });
    io2.observe($('#heroCta'));
    io2.observe($('#closeCard'));
  }

  /* ==========================================================
     MENÚ SUPERIOR
     ========================================================== */
  const nav = $('#nav');
  const burger = $('#navBurger');
  const navMenu = $('#navMenu');
  const NAV_HEIGHT = () => nav.offsetHeight + 8;
  const setMenu = (open) => {
    nav.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Cerrar el menú' : 'Abrir el menú');
  };
  // Desplegable «Información»
  const navMore = $('#navMore');
  const navMoreBtn = $('#navMoreBtn');
  const setMore = (open) => {
    navMore.classList.toggle('is-open', open);
    navMoreBtn.setAttribute('aria-expanded', String(open));
  };
  navMoreBtn.addEventListener('click', () => setMore(!navMore.classList.contains('is-open')));

  burger.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (navMore.classList.contains('is-open')) { setMore(false); navMoreBtn.focus(); return; }
    if (nav.classList.contains('is-open')) { setMenu(false); burger.focus(); }
  });
  document.addEventListener('click', (e) => {
    if (!nav.contains(e.target)) setMenu(false);
    if (!navMore.contains(e.target)) setMore(false);
  });
  navMenu.addEventListener('click', (e) => { if (e.target.closest('a')) { setMenu(false); setMore(false); } });

  // Desplazamiento suave a cada sección sin pasar por el enrutado del formulario
  function goTo(id, smooth = true) {
    const el = document.getElementById(id);
    if (!el) return;
    const y = id === 'inicio' ? 0 : el.getBoundingClientRect().top + scrollY - NAV_HEIGHT();
    window.scrollTo({ top: y, behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
  }
  $$('a[data-nav]').forEach((a) => a.addEventListener('click', (e) => {
    const id = a.getAttribute('href').slice(1);
    e.preventDefault();
    history.replaceState(null, '', id === 'inicio' ? location.pathname + location.search : '#' + id);
    goTo(id);
  }));

  // Sombra al bajar y resaltado de la sección visible
  const navLinks = $$('.nav__link[data-sec]');
  const markActive = () => {
    nav.classList.toggle('is-scrolled', scrollY > 8);
    const probe = scrollY + NAV_HEIGHT() + innerHeight * .3;
    const inside = (...ids) => ids.some((id) => { const s = $('#' + id); return probe >= s.offsetTop && probe < s.offsetTop + s.offsetHeight; });
    const sec = inside('rubrica') ? 'rubrica' : inside('participa', 'como-funciona', 'fechas', 'la-final', 'preguntas') ? 'info' : 'inicio';
    navLinks.forEach((l) => {
      const on = l.dataset.sec === sec;
      l.classList.toggle('is-active', on);
      if (on) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current');
    });
  };
  addEventListener('scroll', markActive, { passive: true });
  addEventListener('resize', markActive);
  markActive();

  /* ==========================================================
     ENTRADAS AL HACER SCROLL
     ========================================================== */
  const reveals = $$('[data-reveal], #score');
  if ('IntersectionObserver' in window && !reduceMotion) {
    document.documentElement.classList.add('js-reveal');
    const io3 = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      io3.unobserve(e.target);
    }), { threshold: .18, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach((el) => io3.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('is-in'));
  }

  // Enlaces legales todavía sin página
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-pending]');
    if (a) { e.preventDefault(); e.stopPropagation(); }
  });

  /* ==========================================================
     FORMULARIO
     ========================================================== */
  const landing = $('#landing');
  const formView = $('#registro');
  const form = $('#form');
  const steps = $$('.step', form);
  const fnav = $('#fnav');
  const nextBtn = $('#nextBtn');
  const prevBtn = $('#prevBtn');
  const thermo = $('#thermo');
  const thermoFill = $('#thermoFill');
  const thermoLabel = $('#thermoLabel');
  const ingList = $('#ingList');
  const TEMPS = ['20°', '40°', '60°', '80°'];
  const UNITS = ['g', 'ml', 'ud', 'cda', 'cdta', 'pizca'];
  const ALLERGENS = ['Gluten', 'Crustáceos', 'Huevo', 'Pescado', 'Cacahuetes', 'Soja', 'Lácteos', 'Frutos de cáscara', 'Apio', 'Mostaza', 'Sésamo', 'Sulfitos', 'Altramuces', 'Moluscos'];
  const DRAFT_KEY = 'miniplatos80:borrador';
  let current = 1;

  // Un hueco de error por campo
  $$('.field', form).forEach((f) => {
    const p = document.createElement('p');
    p.className = 'field__error';
    p.setAttribute('aria-live', 'polite');
    f.append(p);
  });
  const setError = (field, msg) => {
    field.classList.toggle('has-error', !!msg);
    $('.field__error', field).textContent = msg || '';
  };

  // Contador de caracteres
  $$('[data-counter]', form).forEach((input) => {
    const c = document.createElement('p');
    c.className = 'field__count';
    input.after(c);
    const upd = () => { c.textContent = `${input.value.length} / ${input.maxLength}`; };
    input.addEventListener('input', upd);
    input._updCount = upd;
    upd();
  });

  // Ingredientes
  function addIngredient(v = {}) {
    const row = document.createElement('div');
    row.className = 'ing';
    const name = Object.assign(document.createElement('input'), { name: 'ing_nombre', placeholder: 'Ingrediente', autocomplete: 'off', value: v.n || '' });
    name.setAttribute('aria-label', 'Ingrediente');
    const qty = Object.assign(document.createElement('input'), { name: 'ing_cantidad', placeholder: 'Cant.', inputMode: 'decimal', autocomplete: 'off', value: v.q || '' });
    qty.setAttribute('aria-label', 'Cantidad');
    const unit = document.createElement('select');
    unit.name = 'ing_unidad';
    unit.setAttribute('aria-label', 'Unidad');
    UNITS.forEach((u) => unit.add(new Option(u, u)));
    if (v.u && UNITS.includes(v.u)) unit.value = v.u;
    const del = Object.assign(document.createElement('button'), { type: 'button', className: 'ing__del', textContent: '×' });
    del.setAttribute('aria-label', 'Quitar ingrediente');
    del.addEventListener('click', () => {
      if ($$('.ing', ingList).length > 1) row.remove();
      else { name.value = ''; qty.value = ''; }
      saveDraft();
    });
    row.append(name, qty, unit, del);
    ingList.append(row);
    return name;
  }
  $('#ingAdd').addEventListener('click', () => addIngredient().focus());

  // Alérgenos
  const allergenBox = $('#alergenos');
  ALLERGENS.forEach((a) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'chip-btn', textContent: a });
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
      saveDraft();
    });
    allergenBox.append(b);
  });

  // Archivos
  const foto = $('#foto');
  const fotoPreview = $('#fotoPreview');
  const photoPlate = $('#photoPlate');
  // Fotos HEIC del iPhone que el navegador no sabe leer (Chrome, Edge…): se convierten a JPEG
  // antes de enseñarlas y subirlas. La librería solo se descarga si hace falta.
  const isHeic = (f) => /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);
  const HEIC_ERROR = 'No podemos leer esta foto (formato HEIC del iPhone). Hazle una captura de pantalla o guárdala como JPG y vuelve a subirla.';
  let heicLib = null;
  const loadHeic = () => heicLib || (heicLib = new Promise((ok, ko) => {
    const s = Object.assign(document.createElement('script'), { src: 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js' });
    s.onload = () => (window.heic2any ? ok(window.heic2any) : ko(new Error('HEIC')));
    s.onerror = () => { heicLib = null; ko(new Error('HEIC')); };
    document.head.append(s);
  }));
  async function legible(f) {
    if (!isHeic(f)) return f;
    try { const b = await createImageBitmap(f); if (b.close) b.close(); return f; } catch { /* hay que convertirla */ }
    const heic2any = await loadHeic();
    const out = await heic2any({ blob: f, toType: 'image/jpeg', quality: .86 });
    return new File([Array.isArray(out) ? out[0] : out], f.name.replace(/\.hei[cf]$/i, '') + '.jpg', { type: 'image/jpeg' });
  }
  const setFiles = (input, files) => { const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f)); input.files = dt.files; };

  foto.addEventListener('change', async () => {
    const f0 = foto.files[0];
    if (!f0) return;
    setError($('#fotoField'), '');
    let f = f0;
    if (isHeic(f0)) {
      photoPlate.classList.add('is-busy');
      try { f = await legible(f0); if (f !== f0) setFiles(foto, [f]); }
      catch { foto.value = ''; setError($('#fotoField'), HEIC_ERROR); return; }
      finally { photoPlate.classList.remove('is-busy'); }
    }
    fotoPreview.src = URL.createObjectURL(f);
    fotoPreview.hidden = false;
    photoPlate.classList.add('has-photo');
  });

  const fotos = $('#fotos');
  const thumbs = $('#thumbs');
  const extrasField = thumbs.closest('.field');
  function pintarExtras(srcs) {
    $$('.thumb:not(.thumb--add)', thumbs).forEach((t) => t.remove());
    srcs.slice(0, 4).forEach((src) => {
      const t = document.createElement('div');
      t.className = 'thumb';
      t.append(Object.assign(document.createElement('img'), { src, alt: '' }));
      thumbs.insertBefore(t, $('.thumb--add', thumbs));
    });
    $('.thumb--add', thumbs).hidden = srcs.length >= 4;
  }
  fotos.addEventListener('change', async () => {
    const elegidas = [...fotos.files].slice(0, 4);
    if (!elegidas.length) return;
    setError(extrasField, '');
    let listas = elegidas;
    if (elegidas.some(isHeic)) {
      thumbs.classList.add('is-busy');
      const res = await Promise.all(elegidas.map((f) => legible(f).catch(() => null)));
      thumbs.classList.remove('is-busy');
      listas = res.filter(Boolean);
      if (listas.length < elegidas.length) setError(extrasField, HEIC_ERROR);
      setFiles(fotos, listas);
    }
    pintarExtras(listas.map((f) => URL.createObjectURL(f)));
  });

  const video = $('#video');
  const MAX_VIDEO_MB = cfg.maxVideoMB || 50;
  const VIDEO_EXT = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };
  const videoProblem = (f) => {
    if (!f) return '';
    if (!VIDEO_EXT[f.type]) return 'Formato de vídeo no admitido. Usa MP4 o MOV.';
    if (f.size / 1048576 > MAX_VIDEO_MB) return `El vídeo pesa ${Math.round(f.size / 1048576)} MB y el máximo es ${MAX_VIDEO_MB} MB. Recórtalo (unos 20–30 segundos) o grábalo en calidad 1080p y vuelve a probar.`;
    return '';
  };
  video.addEventListener('change', () => {
    const f = video.files[0];
    if (!f) return;
    $('#videoLabel').textContent = `${f.name} · ${Math.max(1, Math.round(f.size / 1048576))} MB`;
    setError($('#videoField'), videoProblem(f));
    pintarGuardados();
  });

  // Modalidad: individual o en pareja. El bloque de la pareja solo existe para el envío si se elige pareja.
  const pairBlock = $('#pairBlock');
  const pairFields = $('#pairFields');
  const isPair = () => form.elements.modalidad.value === 'pareja';
  function updatePair(animate = true) {
    const on = isPair();
    pairBlock.classList.toggle('no-anim', !animate);
    pairBlock.classList.toggle('is-open', on);
    pairBlock.setAttribute('aria-hidden', String(!on));
    pairBlock.inert = !on;
    if (on) pairBlock.removeAttribute('inert'); else pairBlock.setAttribute('inert', '');
    pairFields.disabled = !on;
    $('#pairConsent').hidden = !on;
    $('#realText').textContent = on
      ? 'Hemos cocinado este plato y las fotos y el vídeo son nuestros: no son de internet ni están creados con IA.'
      : 'He cocinado este plato y las fotos y el vídeo son míos: no son de internet ni están creados con IA.';
    if (!on) $$('.field', pairBlock).forEach((f) => setError(f, ''));
    const hint = $('.step__hint', steps[0]);
    hint.textContent = on ? 'Para saber quién cocina: tus datos y los de tu pareja.' : 'Para saber quién cocina.';
  }
  $$('input[name=modalidad]', form).forEach((r) => r.addEventListener('change', () => {
    setError($('#modalidadField'), '');
    updatePair();
    if (isPair()) setTimeout(() => $('#pareja_nombre').focus({ preventScroll: true }), reduceMotion ? 0 : 350);
  }));

  // Borrador en el dispositivo (solo texto)
  function saveDraft() {
    if (editToken) return; // al cambiar una candidatura enviada no se toca el borrador de una nueva
    try {
      const fields = {};
      $$('input:not([type=file]):not([type=checkbox]), select, textarea', form).forEach((el) => {
        if (el.type === 'radio') { if (el.checked) fields[el.name] = el.value; return; }
        if (el.name && !el.name.startsWith('ing_')) fields[el.name] = el.value;
      });
      const ings = $$('.ing', ingList).map((r) => ({
        n: $('[name=ing_nombre]', r).value, q: $('[name=ing_cantidad]', r).value, u: $('[name=ing_unidad]', r).value,
      }));
      const alls = $$('.chip-btn[aria-pressed=true]', allergenBox).map((b) => b.textContent);
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ fields, ings, alls, step: Math.min(current, 4) }));
    } catch { /* almacenamiento no disponible: se sigue sin borrador */ }
  }
  function loadDraft() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch { /* sin borrador */ }
    if (d && d.fields) {
      Object.entries(d.fields).forEach(([k, v]) => { const el = form.elements[k]; if (el && typeof v === 'string') el.value = v; });
      updatePair(false);
      $$('[data-counter]', form).forEach((i) => i._updCount && i._updCount());
    }
    const ings = d && Array.isArray(d.ings) && d.ings.length ? d.ings : [{}, {}, {}];
    ingList.replaceChildren();
    ings.forEach((i) => addIngredient(i));
    if (d && Array.isArray(d.alls)) {
      $$('.chip-btn', allergenBox).forEach((b) => b.setAttribute('aria-pressed', String(d.alls.includes(b.textContent))));
    }
    if (d && d.step >= 1 && d.step <= 4) current = d.step;
  }
  let saveTimer = 0;
  form.addEventListener('input', () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveDraft, 400); });

  // Cambio de una candidatura ya enviada: el enlace del email trae  #editar=<token>
  const EDIT_KEY = 'miniplatos80:editar';
  const tokenEnHash = () => { const m = location.hash.match(/^#editar=([0-9a-f-]{36})$/i); return m ? m[1].toLowerCase() : null; };
  let editToken = null; // enlace en uso (mientras se carga y mientras se cambia)
  let edit = null;      // { token, c: candidatura guardada, keep: archivos que se conservan }
  if (!DEMO && location.hash === '#registro') { try { editToken = sessionStorage.getItem(EDIT_KEY); } catch { /* sin almacenamiento */ } }

  // Avisos que solo se ven al cambiar una candidatura
  const editNote = $('#editNote');
  const hintEl = (text) => Object.assign(document.createElement('p'), { className: 'field__hint', textContent: text, hidden: true });
  const emailHint = hintEl('El email no se puede cambiar. Si necesitas cambiarlo, escríbenos a cocurso80xinvesting@gmail.com.');
  $('#email').after(emailHint);
  const extrasHint = hintEl('Si eliges fotos nuevas, sustituyen a las que tenías.');
  thumbs.after(extrasHint);
  const videoKeep = Object.assign(document.createElement('p'), { className: 'video-keep', hidden: true });
  const videoQuitar = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Quitar vídeo' });
  videoKeep.append(Object.assign(document.createElement('span'), { textContent: 'Tienes un vídeo guardado. Si eliges otro, lo sustituye.' }), videoQuitar);
  $('.field__error', $('#videoField')).before(videoKeep);
  videoQuitar.addEventListener('click', () => { if (edit) edit.keep.video = null; pintarGuardados(); });
  // Enseña qué fotos y vídeo hay guardados en la candidatura que se está cambiando
  function pintarGuardados() {
    videoKeep.hidden = !(edit && edit.keep.video && !video.files.length);
    extrasHint.hidden = !(edit && edit.keep.fotos.length);
  }
  function setEditUI(on) {
    editNote.hidden = !on;
    $('#email').readOnly = on;
    emailHint.hidden = !on;
    $('#basesCheck').hidden = on;
    $('#privCheck').hidden = on;
    pintarGuardados();
  }

  loadDraft();

  // Validación
  function validate(n) {
    const step = steps[n - 1];
    let first = null;
    $$('.field', step).forEach((f) => {
      if (f.classList.contains('field--group')) return;
      if (!isPair() && pairBlock.contains(f)) return;
      const el = $('input, select, textarea', f);
      if (!el) return;
      const v = el.value.trim();
      let msg = '';
      if (el.required && !v) msg = 'Este campo es obligatorio.';
      else if (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) msg = 'Revisa el email.';
      else if (el.type === 'tel' && v.replace(/\D/g, '').length < 9) msg = 'Revisa el teléfono.';
      setError(f, msg);
      if (msg && !first) first = el;
    });
    if (n === 1) {
      const noMod = !form.elements.modalidad.value;
      setError($('#modalidadField'), noMod ? 'Elige si participas solo o en pareja.' : '');
      if (noMod) first = $('input[name=modalidad]', form); // va arriba del todo: es el primer error
      const pe = $('#pareja_email');
      if (isPair() && !$('.field__error', pe.closest('.field')).textContent
          && pe.value.trim().toLowerCase() === $('#email').value.trim().toLowerCase()) {
        setError(pe.closest('.field'), 'Tiene que ser un email distinto del tuyo.');
        if (!first) first = pe;
      }
    }
    if (n === 3) {
      const rows = $$('.ing', ingList);
      const filled = rows.filter((r) => $('[name=ing_nombre]', r).value.trim());
      const noQty = filled.some((r) => !$('[name=ing_cantidad]', r).value.trim());
      const msg = !filled.length ? 'Añade al menos un ingrediente.' : noQty ? 'Indica la cantidad de cada ingrediente.' : '';
      setError($('#ingField'), msg);
      if (msg && !first) first = $('input', rows[0]);
    }
    if (n === 4) {
      const noFoto = !foto.files.length && !(edit && edit.keep.foto);
      setError($('#fotoField'), noFoto ? 'Falta la foto principal del plato.' : '');
      if (noFoto && !first) first = foto;
      const badVideo = videoProblem(video.files[0]);
      setError($('#videoField'), badVideo);
      if (badVideo && !first) first = video;
      // Al cambiar una candidatura, las bases y la privacidad ya están aceptadas
      const legal = (edit || ($('#bases').checked && $('#privacidad').checked)) && (!isPair() || $('#pareja_acepta').checked);
      setError($('#legalField'), legal ? '' : edit
        ? 'Confirma que tu pareja conoce y acepta las bases y la política de privacidad.'
        : isPair()
          ? 'Tienes que aceptar las bases y la política de privacidad, y confirmar que tu pareja también las acepta.'
          : 'Tienes que aceptar las bases y la política de privacidad.');
      // El plato y las fotos tienen que ser reales: se confirma siempre, también al cambiar la candidatura
      const real = $('#real').checked;
      if (!real) setError($('#legalField'), legal ? 'Confirma que el plato es real y que las fotos y el vídeo son tuyos.' : 'Marca todas las casillas para continuar.');
      if (!real && !first) first = $('#real');
      if (!legal && !first) first = $('#bases');
    }
    if (first) { first.focus({ preventScroll: true }); first.closest('.field').scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' }); }
    return !first;
  }
  // Los errores se limpian al corregir
  form.addEventListener('input', (e) => { const f = e.target.closest('.field'); if (f && f.classList.contains('has-error')) setError(f, ''); });
  form.addEventListener('change', (e) => { const f = e.target.closest('.field'); if (f && e.target.type === 'checkbox') setError(f, ''); });

  function resetForm() {
    form.reset();
    ingList.replaceChildren();
    [{}, {}, {}].forEach((i) => addIngredient(i));
    $$('.chip-btn', allergenBox).forEach((b) => b.setAttribute('aria-pressed', 'false'));
    $$('[data-counter]', form).forEach((i) => i._updCount && i._updCount());
    fotoPreview.hidden = true;
    fotoPreview.removeAttribute('src');
    photoPlate.classList.remove('has-photo');
    $$('.thumb:not(.thumb--add)', thumbs).forEach((t) => t.remove());
    $('.thumb--add', thumbs).hidden = false;
    $('#videoLabel').textContent = 'Añadir vídeo';
    updatePair(false);
    pintarGuardados();
  }

  function showStep(n, focus = true) {
    current = n;
    steps.forEach((s) => { s.hidden = +s.dataset.step !== n; });
    const done = n === 5;
    fnav.hidden = done;
    thermo.style.visibility = done ? 'hidden' : '';
    if (!done) {
      thermoFill.style.width = n * 25 + '%';
      thermoLabel.textContent = TEMPS[n - 1];
      thermo.setAttribute('aria-valuenow', n);
      nextBtn.textContent = n < 4 ? 'Continuar' : edit ? 'Guardar cambios' : 'Enviar mi plato';
      prevBtn.hidden = n === 1; // en el primer paso ya está la ✕ de arriba para salir
    }
    window.scrollTo(0, 0);
    if (focus) $('.step__title', steps[n - 1]).focus({ preventScroll: true });
  }

  /* ---------- Envío real ---------- */
  const submitError = $('#submitError');
  const sendNote = $('#sendNote');
  const CONTACTO = 'cocurso80xinvesting@gmail.com';
  const ERRORS = {
    AUN_NO_ABIERTO: 'La inscripción todavía no está abierta.',
    CERRADO: 'El plazo de inscripción ha terminado.',
    EMAIL_REPETIDO: 'Ya hay un plato registrado con este email. Solo se admite uno por persona.',
    PAREJA_EMAIL_REPETIDO: 'El email de tu pareja ya figura en otra candidatura. Solo se admite un plato por persona.',
    PAREJA_EMAIL_IGUAL: 'El email de tu pareja tiene que ser distinto del tuyo.',
    PAREJA_EMAIL_INVALIDO: 'Revisa el email de tu pareja en el paso 1.',
    PAREJA_INCOMPLETA: 'Faltan datos de tu pareja. Revisa el paso 1.',
    EMAIL_INVALIDO: 'Revisa el email del paso 1.',
    DATOS_INCOMPLETOS: 'Falta algún dato. Revisa los pasos anteriores.',
    FALTA_CONSENTIMIENTO: 'Tienes que aceptar las bases y la política de privacidad.',
    ARCHIVO_INVALIDO: 'No hemos podido guardar alguna foto o el vídeo. Vuelve a intentarlo.',
    ENLACE_INVALIDO: 'El enlace para cambiar la candidatura no es válido. Ábrelo otra vez desde el email.',
    NO_EDITABLE: 'Esta candidatura ya no se puede cambiar.',
  };
  let sending = false;

  const newId = () => (crypto.randomUUID ? crypto.randomUUID()
    : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

  // Las fotos del móvil pesan mucho: se reducen a 2000 px y JPEG antes de subirlas
  async function toJpeg(file) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', .86));
      if (blob) return { blob, type: 'image/jpeg', ext: 'jpg' };
    } catch { /* si el navegador no puede leerla, se sube tal cual */ }
    const ext = { 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' }[file.type] || 'jpg';
    return { blob: file, type: file.type || 'image/jpeg', ext };
  }

  // Sube a la carpeta de la candidatura las fotos y el vídeo elegidos en este envío.
  // Al cambiar una candidatura, lo que no se elige de nuevo se conserva (keep).
  async function subirArchivos(id, keep) {
    if (!sb) throw new Error('SIN_CONEXION');
    const store = sb.storage.from(BUCKET);
    const up = async (path, blob, type) => {
      const { error } = await store.upload(path, blob, { contentType: type, upsert: false });
      if (error) throw new Error('ARCHIVO_INVALIDO');
      return path;
    };
    const sufijo = keep ? '-' + Math.random().toString(36).slice(2, 8) : ''; // nombres nuevos: no pisan los guardados
    const main = foto.files[0];
    const extras = [...fotos.files].slice(0, 4);
    const vid = video.files[0];
    const total = (main ? 1 : 0) + extras.length + (vid ? 1 : 0);
    let n = 0;
    const say = (what) => { nextBtn.textContent = `Subiendo ${what}… ${++n} de ${total}`; };

    let fotoPath = keep ? keep.foto : null;
    if (main) {
      say('foto');
      const m = await toJpeg(main);
      fotoPath = await up(`${id}/foto${sufijo}.${m.ext}`, m.blob, m.type);
    }
    let fotosPaths = keep ? keep.fotos : [];
    if (extras.length) {
      fotosPaths = [];
      for (const [i, f] of extras.entries()) {
        say('foto');
        const im = await toJpeg(f);
        fotosPaths.push(await up(`${id}/extra${sufijo}-${i + 1}.${im.ext}`, im.blob, im.type));
      }
    }
    let videoPath = keep ? keep.video : null;
    if (vid) {
      say('vídeo');
      videoPath = await up(`${id}/video${sufijo}.${VIDEO_EXT[vid.type]}`, vid, vid.type);
    }
    return { foto: fotoPath, fotos: fotosPaths, video: videoPath };
  }

  // Los datos escritos en el formulario, tal como los recibe la base de datos
  function datosFormulario() {
    const val = (name) => form.elements[name].value.trim();
    return {
      nombre: val('nombre'), apellidos: val('apellidos'), email: val('email'), telefono: val('telefono'),
      grado: val('grado'), curso: val('curso'),
      modalidad: isPair() ? 'pareja' : 'individual',
      ...(isPair() ? {
        pareja: {
          nombre: val('pareja_nombre'), apellidos: val('pareja_apellidos'), email: val('pareja_email'),
          estudios: val('pareja_estudios'), curso: val('pareja_curso'),
        },
        pareja_acepta: $('#pareja_acepta').checked,
      } : {}),
      plato: val('plato'), resumen: val('resumen'), concepto: val('concepto'), elaboracion: val('elaboracion'),
      ingredientes: $$('.ing', ingList)
        .map((r) => ({ n: $('[name=ing_nombre]', r).value.trim(), q: $('[name=ing_cantidad]', r).value.trim(), u: $('[name=ing_unidad]', r).value }))
        .filter((i) => i.n),
      alergenos: $$('.chip-btn[aria-pressed=true]', allergenBox).map((b) => b.textContent),
    };
  }

  async function sendCandidatura() {
    const id = newId();
    const archivos = await subirArchivos(id, null);
    nextBtn.textContent = 'Registrando…';
    const payload = { id, ...datosFormulario(), ...archivos, acepta_bases: $('#bases').checked, acepta_privacidad: $('#privacidad').checked };
    const { data, error } = await sb.rpc('registrar_candidatura', { p: payload });
    if (error) throw new Error((error.message || '').trim());
    // El email de confirmación va aparte: si falla, la candidatura ya está guardada
    sb.functions.invoke('enviar-email', { body: { tipo: 'confirmacion', id } }).catch(() => {});
    return data;
  }

  async function saveEdit() {
    const { token, c, keep } = edit;
    const archivos = await subirArchivos(c.id, keep);
    nextBtn.textContent = 'Guardando…';
    const { data, error } = await sb.rpc('editar_candidatura', { p_token: token, p: { ...datosFormulario(), ...archivos } });
    if (error) throw new Error((error.message || '').trim());
    // Borra las fotos sustituidas y avisa por email de los cambios
    sb.functions.invoke('enviar-email', { body: { tipo: 'editado', token } }).catch(() => {});
    return { ...data, editado: true };
  }

  const seal = $('.done__seal');
  const doneTitle = $('#doneTitle');
  const DONE_TITLE = doneTitle.innerHTML;
  function showDone(result) {
    $('#doneDemo').hidden = !DEMO;
    seal.hidden = false;
    doneTitle.innerHTML = DONE_TITLE;
    const text = $('#doneText');
    const mail = $('#doneMail');
    mail.hidden = DEMO || !!(result && result.editado);
    const wasEdit = !!edit;
    if (DEMO) {
      text.textContent = 'Así verá el participante la confirmación al enviar su candidatura.';
    } else if (result && result.editado) {
      doneTitle.textContent = 'Cambios guardados.';
      text.textContent = `Hemos actualizado tu plato n.º ${result.numero}. Si quieres, puedes volver a cambiarlo hasta el 15 de enero con el mismo enlace del email.`;
    } else if (result && result.estado === 'lista_espera') {
      doneTitle.textContent = 'Estás en lista de espera.';
      text.textContent = `Las ${result.max_plazas} plazas están ocupadas. Hemos guardado tu plato y te avisaremos por email si queda una libre.`;
    } else {
      text.textContent = isPair()
        ? `Plato n.º ${result.numero} registrado. Guardad este número: es vuestra referencia en el concurso. Os escribiremos a los dos emails.`
        : `Plato n.º ${result.numero} registrado. Guarda este número: es tu referencia en el concurso.`;
    }
    if (wasEdit) {
      endEdit();
    } else {
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* nada que borrar */ }
      resetForm();
    }
    showStep(5);
  }

  // Pantalla de aviso al abrir un enlace de cambios que no sirve
  function editMessage(title, msg) {
    endEdit();
    seal.hidden = true;
    $('#doneDemo').hidden = true;
    $('#doneMail').hidden = true;
    doneTitle.textContent = title;
    $('#doneText').textContent = msg;
    showStep(5);
  }

  // Carga la candidatura del enlace y la pone en el formulario
  async function startEdit(token) {
    editToken = token;
    edit = null;
    setEditUI(true);
    editNote.textContent = 'Cargando tu candidatura…';
    steps.forEach((s) => { s.hidden = true; });
    fnav.hidden = true;
    thermo.style.visibility = 'hidden';
    let res = null;
    try {
      const { data, error } = await sb.functions.invoke('enviar-email', { body: { tipo: 'ver', token } });
      if (!error) res = data;
    } catch { /* sin conexión */ }
    if (editToken !== token) return; // se ha salido o se ha abierto otro enlace mientras tanto
    if (!res || !res.ok) {
      return editMessage('Este enlace no funciona.', res && res.error === 'ENLACE_INVALIDO'
        ? 'Puede que esté incompleto. Copia el enlace entero del email o pide uno nuevo en «Preguntas frecuentes».'
        : 'No hemos podido cargar tu candidatura. Comprueba la conexión y vuelve a abrir el enlace.');
    }
    if (!res.editable) {
      return editMessage('Ya no se puede cambiar.', res.descartada
        ? `Esta candidatura ya no está activa. Si tienes dudas, escríbenos a ${CONTACTO}.`
        : 'El plazo para cambiar las candidaturas terminó el 15 de enero a las 23:59.');
    }
    fillEdit(res.candidatura, res.urls || {});
  }

  function fillEdit(c, urls) {
    resetForm();
    edit = { token: editToken, c, keep: { foto: c.foto, fotos: c.fotos || [], video: c.video || null } };
    const set = (name, v) => { const el = form.elements[name]; if (el) el.value = v == null ? '' : v; };
    $$('input[name=modalidad]', form).forEach((r) => { r.checked = r.value === c.modalidad; });
    ['nombre', 'apellidos', 'email', 'telefono', 'grado', 'curso', 'plato', 'resumen', 'concepto', 'elaboracion'].forEach((k) => set(k, c[k]));
    const pa = c.pareja || {};
    set('pareja_nombre', pa.nombre); set('pareja_apellidos', pa.apellidos); set('pareja_email', pa.email);
    set('pareja_estudios', pa.estudios || pa.grupo); set('pareja_curso', pa.curso);
    $('#pareja_acepta').checked = c.modalidad === 'pareja';
    ingList.replaceChildren();
    ((c.ingredientes || []).length ? c.ingredientes : [{}]).forEach((i) => addIngredient(i));
    $$('.chip-btn', allergenBox).forEach((b) => b.setAttribute('aria-pressed', String((c.alergenos || []).includes(b.textContent))));
    if (urls[c.foto]) { fotoPreview.src = urls[c.foto]; fotoPreview.hidden = false; photoPlate.classList.add('has-photo'); }
    pintarExtras(edit.keep.fotos.map((p) => urls[p]).filter(Boolean));
    updatePair(false);
    $$('[data-counter]', form).forEach((i) => i._updCount && i._updCount());
    setEditUI(true);
    editNote.textContent = `Estás cambiando tu plato n.º ${c.numero}, «${c.plato}». Puedes hacerlo hasta el 15 de enero a las 23:59.`;
    showStep(1);
  }

  // Sale del modo cambio y, si había un borrador de inscripción nueva, lo recupera
  function endEdit() {
    const had = !!edit;
    edit = null; editToken = null;
    try { sessionStorage.removeItem(EDIT_KEY); } catch { /* sin almacenamiento */ }
    setEditUI(false);
    if (had) { resetForm(); current = 1; loadDraft(); }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending || !validate(current)) return;
    if (current < 4) { showStep(current + 1); saveDraft(); return; }
    submitError.hidden = true;
    let result = null;
    if (!DEMO) {
      sending = true; nextBtn.disabled = true; prevBtn.disabled = true; sendNote.hidden = false;
      try {
        result = edit ? await saveEdit() : await sendCandidatura();
      } catch (err) {
        submitError.textContent = ERRORS[err.message] || 'No se ha podido enviar. Comprueba la conexión y vuelve a intentarlo.';
        submitError.hidden = false;
        return;
      } finally {
        sending = false; nextBtn.disabled = false; prevBtn.disabled = false; sendNote.hidden = true;
        nextBtn.textContent = edit ? 'Guardar cambios' : 'Enviar mi plato';
      }
    }
    showDone(result);
  });
  prevBtn.addEventListener('click', () => {
    if (current > 1) showStep(current - 1);
    else location.hash = '';
  });

  /* ---------- Volver a pedir el enlace de cambios (preguntas frecuentes) ---------- */
  $('#linkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#linkMsg');
    const btn = $('#linkBtn');
    const email = $('#linkEmail').value.trim();
    const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('is-bad', !!bad); };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return say('Revisa el email.', true);
    if (DEMO || !sb) return say('Versión de demostración: no se envía nada.');
    btn.disabled = true;
    try {
      const { data, error } = await sb.functions.invoke('enviar-email', { body: { tipo: 'enlace', email } });
      if (error || !data || !data.ok) throw new Error('ENLACE');
      say(data.cerrado
        ? 'El plazo para cambiar las candidaturas ya ha terminado.'
        : 'Si ese email tiene un plato inscrito, te llegará el enlace en unos minutos. Mira también en spam o en Promociones.');
    } catch {
      say('No se ha podido enviar. Inténtalo de nuevo dentro de un rato.', true);
    } finally { btn.disabled = false; }
  });

  /* ==========================================================
     NAVEGACIÓN LANDING ↔ FORMULARIO
     ========================================================== */
  // Plazas libres y plazo, leídos de la base de datos
  let closed = false;
  // Pone las plazas libres en el texto del inicio, en la cifra grande de debajo de los platos y en el cierre
  function pintarPlazas(data) {
    const libres = Math.max(0, data.max_plazas - data.ocupadas);
    if (data.abierto) {
      $('#plazasText').textContent = libres ? `Quedan ${libres} de ${data.max_plazas} plazas` : 'Plazas completas · lista de espera';
      const [l1, l2] = libres > 1 ? [`Quedan ${libres} plazas.`, 'Una es tuya']
        : libres === 1 ? ['Queda 1 plaza.', 'Puede ser tuya']
          : ['Plazas completas.', 'Queda la lista de espera'];
      $('#closeL1').textContent = l1;
      $('#closeL2').textContent = l2;
    }
    if (!data.abierto && !data.aun_no) return; // ya cerrada: se queda el «80 plazas» fijo
    const n = $('#plazasN');
    n.dataset.count = libres;
    n.textContent = libres;
    $('#plazasL').textContent = libres === 1 ? 'plaza libre' : 'plazas libres';
  }
  if (sb) {
    sb.rpc('estado_concurso').then(({ data }) => {
      if (!data) return;
      pintarPlazas(data);
      if (data.abierto) {
        // Se vuelve a mirar cada minuto (y al volver a la pestaña) para que la cifra baje sola
        const refrescar = () => {
          if (document.hidden) return;
          sb.rpc('estado_concurso').then(({ data: d }) => { if (d && d.abierto) pintarPlazas(d); }, () => {});
        };
        setInterval(refrescar, 60000);
        document.addEventListener('visibilitychange', refrescar);
        return;
      }
      const t = $('#plazasText');
      closed = true;
      const label = data.aun_no ? 'Abre el 15 de diciembre' : 'Inscripción cerrada';
      t.textContent = label;
      $$('a[href="#registro"]').forEach((a) => {
        a.removeAttribute('href'); a.classList.add('is-disabled'); a.setAttribute('aria-disabled', 'true');
        a.firstChild.textContent = a.dataset.short ? (data.aun_no ? 'Abre el 15 dic' : 'Cerrada') : label;
      });
      route();
    }, () => { /* sin conexión: la landing se queda con el texto fijo */ });
  }

  let onFormNow = null;
  function route() {
    // Enlace de cambios del email: se guarda en la pestaña y se quita de la barra de direcciones
    const tk = !DEMO && sb ? tokenEnHash() : null;
    if (tk) {
      try { sessionStorage.setItem(EDIT_KEY, tk); } catch { /* sin almacenamiento */ }
      history.replaceState(null, '', location.pathname + location.search + '#registro');
      editToken = tk;
    }
    const onForm = location.hash === '#registro' && (!closed || !!editToken || current === 5);
    if (!onForm && editToken) endEdit();
    landing.hidden = onForm;
    formView.hidden = !onForm;
    const changed = onForm !== onFormNow;
    onFormNow = onForm;
    if (changed && onForm) showStep(current === 5 ? 1 : current, false);
    if (tk || (changed && onForm && editToken && !edit)) startEdit(editToken);
    if (!changed) return;
    const sec = !onForm && location.hash.slice(1);
    if (sec && document.getElementById(sec)) requestAnimationFrame(() => { goTo(sec, false); markActive(); });
    else window.scrollTo(0, 0);
    setMenu(false);
  }
  window.addEventListener('hashchange', route);
  route();
})();

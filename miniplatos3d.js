/* Miniplatos en 3D de la portada.
   Cada miniplato es un modelo .glb de la carpeta modelos-miniplatos. Mientras se descarga (o si falla) se ve
   su imagen .webp, que ocupa exactamente el mismo sitio. La posición, el tamaño, el flotado y el
   desenfoque los sigue poniendo styles.css: aquí solo se dibuja el miniplato y se le hace girar un poco. */
import * as THREE from './vendor/three/build/three.module.min.js';
import { GLTFLoader } from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/three/examples/jsm/libs/meshopt_decoder.module.js';

const LIENZO = 1024;          // tamaño máximo, en píxeles, al que se dibuja un miniplato
const MARGEN = 1.28;          // el lienzo de cada miniplato es un 28 % mayor que su caja, para que al girar no se corte
const FOV = 22;

export function iniciar({ items, hero, carpeta = 'modelos-miniplatos/', version = '', alProgresar = () => {} }) {
  const movil = matchMedia('(max-width: 760px)').matches;
  const dpr = Math.min(devicePixelRatio || 1, movil ? 1.5 : 2);
  const fps = 30;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (e) {
    alProgresar(1, 1); return null;             // sin WebGL: se quedan las imágenes
  }
  renderer.setPixelRatio(1);
  renderer.setSize(LIENZO, LIENZO, false);
  renderer.setClearColor(0x000000, 0);
  renderer.setScissorTest(true);
  const gl = renderer.domElement;

  // Luz cálida y suave: un cielo claro que rellena y un foco de arriba a la izquierda que da brillo y volumen
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0xf1e2d0, 2.35));
  const foco = new THREE.DirectionalLight(0xffe9cf, 1.25);
  foco.position.set(-1.6, 2.2, 3);
  scene.add(foco);
  const camera = new THREE.PerspectiveCamera(FOV, 1, .1, 50);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let hechos = 0, pedidos = 0, vivo = true;

  function cargar(it) {
    if (it.estado) return;
    it.estado = 'cargando'; pedidos++;
    alProgresar(hechos, pedidos);
    loader.load(carpeta + it.slug + '.glb' + version, (gltf) => {
      const raiz = gltf.scene;
      raiz.traverse((o) => {
        if (!o.isMesh) return;
        const mapa = o.material.map;
        if (mapa) mapa.anisotropy = 4;
        o.material = new THREE.MeshStandardMaterial({
          map: mapa, roughness: .58, metalness: 0,
          transparent: true, alphaTest: .02, side: THREE.DoubleSide,
        });
      });
      // Centro y escala comunes: el lado largo mide 1
      const caja = new THREE.Box3().setFromObject(raiz);
      const tam = caja.getSize(new THREE.Vector3()), centro = caja.getCenter(new THREE.Vector3());
      const giro = new THREE.Group();
      raiz.position.sub(centro);
      giro.add(raiz);
      giro.scale.setScalar(1 / Math.max(tam.x, tam.y));
      giro.visible = false;
      scene.add(giro);
      it.modelo = giro;
      it.alto = tam.y / Math.max(tam.x, tam.y);
      it.ctx = it.canvas.getContext('2d');
      it.estado = 'listo';
      hechos++; alProgresar(hechos, pedidos);
    }, undefined, () => {
      it.estado = 'fallo';                        // se queda con su imagen
      hechos++; alProgresar(hechos, pedidos);
    });
  }

  // Solo se descargan los miniplatos que se ven en esta pantalla
  const cargarVisibles = () => items.forEach((it) => { if (it.canvas.clientWidth > 0) cargar(it); });
  cargarVisibles();
  let tr = 0;
  addEventListener('resize', () => { clearTimeout(tr); tr = setTimeout(cargarVisibles, 300); }, { passive: true });

  // Movimiento: ratón (ordenador), scroll y un vaivén lento
  let mx = 0, my = 0, cx = 0, cy = 0;
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    mx = (e.clientX / innerWidth - .5) * 2; my = (e.clientY / innerHeight - .5) * 2;
  }, { passive: true });

  let enPantalla = true;
  new IntersectionObserver(([e]) => { enPantalla = e.isIntersecting; }).observe(hero);

  let ultimo = 0;
  function cuadro(t) {
    if (!vivo) return;
    requestAnimationFrame(cuadro);
    if (!enPantalla || document.hidden || t - ultimo < 1000 / fps - 2) return;
    ultimo = t;
    cx += (mx - cx) * .08; cy += (my - cy) * .08;
    const sy = Math.min(scrollY / innerHeight, 1);

    for (const it of items) {
      if (it.estado !== 'listo') continue;
      const cw = it.canvas.clientWidth, ch = it.canvas.clientHeight;
      if (!cw) continue;
      const w = Math.min(LIENZO, Math.round(cw * dpr)), h = Math.min(LIENZO, Math.round(ch * dpr));
      if (it.canvas.width !== w || it.canvas.height !== h) { it.canvas.width = w; it.canvas.height = h; }

      const k = it.giro, f = it.fase;
      const vaiven = movil ? 1.7 : 1;
      it.modelo.rotation.y = (cx * .34 + Math.sin(t * .00062 + f) * .085 * vaiven) * k;
      it.modelo.rotation.x = (cy * .22 + Math.cos(t * .00048 + f * 1.7) * .06 * vaiven + sy * .5) * k;

      camera.aspect = w / h;
      camera.position.set(0, 0, MARGEN * it.alto / (2 * Math.tan(FOV * Math.PI / 360)));
      camera.updateProjectionMatrix();
      renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h);
      it.modelo.visible = true;
      renderer.render(scene, camera);
      it.modelo.visible = false;
      it.ctx.clearRect(0, 0, w, h);
      it.ctx.drawImage(gl, 0, LIENZO - h, w, h, 0, 0, w, h);
      if (!it.visto) { it.visto = true; it.caja.classList.add('is-3d'); }
    }
  }
  requestAnimationFrame(cuadro);

  // Si el navegador retira el 3D (poca memoria), vuelven las imágenes
  gl.addEventListener('webglcontextlost', () => {
    vivo = false;
    items.forEach((it) => it.caja.classList.remove('is-3d'));
  });
  return { parar() { vivo = false; } };
}

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// The chapel in 3D (model rebuilt in Blender from a video and 8 photos, repository « cappella »). Same viewer as cappella/out,
// with three.js served by the site instead of a CDN. Coordinates: x across the nave (±3 m), z from the back wall (0) to the apse
// (-13.6), y up. Weak devices (few cores or little memory) skip the glow and the floor reflection.

const EYE = 1.6;
const BOUNDS = { x: 2.55, zNear: -0.6, zFar: -12.2 };
export const VIEWS = {
  entree: { label: 'Entrée', p: [0, EYE, -1.0], yaw: 0, pitch: 0.12 },
  autel: { label: 'Autel', p: [0, EYE, -9.4], yaw: 0, pitch: 0.16 },
  chaire: { label: 'Chaire', p: [-0.6, EYE, -6.6], yaw: -0.72, pitch: 0.2 },
  orgue: { label: 'Orgue', p: [0.3, EYE, -9.5], yaw: Math.PI, pitch: 0.28 },
  voute: { label: 'Voûte', p: [0, EYE, -5.5], yaw: 0, pitch: 1.25 },
};

const weak = () => (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3;

// Polished cement tiles: a faint real-time mirror of the chapel on top of the floor texture.
const FloorShader = {
  name: 'FloorReflection',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, opacity: { value: 0.2 } },
  vertexShader: Reflector.ReflectorShader.vertexShader,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float opacity; varying vec4 vUv;
    #include <logdepthbuf_pars_fragment>
    void main() {
      #include <logdepthbuf_fragment>
      vec4 base = texture2DProj(tDiffuse, vUv);
      gl_FragColor = vec4(base.rgb, opacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// Starts the viewer in `stage` and loads the model; returns goTo(view name) and dispose().
export function startChapel(stage, { model, onProgress, onReady, onError }) {
  const light = weak();
  const size = () => [stage.clientWidth || innerWidth, stage.clientHeight || innerHeight];
  const [width, height] = size();
  const renderer = new THREE.WebGLRenderer({ antialias: !light });
  renderer.setPixelRatio(Math.min(devicePixelRatio, light ? 1 : 1.5));
  renderer.setSize(width, height);
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14161c);
  const cam = new THREE.PerspectiveCamera(70, width / height, 0.05, 60);
  const view = { yaw: 0, pitch: 0.12 };
  cam.position.set(...VIEWS.entree.p);
  const pickables = [];

  let composer = null;
  if (!light) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, cam));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(width, height), 0.5, 0.55, 0.8));
    composer.addPass(new OutputPass());
  }

  const addFloorMirror = () => {
    const q = Math.min(devicePixelRatio, 1.5) * 0.5;
    const mirror = new Reflector(new THREE.PlaneGeometry(6, 11.1), { textureWidth: Math.round(width * q), textureHeight: Math.round(height * q), clipBias: 0.003, shader: FloorShader });
    mirror.material.transparent = true;
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.set(0, 0.004, -5.55);
    scene.add(mirror);
  };

  const applyView = () => {
    view.pitch = Math.max(-1.35, Math.min(1.4, view.pitch));
    cam.position.x = Math.max(-BOUNDS.x, Math.min(BOUNDS.x, cam.position.x));
    cam.position.z = Math.max(BOUNDS.zFar, Math.min(BOUNDS.zNear, cam.position.z));
    cam.rotation.set(view.pitch, view.yaw, 0, 'YXZ');
  };

  // The lighting is baked in the textures: unlit materials show them as they are; lamps without texture glow.
  const toUnlit = root => {
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    root.traverse(object => {
      if (!object.isMesh) return;
      const old = object.material;
      const texture = old.emissiveMap || old.map;
      const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      if (texture) { texture.anisotropy = maxAniso; material.map = texture; } else material.color.copy(old.emissive).multiplyScalar(old.emissiveIntensity || 1);
      if (old.aoMap) { material.aoMap = old.aoMap; material.aoMapIntensity = 0.9; }
      object.material = material;
      pickables.push(object);
    });
  };

  let tween = null;
  const goTo = (target, ms = 1100) => {
    const from = { p: cam.position.clone(), yaw: view.yaw, pitch: view.pitch };
    const turn = Math.atan2(Math.sin(target.yaw - from.yaw), Math.cos(target.yaw - from.yaw));
    tween = { from, to: { p: new THREE.Vector3(...target.p), yaw: from.yaw + turn, pitch: target.pitch }, t0: performance.now(), ms };
  };
  const stepTween = now => {
    if (!tween) return;
    const k = Math.min(1, (now - tween.t0) / tween.ms);
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    cam.position.lerpVectors(tween.from.p, tween.to.p, e);
    view.yaw = tween.from.yaw + (tween.to.yaw - tween.from.yaw) * e;
    view.pitch = tween.from.pitch + (tween.to.pitch - tween.from.pitch) * e;
    if (k === 1) tween = null;
  };
  const walkForward = distance => {
    tween = null;
    cam.position.x -= Math.sin(view.yaw) * distance;
    cam.position.z -= Math.cos(view.yaw) * distance;
  };
  const ray = new THREE.Raycaster();
  const walkTo = (clientX, clientY) => {
    const box = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1), cam);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (!hit) return;
    const point = hit.point.clone();
    if (point.y > 0.6) { // a wall or the vault: stop a little before it
      const direction = point.clone().sub(cam.position).setY(0);
      const length = Math.max(0, direction.length() - 1.4);
      point.copy(cam.position).add(direction.normalize().multiplyScalar(length));
    }
    goTo({ p: [point.x, EYE, point.z], yaw: view.yaw, pitch: view.pitch }, 700);
  };

  // Pointer: drag to look, tap / double click to walk, pinch or wheel to move; arrows or WASD on a keyboard.
  const points = new Map();
  let drag = null;
  let pinch = null;
  const canvas = renderer.domElement;
  const down = event => {
    canvas.setPointerCapture(event.pointerId);
    points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (points.size === 1) drag = { moved: 0, t: performance.now(), type: event.pointerType };
    if (points.size === 2) { const [a, b] = [...points.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); drag = null; }
  };
  const move = event => {
    if (!points.has(event.pointerId)) return;
    const previous = points.get(event.pointerId);
    points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch !== null && points.size === 2) {
      const [a, b] = [...points.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      walkForward((distance - pinch) * 0.012);
      pinch = distance;
      return;
    }
    if (!drag) return;
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    tween = null;
    const speed = event.pointerType === 'touch' ? 0.006 : 0.004;
    view.yaw += dx * speed;
    view.pitch += dy * speed;
  };
  const up = event => {
    points.delete(event.pointerId);
    if (points.size < 2) pinch = null;
    if (drag && event.type === 'pointerup' && drag.type === 'touch' && drag.moved < 8 && performance.now() - drag.t < 300) walkTo(event.clientX, event.clientY);
    if (points.size === 0) drag = null;
  };
  const double = event => walkTo(event.clientX, event.clientY);
  const wheel = event => { event.preventDefault(); walkForward(-Math.sign(event.deltaY) * 0.5); };
  const keys = new Set();
  const keyDown = event => keys.add(event.key.toLowerCase());
  const keyUp = event => keys.delete(event.key.toLowerCase());
  const stepKeys = dt => {
    const forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    const turn = (keys.has('a') || keys.has('arrowleft') ? 1 : 0) - (keys.has('d') || keys.has('arrowright') ? 1 : 0);
    if (forward) walkForward(forward * 2.2 * dt);
    if (turn) { tween = null; view.yaw += turn * 1.4 * dt; }
  };
  const resize = () => {
    const [w, h] = size();
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer?.setSize(w, h);
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('dblclick', double);
  canvas.addEventListener('wheel', wheel, { passive: false });
  addEventListener('keydown', keyDown);
  addEventListener('keyup', keyUp);
  addEventListener('resize', resize);

  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    stepTween(now);
    stepKeys(dt);
    applyView();
    if (composer) composer.render(); else renderer.render(scene, cam);
  });

  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(model, gltf => {
    toUnlit(gltf.scene);
    scene.add(gltf.scene);
    if (!light) addFloorMirror();
    onReady?.();
  }, progress => { if (progress.total) onProgress?.(progress.loaded / progress.total); }, error => onError?.(error));

  return {
    goTo: name => VIEWS[name] && goTo(VIEWS[name]),
    dispose: () => {
      renderer.setAnimationLoop(null);
      removeEventListener('keydown', keyDown);
      removeEventListener('keyup', keyUp);
      removeEventListener('resize', resize);
      scene.traverse(object => { object.geometry?.dispose(); object.material?.map?.dispose(); object.material?.dispose?.(); });
      composer?.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

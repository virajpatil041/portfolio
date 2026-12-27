// Source for viewer3d.js. Rebuild (needs `npm i three esbuild`):
//   npx esbuild src/viewer3d.src.js --bundle --minify --format=esm --outfile=viewer3d.js
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const MODEL_URL = "models/gearbox.stl";
const ISO_DIR = new THREE.Vector3(1, 0.75, 1.05).normalize();
const SIDE_DIR = new THREE.Vector3(1, 0.12, 0.0).normalize();
const TOP_DIR = new THREE.Vector3(0.35, 1, 0.45).normalize();

const $ = (id) => document.getElementById(id);
const modal = $("cad-modal");
const openBtn = $("open-3d-modal");
const closeBtn = $("close-3d-modal");
const loadingEl = $("cad-loading");
const mainCanvas = $("cad-3d-canvas");
const toggleRotateBtn = $("toggle-rotate-btn");
const toggleWireBtn = $("toggle-wire-btn");
const resetViewBtn = $("reset-view-btn");
const previewBtns = document.querySelectorAll(".cad-preview-card");

let model = null; // { geometry, edges, radius, height }
let main = null; // main viewer state
let animId = null;
let autoRotate = true;
let wireframe = false;
let pendingView = "iso";

const MAT = {
  solid: () => new THREE.MeshStandardMaterial({ color: 0xd9d3cb, metalness: 0.45, roughness: 0.38, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
  ghost: () => new THREE.MeshBasicMaterial({ color: 0x3a1022, transparent: true, opacity: 0.28, depthWrite: false }),
  edgeDark: () => new THREE.LineBasicMaterial({ color: 0x3a2a30, transparent: true, opacity: 0.55 }),
  edgeLight: () => new THREE.LineBasicMaterial({ color: 0xf5f0eb }),
};

function addStudioLights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x4a2a34, 0.9));
  const key = new THREE.DirectionalLight(0xfff5eb, 2.0);
  key.position.set(3, 5, 4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xe2a856, 0.8);
  fill.position.set(-4, 1, 3);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 0.9);
  rim.position.set(-2, 3, -5);
  scene.add(rim);
}

// Centre, scale to a unit-ish size, stand it up (CAD Z-up -> viewer Y-up), smooth curved faces.
function prepareModel(geometry) {
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  const c = new THREE.Vector3();
  geometry.boundingBox.getCenter(c);
  geometry.translate(-c.x, -c.y, -c.z);
  const size = new THREE.Vector3();
  geometry.boundingBox.getSize(size);
  const s = 2.4 / (Math.max(size.x, size.y, size.z) || 1);
  geometry.scale(s, s, s);
  geometry.deleteAttribute("normal");
  const smooth = toCreasedNormals(geometry, THREE.MathUtils.degToRad(35));
  smooth.computeBoundingBox();
  smooth.computeBoundingSphere();
  const edges = new THREE.EdgesGeometry(smooth, 30);
  const wireEdges = new THREE.EdgesGeometry(smooth, 4);
  return {
    geometry: smooth,
    edges,
    wireEdges,
    radius: smooth.boundingSphere.radius,
    height: smooth.boundingBox.max.y - smooth.boundingBox.min.y,
    floor: smooth.boundingBox.min.y,
  };
}

function distanceToFit(camera, radius, margin = 1.12) {
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  return (radius / Math.sin(Math.min(vFov, hFov) / 2)) * margin;
}

function buildModelGroup(mode) {
  const group = new THREE.Group();
  const wire = mode === "wire";
  group.add(new THREE.Mesh(model.geometry, wire ? MAT.ghost() : MAT.solid()));
  group.add(new THREE.LineSegments(wire ? model.wireEdges : model.edges, wire ? MAT.edgeLight() : MAT.edgeDark()));
  return group;
}

/* ---------- Preview cards (one shared renderer, painted into each card's canvas) ---------- */
let previewRenderer = null;

function renderPreview(canvasId, dir, mode) {
  const canvas = $(canvasId);
  if (!canvas || !model) return;
  const w = Math.max(240, Math.round(canvas.clientWidth || 300));
  const h = Math.max(320, Math.round(canvas.clientHeight || 400));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  if (!previewRenderer) {
    previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  }
  previewRenderer.setPixelRatio(dpr);
  previewRenderer.setSize(w, h, false);

  const scene = new THREE.Scene();
  addStudioLights(scene);
  scene.add(buildModelGroup(mode));

  const camera = new THREE.PerspectiveCamera(32, w / h, 0.1, 100);
  const dist = distanceToFit(camera, model.radius, 1.1);
  camera.position.copy(dir).multiplyScalar(dist);
  camera.lookAt(0, 0, 0);
  // the caption bar covers the bottom ~36px: nudge the model up so it sits centred in the visible area
  camera.setViewOffset(w, h, 0, 18, w, h);

  // dark studio backdrop behind the model
  previewRenderer.setClearColor(0x14080d, 1);
  previewRenderer.render(scene, camera);

  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(canvas.width / 2, canvas.height * 0.42, 10, canvas.width / 2, canvas.height * 0.42, canvas.height * 0.75);
  g.addColorStop(0, "#2d0f1b");
  g.addColorStop(1, "#0b0407");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // re-render with transparent background so the gradient shows through
  previewRenderer.setClearColor(0x000000, 0);
  previewRenderer.render(scene, camera);
  ctx.drawImage(previewRenderer.domElement, 0, 0, canvas.width, canvas.height);

  scene.traverse((o) => {
    if (o.material) o.material.dispose();
  });
}

function renderAllPreviews() {
  renderPreview("preview-iso", ISO_DIR, "solid");
  renderPreview("preview-front", SIDE_DIR, "solid");
  renderPreview("preview-wire", TOP_DIR, "wire");
}

/* ---------- Main 360° viewer ---------- */
function sizeMain() {
  if (!main) return;
  const wrap = mainCanvas.parentElement;
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  if (!w || !h) return;
  main.camera.aspect = w / h;
  main.camera.updateProjectionMatrix();
  main.renderer.setSize(w, h, false);
}

function initMain() {
  if (main || !mainCanvas) return;
  const renderer = new THREE.WebGLRenderer({ canvas: mainCanvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  addStudioLights(scene);
  const camera = new THREE.PerspectiveCamera(40, 1.6, 0.1, 100);
  const controls = new OrbitControls(camera, mainCanvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.autoRotate = autoRotate;
  controls.autoRotateSpeed = 1.8;
  controls.minDistance = 1.2;
  controls.maxDistance = 12;
  main = { renderer, scene, camera, controls, group: null, grid: null };
  sizeMain();
  if (model) attachModelToMain();
}

function attachModelToMain() {
  if (!main || !model) return;
  if (main.group) main.scene.remove(main.group);
  main.group = buildModelGroup(wireframe ? "wire" : "solid");
  main.scene.add(main.group);
  if (!main.grid) {
    main.grid = new THREE.GridHelper(7, 20, 0x800020, 0x3b1824);
    main.scene.add(main.grid);
  }
  main.grid.position.y = model.floor - 0.02;
  if (loadingEl) loadingEl.hidden = true;
}

function setCamera(dir) {
  if (!main || !model) return;
  const dist = distanceToFit(main.camera, model.radius, 1.35);
  main.camera.position.copy(dir).multiplyScalar(dist);
  main.controls.target.set(0, 0, 0);
  main.controls.update();
}

function setWire(on) {
  wireframe = on;
  if (toggleWireBtn) toggleWireBtn.textContent = on ? "Shaded" : "Wireframe";
  attachModelToMain();
}

function animate() {
  if (!modal || modal.hidden || !main) return;
  animId = requestAnimationFrame(animate);
  main.controls.update();
  main.renderer.render(main.scene, main.camera);
}

function openModal(view = "iso") {
  if (!modal) return;
  pendingView = view;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  initMain();
  sizeMain();
  wireframe = view === "wire";
  if (toggleWireBtn) toggleWireBtn.textContent = wireframe ? "Shaded" : "Wireframe";
  if (model) {
    attachModelToMain();
    setCamera(view === "front" ? SIDE_DIR : view === "wire" ? TOP_DIR : ISO_DIR);
  }
  cancelAnimationFrame(animId);
  animate();
}

function closeModal() {
  if (!modal) return;
  modal.hidden = true;
  document.body.style.overflow = "";
  cancelAnimationFrame(animId);
}

openBtn?.addEventListener("click", () => openModal("iso"));
closeBtn?.addEventListener("click", closeModal);
previewBtns.forEach((b) => b.addEventListener("click", () => openModal(b.dataset.view || "iso")));
modal?.addEventListener("click", (e) => {
  if (e.target === modal) closeModal();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modal && !modal.hidden) closeModal();
});
window.addEventListener("resize", () => {
  if (modal && !modal.hidden) sizeMain();
});

toggleRotateBtn?.addEventListener("click", () => {
  autoRotate = !autoRotate;
  if (main) main.controls.autoRotate = autoRotate;
  toggleRotateBtn.textContent = `Auto-Rotate: ${autoRotate ? "ON" : "OFF"}`;
});
toggleWireBtn?.addEventListener("click", () => setWire(!wireframe));
resetViewBtn?.addEventListener("click", () => setCamera(ISO_DIR));

/* ---------- Load the STL exported from Industrial Gearbox Assembly.dwg ---------- */
new STLLoader().load(
  MODEL_URL,
  (geometry) => {
    model = prepareModel(geometry);
    try {
      renderAllPreviews();
    } catch (err) {
      console.error("Preview render failed", err);
    }
    if (modal && !modal.hidden) {
      initMain();
      attachModelToMain();
      setCamera(pendingView === "front" ? SIDE_DIR : pendingView === "wire" ? TOP_DIR : ISO_DIR);
      animate();
    }
  },
  undefined,
  () => {
    if (loadingEl) loadingEl.textContent = "Could not load 3D model.";
  }
);

// =========================================================
// 8. SCENE 3D VRM & ANIMATIONS CORPORELLES / FACIALES / VEILLE
// =========================================================
window.isSpeaking = window.isSpeaking || false;
window.isListening = window.isListening || false;
window.isMusicPlaying = window.isMusicPlaying || false;
window.autoStandby = (typeof window.autoStandby !== 'undefined') ? window.autoStandby : true;
window.awakeUntil = window.awakeUntil || 0;
window.isNightMode = window.isNightMode || false;
window.currentAnim = window.currentAnim || null;
window.animStartTime = window.animStartTime || 0;
window.animDuration = window.animDuration || 0;
window.nextIdleAnimTime = window.nextIdleAnimTime || 6.0;
window.lastIdlePick = window.lastIdlePick || '';

if (typeof window.triggerAnimation !== 'function') {
  window.triggerAnimation = function(name, durationSec) {
    window.currentAnim = name;
    window.animStartTime = performance.now() / 1000;
    window.animDuration = durationSec || 2.4;
  };
}

const stageEl = document.getElementById('stage');
const statusElSafe = document.getElementById('status');

const GLTFLoaderCtor = THREE.GLTFLoader || window.GLTFLoader;
const VrmNs = window.THREE_VRM || THREE;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.1, 20);
camera.position.set(0, 0.72, 3.67);
camera.lookAt(0, 0.68, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.localClippingEnabled = true;
if (stageEl) stageEl.appendChild(renderer.domElement);

window.addEventListener('beforeunload', () => {
  try { renderer.dispose(); renderer.forceContextLoss(); } catch (e) {}
});

// Luminosite de base (mode jour)
const ambientLight = new THREE.AmbientLight(0x6e9cd4, 0.65);
scene.add(ambientLight);
const dirLight = new THREE.DirectionalLight(0x8cb8eb, 0.55);
dirLight.position.set(1, 2.5, 2);
scene.add(dirLight);

function getNightModeState() {
  if (typeof window.isNightMode !== 'undefined') return Boolean(window.isNightMode);
  return localStorage.getItem('miku_night_mode') === 'on';
}

// =========================================================
// RUBAN HORAIRE HOLOGRAPHIQUE 3D ORBITAL (MODE NUIT UNIQUEMENT)
// =========================================================
const clockCanvas = document.createElement('canvas');
clockCanvas.width = 2048;
clockCanvas.height = 192;
const clockCtx = clockCanvas.getContext('2d');

const clockTexture = new THREE.CanvasTexture(clockCanvas);
clockTexture.wrapS = THREE.RepeatWrapping;
clockTexture.wrapT = THREE.ClampToEdgeWrapping;
clockTexture.minFilter = THREE.LinearFilter;

const clockBandMat = new THREE.MeshBasicMaterial({
  map: clockTexture,
  transparent: true,
  opacity: 0.42,
  side: THREE.DoubleSide,
  depthWrite: false,
  blending: THREE.AdditiveBlending
});

const clockBandGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.125, 96, 1, true);
const clockBandMesh = new THREE.Mesh(clockBandGeo, clockBandMat);
clockBandMesh.position.y = 0.08;
clockBandMesh.rotation.z = 0.04;
clockBandMesh.visible = getNightModeState();
scene.add(clockBandMesh);

let lastClockStamp = '';
function update3DClockTexture(forceRedraw) {
  if (!getNightModeState()) return;
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const dateStr = now.toLocaleDateString('fr-FR', {
    weekday: 'short', day: 'numeric', month: 'short'
  }).toUpperCase();

  const stamp = hh + ':' + mm + ':' + ss + '|' + dateStr;
  if (!forceRedraw && stamp === lastClockStamp) return;
  lastClockStamp = stamp;

  const w = clockCanvas.width;
  const h = clockCanvas.height;
  clockCtx.clearRect(0, 0, w, h);

  const mainColor = '#2b558a';
  const subColor = '#4c78ad';

  clockCtx.strokeStyle = mainColor;
  clockCtx.lineWidth = 3;
  clockCtx.globalAlpha = 0.45;
  clockCtx.beginPath();
  clockCtx.moveTo(0, 12);
  clockCtx.lineTo(w, 12);
  clockCtx.moveTo(0, h - 12);
  clockCtx.lineTo(w, h - 12);
  clockCtx.stroke();
  clockCtx.globalAlpha = 1.0;

  clockCtx.textAlign = 'center';
  clockCtx.textBaseline = 'middle';
  clockCtx.shadowColor = mainColor;
  clockCtx.shadowBlur = 6;

  for (let i = 0; i < 2; i++) {
    const cx = w * (0.25 + i * 0.5);

    clockCtx.font = 'bold 74px system-ui, -apple-system, sans-serif';
    clockCtx.fillStyle = '#8cb4e0';
    clockCtx.fillText(hh + ':' + mm + ':' + ss, cx - 150, h * 0.52);

    clockCtx.font = 'bold 38px system-ui, -apple-system, sans-serif';
    clockCtx.fillStyle = subColor;
    clockCtx.fillText('•  ' + dateStr, cx + 195, h * 0.53);
  }

  clockTexture.needsUpdate = true;
}
update3DClockTexture(true);

// =========================================================
// PARTICULES HOLOGRAPHIQUES "z Z z" AU-DESSUS DE LA TETE
// =========================================================
function createZzzTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#3a6ea8';
  ctx.shadowBlur = 12;
  ctx.font = 'italic bold 82px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#89b4e3';
  ctx.fillText('Z', 64, 68);
  return new THREE.CanvasTexture(c);
}

const zzzTexture = createZzzTexture();
const zzzSprites = new Array();
for (let i = 0; i < 3; i++) {
  const mat = new THREE.SpriteMaterial({
    map: zzzTexture,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const spr = new THREE.Sprite(mat);
  spr.visible = false;
  scene.add(spr);
  zzzSprites.push({
    sprite: spr,
    phaseOffset: i / 3
  });
}

window.updateSceneLighting = function(night) {
  clockBandMesh.visible = Boolean(night);
  if (night) {
    ambientLight.color.setHex(0x3a5d8a);
    ambientLight.intensity = 0.24;
    dirLight.color.setHex(0x4c76ad);
    dirLight.intensity = 0.18;
    update3DClockTexture(true);
  } else {
    ambientLight.color.setHex(0x6e9cd4);
    ambientLight.intensity = 0.65;
    dirLight.color.setHex(0x8cb8eb);
    dirLight.intensity = 0.55;
    for (let i = 0; i < zzzSprites.length; i++) {
      zzzSprites.at(i).sprite.visible = false;
    }
  }
};
window.updateSceneLighting(getNightModeState());

const ringInner = new THREE.Mesh(
  new THREE.RingGeometry(0.34, 0.37, 64),
  new THREE.MeshBasicMaterial({ color: 0x00d9ff, side: THREE.DoubleSide })
);
ringInner.rotation.x = -Math.PI / 2;
ringInner.position.y = 0.005;
scene.add(ringInner);

const ringOuter = new THREE.Mesh(
  new THREE.RingGeometry(0.43, 0.45, 64),
  new THREE.MeshBasicMaterial({ color: 0x0077ff, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
);
ringOuter.rotation.x = -Math.PI / 2;
ringOuter.position.y = 0.003;
scene.add(ringOuter);

// =========================================================
// BARRE DE PROGRESSION HOLOGRAPHIQUE AU SOL (0% -> 100%)
// =========================================================
const loadProgressGroup = new THREE.Group();
scene.add(loadProgressGroup);

// Arc lumineux qui se remplit de 0 a 360 degres sur le cercle au sol
const loadArcMat = new THREE.MeshBasicMaterial({
  color: 0x00ffff,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.9
});
let loadArcMesh = new THREE.Mesh(
  new THREE.RingGeometry(0.375, 0.425, 64, 1, Math.PI / 2, 0.01),
  loadArcMat
);
loadArcMesh.rotation.x = -Math.PI / 2;
loadArcMesh.position.y = 0.006;
loadProgressGroup.add(loadArcMesh);

// Disque central affichant le pourcentage en hologramme HD au sol
const loadTextCanvas = document.createElement('canvas');
loadTextCanvas.width = 1024;
loadTextCanvas.height = 1024;
const loadTextCtx = loadTextCanvas.getContext('2d');

const loadTextTexture = new THREE.CanvasTexture(loadTextCanvas);
loadTextTexture.generateMipmaps = false;
loadTextTexture.minFilter = THREE.LinearFilter;
loadTextTexture.magFilter = THREE.LinearFilter;
loadTextTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

const loadTextPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(0.64, 0.64),
  new THREE.MeshBasicMaterial({
    map: loadTextTexture,
    transparent: true,
    opacity: 1.0,
    depthWrite: false
  })
);
loadTextPlane.rotation.x = -Math.PI / 2;
loadTextPlane.position.y = 0.008;
loadProgressGroup.add(loadTextPlane);

function updateFloorLoadingProgress(pct) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));

  // 1. Mise a jour de l'arc circulaire au sol
  const angle = Math.max(0.01, (clamped / 100) * Math.PI * 2);
  if (loadArcMesh.geometry) loadArcMesh.geometry.dispose();
  loadArcMesh.geometry = new THREE.RingGeometry(0.375, 0.425, 96, 1, Math.PI / 2, -angle);

  // 2. Mise a jour du texte HD au centre du cercle au sol
  loadTextCtx.clearRect(0, 0, 1024, 1024);
  loadTextCtx.textAlign = 'center';
  loadTextCtx.textBaseline = 'middle';

  // Contour sombre fin pour detacher nettement les lettres sans halo baveux
  loadTextCtx.lineJoin = 'round';
  loadTextCtx.strokeStyle = 'rgba(0, 15, 35, 0.85)';
  loadTextCtx.lineWidth = 10;

  loadTextCtx.font = 'bold 210px system-ui, -apple-system, sans-serif';
  loadTextCtx.strokeText(clamped + '%', 512, 470);
  loadTextCtx.fillStyle = '#bff4ff';
  loadTextCtx.fillText(clamped + '%', 512, 470);

  loadTextCtx.font = 'bold 56px system-ui, -apple-system, sans-serif';
  loadTextCtx.lineWidth = 6;
  loadTextCtx.strokeText('CHARGEMENT MIKU', 512, 625);
  loadTextCtx.fillStyle = '#4cc9f0';
  loadTextCtx.fillText('CHARGEMENT MIKU', 512, 625);

  loadTextTexture.needsUpdate = true;
}
updateFloorLoadingProgress(0);

// =========================================================
// MATERIALISATION HOLOGRAPHIQUE LASER AU CHARGEMENT
// =========================================================
const spawnClipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
let spawnAnimActive = false;
let spawnAnimStart = 0;
const SPAWN_DURATION = 3.8; // Duree de la materialisation en secondes

const spawnGroup = new THREE.Group();
spawnGroup.visible = false;
scene.add(spawnGroup);

// 1. Anneau laser horizontal lumineux qui balaye Miku de bas en haut
const laserRingMat = new THREE.MeshBasicMaterial({
  color: 0x00ffff,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.95,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});
const laserRingMesh = new THREE.Mesh(
  new THREE.RingGeometry(0.24, 0.36, 64),
  laserRingMat
);
laserRingMesh.rotation.x = -Math.PI / 2;
spawnGroup.add(laserRingMesh);

// 2. Halo cylindrique fin autour du faisceau
const laserGlowMat = new THREE.MeshBasicMaterial({
  color: 0x38e8ff,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.35,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});
const laserGlowMesh = new THREE.Mesh(
  new THREE.CylinderGeometry(0.32, 0.32, 0.04, 64, 1, true),
  laserGlowMat
);
spawnGroup.add(laserGlowMesh);

// 3. Particules holographiques qui montent avec le laser
const SPAWN_PARTICLES = 60;
const spawnPosArr = new Float32Array(SPAWN_PARTICLES * 3);
const spawnSeeds = [];
for (let i = 0; i < SPAWN_PARTICLES; i++) {
  const angle = Math.random() * Math.PI * 2;
  const radius = 0.08 + Math.random() * 0.26;
  spawnPosArr[i * 3] = Math.cos(angle) * radius;
  spawnPosArr[i * 3 + 1] = 0;
  spawnPosArr[i * 3 + 2] = Math.sin(angle) * radius;
  spawnSeeds.push({
    angle: angle,
    radius: radius,
    lag: Math.random() * 0.25,
    speed: 0.8 + Math.random() * 0.6
  });
}
const spawnParticlesGeo = new THREE.BufferGeometry();
spawnParticlesGeo.setAttribute('position', new THREE.BufferAttribute(spawnPosArr, 3));
const spawnParticlesMat = new THREE.PointsMaterial({
  color: 0x7ef9ff,
  size: 0.018,
  transparent: true,
  opacity: 0.9,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});
const spawnParticlesMesh = new THREE.Points(spawnParticlesGeo, spawnParticlesMat);
spawnGroup.add(spawnParticlesMesh);

function applySpawnClipToVrm(vrmScene, planeOrNull) {
  if (!vrmScene) return;
  vrmScene.traverse((obj) => {
    if (obj.isMesh && obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        m.clippingPlanes = planeOrNull ? [planeOrNull] : null;
        m.needsUpdate = true;
      });
    }
  });
}

function startMikuLaserSpawn(vrmScene) {
  spawnClipPlane.constant = 0.0;
  applySpawnClipToVrm(vrmScene, spawnClipPlane);
  spawnGroup.visible = true;
  spawnAnimActive = true;
  spawnAnimStart = performance.now() / 1000;
}
// =========================================================
// EFFET HIVERNAL : NEIGE HOLOGRAPHIQUE (DECEMBRE / MANUEL)
// =========================================================
function createSnowFlakeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.45, 'rgba(190, 245, 255, 0.75)');
  grad.addColorStop(1, 'rgba(0, 217, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

const isDecemberAuto = (new Date().getMonth() === 11); // 11 = Decembre en JS
window.capsuleSnowEnabled = isDecemberAuto;

const SNOW_COUNT = 90;
const snowPositions = new Float32Array(SNOW_COUNT * 3);
const snowData = [];

for (let i = 0; i < SNOW_COUNT; i++) {
  const angle = Math.random() * Math.PI * 2;
  const radius = Math.sqrt(Math.random()) * 0.44; // Reparti dans le cylindre de la capsule
  const x = Math.cos(angle) * radius;
  const y = Math.random() * 1.65;
  const z = Math.sin(angle) * radius;
  snowPositions[i * 3] = x;
  snowPositions[i * 3 + 1] = y;
  snowPositions[i * 3 + 2] = z;
  snowData.push({
    baseX: x,
    baseZ: z,
    fallSpeed: 0.14 + Math.random() * 0.16,
    swaySpeed: 0.9 + Math.random() * 1.2,
    swayAmp: 0.015 + Math.random() * 0.025,
    phase: Math.random() * Math.PI * 2
  });
}

const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));

const snowMat = new THREE.PointsMaterial({
  map: createSnowFlakeTexture(),
  color: 0xdff8ff,
  size: 0.026,
  transparent: true,
  opacity: 0.82,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});

const snowPoints = new THREE.Points(snowGeo, snowMat);
snowPoints.visible = window.capsuleSnowEnabled;
scene.add(snowPoints);

window.setCapsuleSnow = function(active) {
  window.capsuleSnowEnabled = Boolean(active);
  snowPoints.visible = window.capsuleSnowEnabled;
};


// =========================================================
// EFFETS HOLOGRAPHIQUES POUR LA MUSIQUE (EGALISEUR + NOTES)
// =========================================================
const musicFxGroup = new THREE.Group();
musicFxGroup.visible = false;
scene.add(musicFxGroup);

// 1. Anneau egaliseur 3D de 24 barres autour du cercle au sol
const eqBars = [];
const EQ_BAR_COUNT = 24;
const eqBarGeo = new THREE.BoxGeometry(0.018, 1, 0.018);

for (let i = 0; i < EQ_BAR_COUNT; i++) {
  const angle = (i / EQ_BAR_COUNT) * Math.PI * 2;
  const radius = 0.47;
  const isPink = (i % 2 === 0);
  const mat = new THREE.MeshBasicMaterial({
    color: isPink ? 0xff44cc : 0x00e5ff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const bar = new THREE.Mesh(eqBarGeo, mat);
  bar.position.set(Math.cos(angle) * radius, 0.02, Math.sin(angle) * radius);
  bar.rotation.y = -angle;
  musicFxGroup.add(bar);
  eqBars.push({
    mesh: bar,
    phase: i * 0.55,
    speed: 6.5 + (i % 5) * 1.4
  });
}

// 2. Notes de musique holographiques flottantes
function createMusicNoteTexture(symbol, colorHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 14;
  ctx.font = 'bold 84px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = colorHex;
  ctx.fillText(symbol, 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

const noteTexCyan = createMusicNoteTexture('♪', '#38f2ff');
const noteTexPink = createMusicNoteTexture('♫', '#ff66d9');
const musicNotes = [];

for (let i = 0; i < 6; i++) {
  const mat = new THREE.SpriteMaterial({
    map: (i % 2 === 0) ? noteTexCyan : noteTexPink,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const spr = new THREE.Sprite(mat);
  musicFxGroup.add(spr);
  musicNotes.push({
    sprite: spr,
    offset: i / 6,
    angleOffset: (i / 6) * Math.PI * 2,
    radius: 0.34 + (i % 3) * 0.06
  });
}

let userYaw = 0, lastX = null, touchMoved = false, lastTap = 0;

renderer.domElement.addEventListener('touchstart', (e) => {
  if (e.touches.length === 1) {
    lastX = e.touches.item(0).clientX;
    touchMoved = false;
  }
  if (window.autoStandby && !window.isListening && !window.isSpeaking && typeof startStandbyMic === 'function') {
    startStandbyMic();
  }
});

renderer.domElement.addEventListener('touchmove', (e) => {
  if (e.touches.length === 1 && lastX !== null) {
    const cx = e.touches.item(0).clientX;
    const dx = cx - lastX;
    if (Math.abs(dx) > 4) touchMoved = true;
    userYaw += dx * 0.012;
    lastX = cx;
  }
});

renderer.domElement.addEventListener('touchend', () => {
  const now = Date.now();
  if (!touchMoved) {
    if (now - lastTap < 320) {
      const isClean = document.body.classList.toggle('fullscreen-clean');
      if (isClean && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else if (!isClean && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    } else {
      const tapAnims = ['wave', 'happyJump', 'winkCheer', 'handsOnHips', 'bow', 'idleHairTuck', 'idleDanceStep', 'idlePeekForward', 'idleGiggle'];
      const pick = tapAnims.at(Math.floor(Math.random() * tapAnims.length));
      window.triggerAnimation(pick, 2.4);
    }
  }
  lastTap = now;
  lastX = null;
});

function curlFinger(hum, fingerName, a1, a2, a3) {
  const l1 = hum.getNormalizedBoneNode('left' + fingerName + 'Proximal');
  const l2 = hum.getNormalizedBoneNode('left' + fingerName + 'Intermediate');
  const l3 = hum.getNormalizedBoneNode('left' + fingerName + 'Distal');
  if (l1) l1.rotation.z = -a1;
  if (l2) l2.rotation.z = -a2;
  if (l3) l3.rotation.z = -a3;

  const r1 = hum.getNormalizedBoneNode('right' + fingerName + 'Proximal');
  const r2 = hum.getNormalizedBoneNode('right' + fingerName + 'Intermediate');
  const r3 = hum.getNormalizedBoneNode('right' + fingerName + 'Distal');
  if (r1) r1.rotation.z = a1;
  if (r2) r2.rotation.z = a2;
  if (r3) r3.rotation.z = a3;
}

function relaxAllFingers(hum) {
  curlFinger(hum, 'Index', 0.25, 0.30, 0.20);
  curlFinger(hum, 'Middle', 0.32, 0.38, 0.25);
  curlFinger(hum, 'Ring', 0.38, 0.44, 0.30);
  curlFinger(hum, 'Little', 0.45, 0.50, 0.35);

  const lThumbM = hum.getNormalizedBoneNode('leftThumbMetacarpal');
  const lThumb1 = hum.getNormalizedBoneNode('leftThumbProximal');
  const lThumb2 = hum.getNormalizedBoneNode('leftThumbIntermediate');
  const rThumbM = hum.getNormalizedBoneNode('rightThumbMetacarpal');
  const rThumb1 = hum.getNormalizedBoneNode('rightThumbProximal');
  const rThumb2 = hum.getNormalizedBoneNode('rightThumbIntermediate');

  if (lThumbM) { lThumbM.rotation.x = 0.20; lThumbM.rotation.y = 0.15; }
  if (lThumb1) { lThumb1.rotation.x = 0.20; lThumb1.rotation.y = 0.20; lThumb1.rotation.z = 0.12; }
  if (lThumb2) { lThumb2.rotation.y = 0.22; }

if (rThumbM) { rThumbM.rotation.x = 0.20; rThumbM.rotation.y = -0.15; }
if (rThumb1) { rThumb1.rotation.x = 0.20; rThumb1.rotation.y = -0.20; rThumb1.rotation.z = -0.12; }
if (rThumb2) { rThumb2.rotation.y = -0.22; }
}
let currentVrm = null;
let bones = {};
let humRef = null;
if (statusElSafe) statusElSafe.textContent = 'Chargement de Miku...';
const loader = new GLTFLoaderCtor();
loader.register((parser) => new VrmNs.VRMLoaderPlugin(parser));
function applyRestPose() {
if (!humRef) return;
if (bones.hips) {
bones.hips.rotation.z = 0.035;
bones.hips.rotation.y = 0.03;
bones.hips.rotation.x = 0;
}
if (bones.spine) {
bones.spine.rotation.z = -0.025;
bones.spine.rotation.x = 0;
bones.spine.rotation.y = 0;
}
if (bones.chest) {
bones.chest.rotation.x = 0;
bones.chest.rotation.z = 0;
bones.chest.rotation.y = 0;
}
if (bones.neck) {
bones.neck.rotation.x = 0;
bones.neck.rotation.y = 0;
bones.neck.rotation.z = 0;
}
if (bones.lShoulder) { bones.lShoulder.rotation.z = -0.06; bones.lShoulder.rotation.y = 0; }
if (bones.rShoulder) { bones.rShoulder.rotation.z = 0.06; bones.rShoulder.rotation.y = 0; }
if (bones.lUpperArm) {
bones.lUpperArm.rotation.z = -1.14;
bones.lUpperArm.rotation.x = 0.14;
bones.lUpperArm.rotation.y = -0.15;
}
if (bones.rUpperArm) {
bones.rUpperArm.rotation.z = 1.14;
bones.rUpperArm.rotation.x = 0.14;
bones.rUpperArm.rotation.y = 0.15;
}
if (bones.lLowerArm) {
bones.lLowerArm.rotation.y = -0.38;
bones.lLowerArm.rotation.x = -0.15;
bones.lLowerArm.rotation.z = 0;
}
if (bones.rLowerArm) {
bones.rLowerArm.rotation.y = 0.38;
bones.rLowerArm.rotation.x = -0.15;
bones.rLowerArm.rotation.z = 0;
}
if (bones.lHand) {
bones.lHand.rotation.x = -0.12;
bones.lHand.rotation.y = 0.25;
bones.lHand.rotation.z = 0.12;
}
if (bones.rHand) {
bones.rHand.rotation.x = -0.12;
bones.rHand.rotation.y = -0.25;
bones.rHand.rotation.z = -0.12;
}
// Posture souple de base (contrapposto naturel, genoux flechis vers l'arriere en +)
if (bones.lUpperLeg) {
bones.lUpperLeg.rotation.x = -0.10;
bones.lUpperLeg.rotation.y = 0.06;
bones.lUpperLeg.rotation.z = -0.03;
}
if (bones.rUpperLeg) {
bones.rUpperLeg.rotation.x = -0.05;
bones.rUpperLeg.rotation.y = -0.06;
bones.rUpperLeg.rotation.z = 0.03;
}
if (bones.lLowerLeg) {
bones.lLowerLeg.rotation.x = 0.18;
bones.lLowerLeg.rotation.y = 0;
bones.lLowerLeg.rotation.z = 0;
}
if (bones.rLowerLeg) {
bones.rLowerLeg.rotation.x = 0.10;
bones.rLowerLeg.rotation.y = 0;
bones.rLowerLeg.rotation.z = 0;
}
if (bones.lFoot) {
bones.lFoot.rotation.x = -0.08;
bones.lFoot.rotation.y = 0;
bones.lFoot.rotation.z = 0.03;
}
if (bones.rFoot) {
bones.rFoot.rotation.x = -0.05;
bones.rFoot.rotation.y = 0;
bones.rFoot.rotation.z = -0.03;
}
relaxAllFingers(humRef);
}
function onAvatarLoaded(gltf) {
const vrm = gltf.userData.vrm;
if (vrm && VrmNs.VRMUtils && VrmNs.VRMUtils.rotateVRM0) {
VrmNs.VRMUtils.rotateVRM0(vrm);
}
const hum = vrm ? vrm.humanoid : null;
humRef = hum;
if (hum) {
bones = {
hips: hum.getNormalizedBoneNode('hips'),
spine: hum.getNormalizedBoneNode('spine'),
chest: hum.getNormalizedBoneNode('chest'),
neck: hum.getNormalizedBoneNode('neck'),
head: hum.getNormalizedBoneNode('head'),
lShoulder: hum.getNormalizedBoneNode('leftShoulder'),
rShoulder: hum.getNormalizedBoneNode('rightShoulder'),
lUpperArm: hum.getNormalizedBoneNode('leftUpperArm'),
rUpperArm: hum.getNormalizedBoneNode('rightUpperArm'),
lLowerArm: hum.getNormalizedBoneNode('leftLowerArm'),
rLowerArm: hum.getNormalizedBoneNode('rightLowerArm'),
lHand: hum.getNormalizedBoneNode('leftHand'),
rHand: hum.getNormalizedBoneNode('rightHand'),
lUpperLeg: hum.getNormalizedBoneNode('leftUpperLeg'),
rUpperLeg: hum.getNormalizedBoneNode('rightUpperLeg'),
lLowerLeg: hum.getNormalizedBoneNode('leftLowerLeg'),
rLowerLeg: hum.getNormalizedBoneNode('rightLowerLeg'),
lFoot: hum.getNormalizedBoneNode('leftFoot'),
rFoot: hum.getNormalizedBoneNode('rightFoot')
};
applyRestPose();
}
if (vrm && vrm.lookAt) {
vrm.lookAt.target = camera;
}
if (vrm && vrm.scene) {
vrm.scene.scale.setScalar(0.80);
scene.add(vrm.scene);
}
currentVrm = vrm;
window.nextIdleAnimTime = 7.0;
updateFloorLoadingProgress(100);
// Laisser 0.35s pour voir "100%", puis masquer la jauge et lancer le laser depuis le sol
spawnClipPlane.constant = 0.0;
applySpawnClipToVrm(vrm.scene, spawnClipPlane);

setTimeout(() => {
  loadProgressGroup.visible = false;
  startMikuLaserSpawn(vrm.scene);
}, 350);

setTimeout(() => {
  window.triggerAnimation('wave', 2.6);
}, 4000);

if (typeof startStandbyMic === 'function') startStandbyMic();
}
loader.load(
'avatar.vrm',
onAvatarLoaded,
(progress) => {
  if (progress.total > 0) {
    const pct = Math.min(100, Math.round((progress.loaded / progress.total) * 100));
    updateFloorLoadingProgress(pct);
    if (statusElSafe) statusElSafe.textContent = 'Chargement Miku : ' + pct + ' %';
  }
},
() => {
loader.load('avatar.glb', onAvatarLoaded, undefined, () => {
if (statusElSafe) statusElSafe.textContent = 'Erreur chargement modele 3D (avatar.vrm / avatar.glb introuvable)';
});
}
);
function setVrm(vrm, name1, name0, value) {
if (vrm.expressionManager) {
vrm.expressionManager.setValue(name1, value);
} else if (vrm.blendShapeProxy) {
vrm.blendShapeProxy.setValue(name0, value);
}
}
function smoothEnvelope(p, riseRatio = 0.25, fallRatio = 0.28) {
const rise = Math.min(1, p / riseRatio);
const fall = Math.min(1, (1 - p) / fallRatio);
const raw = Math.min(rise, fall);
return raw * raw * (3 - 2 * raw);
}
const clock = new THREE.Clock();
let nextBlinkTime = 2.0;


// =========================================================
// ANALYSEUR SPECTRAL FFT SUR RELAIS AUDIO LOCAL (PC & MOBILE)
// =========================================================
let localAudioCtx = null;
let localAnalyser = null;
let localFreqData = null;
let localAudioWired = false;

function wireLocalAudioAnalyser() {
  if (localAudioWired) return;
  const el = document.getElementById('audioPlayer');
  if (!el) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!localAudioCtx) {
      localAudioCtx = new AudioCtx();
    }
    if (localAudioCtx.state === 'suspended') {
      localAudioCtx.resume().catch(() => {});
    }
    // Sur Android sans toucher l'ecran, state reste 'suspended' :
    // on n'attache pas createMediaElementSource tant qu'il n'est pas 'running' pour ne JAMAIS couper le son !
    if (localAudioCtx.state !== 'running') return;

    const src = localAudioCtx.createMediaElementSource(el);
    localAnalyser = localAudioCtx.createAnalyser();
    localAnalyser.fftSize = 64;
    localAnalyser.smoothingTimeConstant = 0.76;
    localFreqData = new Uint8Array(localAnalyser.frequencyBinCount);
    src.connect(localAnalyser);
    localAnalyser.connect(localAudioCtx.destination);
    localAudioWired = true;
  } catch (e) {}
}



function animate() {
requestAnimationFrame(animate);
const dt = clock.getDelta();
const t = clock.elapsedTime;
const nowSec = performance.now() / 1000;
const nightActive = getNightModeState();
if (nightActive) {
update3DClockTexture(false);
clockBandMesh.rotation.y = -t * 0.42;
}
const isAwake = Date.now() < (window.awakeUntil || 0);
const isSleeping = nightActive && !window.isSpeaking && !window.isMusicPlaying && !window.currentAnim && !isAwake;


// Animation des effets holographiques musicaux
if (window.isMusicPlaying && currentVrm) {
  musicFxGroup.visible = true;
  musicFxGroup.rotation.y = t * 0.35;

  wireLocalAudioAnalyser();
  let hasRealAudio = false;
  if (localAnalyser && localFreqData) {
    if (localAudioCtx && localAudioCtx.state === 'suspended') {
      localAudioCtx.resume().catch(() => {});
    }
    localAnalyser.getByteFrequencyData(localFreqData);
    for (let k = 0; k < 24; k++) {
      if (localFreqData[k] > 2) { hasRealAudio = true; break; }
    }
  }

  for (let i = 0; i < eqBars.length; i++) {
    const b = eqBars[i];
    let h = 0.015;
    if (hasRealAudio) {
      const bin = Math.min(23, (i < 12 ? i : 23 - i) * 2);
      const norm = (localFreqData[bin] || 0) / 255;
      h = 0.014 + Math.pow(norm, 1.3) * 0.14;
    } else {
      const wave = (Math.sin(t * b.speed + b.phase) + 1) * 0.5;
      const beat = (Math.sin(t * 8.4) + 1) * 0.5;
      h = 0.015 + (wave * 0.065 + beat * 0.045);
    }
    b.mesh.scale.y = h;
    b.mesh.position.y = h * 0.5;
  }


  // Ascension en spirale des notes de musique autour de Miku
  for (let i = 0; i < musicNotes.length; i++) {
    const n = musicNotes[i];
    const p = ((t * 0.28) + n.offset) % 1.0;
    const fade = Math.sin(p * Math.PI);
    const angle = n.angleOffset + p * 1.6;
    const scale = 0.055 + fade * 0.025;
    n.sprite.scale.set(scale, scale, 1);
    n.sprite.position.set(
      Math.cos(angle) * n.radius,
      0.22 + p * 1.05,
      Math.sin(angle) * n.radius
    );
    n.sprite.material.opacity = fade * 0.85;
  }
} else {
  musicFxGroup.visible = false;
}

for (let i = 0; i < zzzSprites.length; i++) {
const item = zzzSprites.at(i);
if (isSleeping && currentVrm) {
item.sprite.visible = true;
const p = ((t * 0.34) + item.phaseOffset) % 1.0;
const fade = Math.sin(p * Math.PI);
const scale = 0.045 + p * 0.055;
item.sprite.scale.set(scale, scale, 1);
item.sprite.position.set(
0.10 + p * 0.13 + Math.sin(t * 2.2 + i * 1.5) * 0.015,
1.27 + p * 0.22,
0.05
);
item.sprite.material.opacity = fade * 0.50;
} else {
item.sprite.visible = false;
}
}
if (currentVrm && !isSleeping && !window.currentAnim && !window.isSpeaking && !window.isMusicPlaying && t >= (window.nextIdleAnimTime || 6.0)) {
  if (!Array.isArray(window.recentIdleHistory)) {
    window.recentIdleHistory = [];
  }
  const hour = new Date().getHours();
  const isEvening = (hour >= 20 || hour < 7);

  const idlePool = [
    { name: 'idleLookAround', dur: 3.6 },
    { name: 'idleStretch', dur: 3.5 },
    { name: 'idleHandsHips', dur: 3.8 },
    { name: 'idleSway', dur: 3.8 },
    { name: 'idleCurious', dur: 3.0 },
    { name: 'winkCheer', dur: 2.4 },
    { name: 'idleHairTuck', dur: 3.2 },
    { name: 'idleShyFidget', dur: 3.6 },
    { name: 'idlePeekForward', dur: 3.2 },
    { name: 'idleGiggle', dur: 2.8 }
  ];

  if (isEvening) {
    idlePool.push({ name: 'idleYawn', dur: 3.6 });
    idlePool.push({ name: 'idleYawn', dur: 3.6 });
  } else {
    idlePool.push({ name: 'idleDanceStep', dur: 3.8 });
    idlePool.push({ name: 'idleYawn', dur: 3.4 });
  }

  let candidates = idlePool.filter(item => item && window.recentIdleHistory.indexOf(item.name) === -1);
  if (!candidates.length) candidates = idlePool;

  const choice = candidates[Math.floor(Math.random() * candidates.length)];
  window.recentIdleHistory.push(choice.name);
  if (window.recentIdleHistory.length > 3) window.recentIdleHistory.shift();

  window.lastIdlePick = choice.name;
  window.triggerAnimation(choice.name, choice.dur);
  window.nextIdleAnimTime = t + choice.dur + 5.5 + Math.random() * 6.0;
}
let animProgress = 0;
if (window.currentAnim) {
const elapsed = nowSec - (window.animStartTime || 0);
if (elapsed >= (window.animDuration || 2.4)) {
window.currentAnim = null;
applyRestPose();
} else {
animProgress = elapsed / (window.animDuration || 2.4);
}
}
ringInner.material.color.setHex(
isAwake ? 0x00ffaa : (window.isMusicPlaying ? 0xff44cc : (window.currentAnim === 'happyJump' ? 0xffaa00 : (nightActive ? 0x132c4d : 0x265999)))
);
ringOuter.material.opacity = nightActive ? 0.16 : 0.35;
const pulse = 1 + Math.sin(t * (window.isSpeaking || window.isMusicPlaying ? 8.5 : (isSleeping ? 1.2 : 2.5))) * 0.03;
ringInner.scale.set(pulse, pulse, 1);

if (spawnAnimActive && currentVrm) {
  const sp = (nowSec - spawnAnimStart) / SPAWN_DURATION;
  if (sp >= 1.0) {
    spawnAnimActive = false;
    spawnGroup.visible = false;
    applySpawnClipToVrm(currentVrm.scene, null);
  } else {
    // Montee reguliere des pieds (0.00) jusqu'au sommet des couettes (1.48)
    const currentY = sp * 1.48;
    spawnClipPlane.constant = currentY;

    laserRingMesh.position.y = currentY;
    laserGlowMesh.position.y = currentY;
    laserRingMesh.rotation.z = t * 3.0;

    // Fondu de sortie doux sur les derniers 20%
    const fadeOut = sp > 0.8 ? (1 - sp) / 0.2 : 1.0;
    laserRingMat.opacity = 0.95 * fadeOut;
    laserGlowMat.opacity = 0.35 * fadeOut;
    spawnParticlesMat.opacity = 0.90 * fadeOut;

    const posAttr = spawnParticlesGeo.attributes.position;
    for (let i = 0; i < SPAWN_PARTICLES; i++) {
      const seed = spawnSeeds[i];
      const py = Math.max(0, currentY - seed.lag * 0.4 + Math.sin(t * 5 + i) * 0.03);
      const ang = seed.angle + t * seed.speed;
      posAttr.setXYZ(i, Math.cos(ang) * seed.radius, py, Math.sin(ang) * seed.radius);
    }
    posAttr.needsUpdate = true;
  }
}

if (window.capsuleSnowEnabled) {
  snowPoints.visible = true;
  // Plus doux et discret la nuit pour ne pas eblouir
  snowMat.opacity = nightActive ? 0.35 : 0.82;
  const posAttr = snowGeo.attributes.position;

  for (let i = 0; i < SNOW_COUNT; i++) {
    const f = snowData[i];
    let py = posAttr.getY(i) - f.fallSpeed * dt;
    if (py <= 0.01) {
      py = 1.65; // Reapparait doucement tout en haut de la capsule
    }
    const px = f.baseX + Math.sin(t * f.swaySpeed + f.phase) * f.swayAmp;
    const pz = f.baseZ + Math.cos(t * f.swaySpeed * 0.85 + f.phase) * f.swayAmp;
    posAttr.setXYZ(i, px, py, pz);
  }
  posAttr.needsUpdate = true;
} else {
  snowPoints.visible = false;
}


if (currentVrm) {
applyRestPose();
let baseY = Math.sin(t * 2.0) * 0.005;
let sceneYawOffset = Math.sin(t * 0.5) * 0.05;
let headX = window.isSpeaking ? Math.sin(t * 7.5) * 0.035 : Math.sin(t * 1.25) * 0.035;
let headY = Math.sin(t * 0.8) * 0.07;
let headZ = 0.03 + Math.sin(t * 0.55) * 0.03;
let exprHappy = 0.20;
let exprSurprised = 0;
let exprRelaxed = nightActive ? 0.35 : 0;
let exprAngry = 0;
let winkLeft = 0;
let mouthSmileO = 0;
let lThighX = -0.10, rThighX = -0.05;
let lThighZ = -0.03, rThighZ = 0.03;
let lKneeX = 0.18, rKneeX = 0.10;
let hipDropY = 0;
if (isSleeping) {
const breath = Math.sin(t * 1.15);
baseY = breath * 0.0035 - 0.006;
sceneYawOffset = Math.sin(t * 0.25) * 0.02;
headX = 0.14 + breath * 0.025;
headY = -0.05 + Math.sin(t * 0.35) * 0.025;
headZ = 0.13 + Math.sin(t * 0.4) * 0.02;
exprHappy = 0.28;
exprRelaxed = 0.65;
mouthSmileO = Math.max(0, breath) * 0.18;
lThighX = -0.12 - breath * 0.02;
rThighX = -0.10 - breath * 0.02;
lKneeX = 0.24 + breath * 0.04;
rKneeX = 0.20 + breath * 0.04;
hipDropY = -0.015;
if (bones.spine) bones.spine.rotation.x = 0.03 + breath * 0.02;
if (bones.chest) bones.chest.rotation.x = 0.04 + breath * 0.035;
if (bones.neck) {
bones.neck.rotation.x = 0.05;
bones.neck.rotation.z = 0.04;
}
if (bones.lUpperArm) bones.lUpperArm.rotation.z = -1.16 - breath * 0.025;
if (bones.rUpperArm) bones.rUpperArm.rotation.z = 1.16 + breath * 0.025;
if (bones.lLowerArm) bones.lLowerArm.rotation.y = -0.44;
if (bones.rLowerArm) bones.rLowerArm.rotation.y = 0.44;
} else {
const weightShift = Math.sin(t * 1.15);
const kneeBounce = (Math.sin(t * 2.3) + 1) * 0.5;
if (bones.hips) {
bones.hips.rotation.z = 0.035 + weightShift * 0.045;
bones.hips.rotation.y = weightShift * 0.04;
}
const leftFlex = Math.max(0, weightShift);
const rightFlex = Math.max(0, -weightShift);
lThighX = -0.06 - kneeBounce * 0.05 - leftFlex * 0.12;
rThighX = -0.06 - kneeBounce * 0.05 - rightFlex * 0.12;
lThighZ = -0.03 - weightShift * 0.045;
rThighZ = 0.03 - weightShift * 0.045;
lKneeX = 0.12 + kneeBounce * 0.10 + leftFlex * 0.24;
rKneeX = 0.12 + kneeBounce * 0.10 + rightFlex * 0.24;
hipDropY = -(kneeBounce * 0.014 + Math.abs(weightShift) * 0.012);
if (bones.spine) bones.spine.rotation.x = Math.sin(t * 2.0) * 0.015;
if (bones.chest) bones.chest.rotation.x = Math.sin(t * 2.0 - 0.3) * 0.025;
if (bones.neck) bones.neck.rotation.y = Math.sin(t * 0.65) * 0.04;
if (bones.lUpperArm) bones.lUpperArm.rotation.z = -1.14 - Math.sin(t * 2.0) * 0.02;
if (bones.rUpperArm) bones.rUpperArm.rotation.z = 1.14 + Math.sin(t * 2.0) * 0.02;
if (bones.lLowerArm) bones.lLowerArm.rotation.y = -0.38 - Math.sin(t * 2.0 - 0.4) * 0.03;
if (bones.rLowerArm) bones.rLowerArm.rotation.y = 0.38 + Math.sin(t * 2.0 - 0.4) * 0.03;
if (bones.lHand) bones.lHand.rotation.z = 0.12 + Math.sin(t * 1.7) * 0.04;
if (bones.rHand) bones.rHand.rotation.z = -0.12 - Math.sin(t * 1.7) * 0.04;
}
if (window.isMusicPlaying && !window.currentAnim) {
const beatKnee = (Math.sin(t * 8.4) + 1) * 0.5;
const swayHip = Math.sin(t * 4.2);
headZ = swayHip * 0.11;
headX += Math.sin(t * 8.4) * 0.035;
exprHappy = 0.55;
lThighX = -0.08 - beatKnee * 0.14;
rThighX = -0.08 - beatKnee * 0.14;
lThighZ = -0.03 - swayHip * 0.06;
rThighZ = 0.03 - swayHip * 0.06;
lKneeX = 0.16 + beatKnee * 0.28;
rKneeX = 0.16 + beatKnee * 0.28;
hipDropY = -beatKnee * 0.032;
if (bones.hips) bones.hips.rotation.z = swayHip * 0.07;
if (bones.spine) bones.spine.rotation.z = -swayHip * 0.05;
if (bones.lUpperArm) bones.lUpperArm.rotation.z = -1.02 + swayHip * 0.10;
if (bones.rUpperArm) bones.rUpperArm.rotation.z = 1.02 + swayHip * 0.10;
}
const animName = window.currentAnim;
if (animName === 'wave' && bones.rUpperArm && bones.rLowerArm && bones.rHand) {
const p = animProgress;
const env = smoothEnvelope(p, 0.25, 0.28);
const wavePhase = Math.max(0, p - 0.15) * Math.PI * 5.2;
const armSwing = Math.sin(wavePhase) * 0.24 * env;
const handSwing = Math.sin(wavePhase - 0.55) * 0.28 * env;
if (bones.rShoulder) {
bones.rShoulder.rotation.z = 0.06 - 0.14 * env;
bones.rShoulder.rotation.y = 0.14 * env;
}
bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 0.12 * env;
bones.rUpperArm.rotation.x = 0.14 * (1 - env) - 0.15 * env;
bones.rUpperArm.rotation.y = 0.15 * (1 - env) + 0.55 * env;
bones.rLowerArm.rotation.x = -0.15 * (1 - env);
bones.rLowerArm.rotation.y = 0.38 * (1 - env);
bones.rLowerArm.rotation.z = (-1.85 + armSwing) * env;
bones.rHand.rotation.x = -0.12 * (1 - env) - 1.35 * env;
bones.rHand.rotation.y = -0.25 * (1 - env) + handSwing;
bones.rHand.rotation.z = -0.12 * (1 - env);
if (bones.spine) bones.spine.rotation.z = -0.02 + 0.03 * env;
headZ += -0.08 * env + armSwing * 0.08;
exprHappy = Math.max(exprHappy, 0.72 * env);
if (humRef) {
const f1 = 0.25 * (1 - env) + 0.05 * env;
const f2 = 0.32 * (1 - env) + 0.06 * env;
const f3 = 0.38 * (1 - env) + 0.08 * env;
const f4 = 0.45 * (1 - env) + 0.10 * env;
curlFinger(humRef, 'Index', f1, f1 * 1.1, f1 * 0.8);
curlFinger(humRef, 'Middle', f2, f2 * 1.1, f2 * 0.8);
curlFinger(humRef, 'Ring', f3, f3 * 1.1, f3 * 0.8);
curlFinger(humRef, 'Little', f4, f4 * 1.1, f4 * 0.8);
}
}
if (animName === 'happyJump') {
const env = smoothEnvelope(animProgress, 0.20, 0.25);
const jumpWave = Math.sin(animProgress * Math.PI * 3);
const bounce = Math.abs(jumpWave);
const crouch = (1 - bounce) * env;
baseY += bounce * 0.06 * env;
hipDropY = -crouch * 0.035;
lThighX = -0.08 - crouch * 0.18;
rThighX = -0.08 - crouch * 0.18;
lKneeX = 0.16 + crouch * 0.36;
rKneeX = 0.16 + crouch * 0.36;
headZ = Math.sin(animProgress * Math.PI * 4) * 0.09 * env;
headX = -0.06 * env;
exprHappy = Math.max(exprHappy, 0.88 * env);
mouthSmileO = 0.35 * env;
if (bones.rUpperArm && bones.lUpperArm) {
bones.rUpperArm.rotation.z = 1.14 * (1 - env) - 0.35 * env;
bones.rUpperArm.rotation.y = 0.15 * (1 - env) + 0.42 * env;
bones.lUpperArm.rotation.z = -1.14 * (1 - env) + 0.35 * env;
bones.lUpperArm.rotation.y = -0.15 * (1 - env) - 0.42 * env;
}
if (bones.rLowerArm && bones.lLowerArm) {
bones.rLowerArm.rotation.z = (-1.35 + Math.sin(animProgress * Math.PI * 6) * 0.18) * env;
bones.rLowerArm.rotation.y = 0.38 * (1 - env);
bones.lLowerArm.rotation.z = (1.35 - Math.sin(animProgress * Math.PI * 6) * 0.18) * env;
bones.lLowerArm.rotation.y = -0.38 * (1 - env);
}
}
if (animName === 'nod') {
const env = smoothEnvelope(animProgress, 0.20, 0.25);
headX += Math.sin(animProgress * Math.PI * 4) * 0.15 * env;
if (bones.chest) bones.chest.rotation.x += Math.sin(animProgress * Math.PI * 4) * 0.03 * env;
exprHappy = Math.max(exprHappy, 0.55 * env);
exprRelaxed = 0.35 * env;
}
if (animName === 'think') {
const env = smoothEnvelope(animProgress, 0.24, 0.26);
headZ = 0.17 * env;
headX = -0.09 * env;
headY = 0.12 * env;
exprHappy = 0.12;
exprAngry = 0.18 * env;
lKneeX += 0.16 * env;
lThighX -= 0.08 * env;
hipDropY -= 0.015 * env;
if (bones.rUpperArm && bones.rLowerArm && bones.rHand) {
bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 0.58 * env;
bones.rUpperArm.rotation.y = 0.15 * (1 - env) + 0.72 * env;
bones.rUpperArm.rotation.x = 0.14 * (1 - env) - 0.15 * env;
bones.rLowerArm.rotation.z = -2.05 * env;
bones.rLowerArm.rotation.y = 0.38 * (1 - env) + 0.45 * env;
bones.rLowerArm.rotation.x = -0.15 * (1 - env);
bones.rHand.rotation.x = -0.12 * (1 - env) - 0.45 * env;
bones.rHand.rotation.z = -0.12 * (1 - env) - 0.25 * env;
}
if (bones.lUpperArm && bones.lLowerArm) {
bones.lUpperArm.rotation.z = -1.14 * (1 - env) - 0.95 * env;
bones.lLowerArm.rotation.y = -0.38 * (1 - env) - 0.75 * env;
}
}
if (animName === 'winkCheer') {
const env = smoothEnvelope(animProgress, 0.22, 0.26);
winkLeft = env;
exprHappy = Math.max(exprHappy, 0.75 * env);
headZ = -0.13 * env;
headY = 0.08 * env;
rKneeX += 0.18 * env;
rThighX -= 0.09 * env;
hipDropY -= 0.015 * env;
if (bones.spine) bones.spine.rotation.z = -0.02 + 0.04 * env;
if (bones.rUpperArm && bones.rLowerArm) {
bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 0.32 * env;
bones.rUpperArm.rotation.y = 0.15 * (1 - env) + 0.45 * env;
bones.rLowerArm.rotation.z = -1.65 * env;
bones.rLowerArm.rotation.y = 0.38 * (1 - env);
}
}
if (animName === 'handsOnHips' || animName === 'idleHandsHips') {
  const env = smoothEnvelope(animProgress, 0.24, 0.26);
  exprHappy = Math.max(exprHappy, 0.52 * env);
  headZ = -0.07 * env + Math.sin(t * 2.2) * 0.03 * env;
  lKneeX += 0.20 * env;
  lThighX -= 0.10 * env;
  lThighZ -= 0.05 * env;
  rThighZ -= 0.05 * env;
  hipDropY -= 0.018 * env;
  if (bones.hips) bones.hips.rotation.z = 0.035 + 0.065 * env;
  if (bones.spine) bones.spine.rotation.z = -0.025 - 0.045 * env;
  if (bones.lShoulder && bones.rShoulder) {
    bones.lShoulder.rotation.y = -0.18 * env;
    bones.rShoulder.rotation.y = 0.18 * env;
  }
  if (bones.lUpperArm && bones.rUpperArm && bones.lLowerArm && bones.rLowerArm) {
    bones.lUpperArm.rotation.z = -1.14 * (1 - env) - 0.50 * env;
    bones.lUpperArm.rotation.x = 0.14 * (1 - env) + 1.00 * env;
    bones.lUpperArm.rotation.y = -0.15 * (1 - env) - 0.40 * env;
    bones.lLowerArm.rotation.z = 0;
    bones.lLowerArm.rotation.y = -0.38 * (1 - env) - 1.35 * env;
    bones.lLowerArm.rotation.x = -0.15 * (1 - env) + 0.12 * env;

    bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 0.50 * env;
    bones.rUpperArm.rotation.x = 0.14 * (1 - env) + 1.00 * env;
    bones.rUpperArm.rotation.y = 0.15 * (1 - env) + 0.40 * env;
    bones.rLowerArm.rotation.z = 0;
    bones.rLowerArm.rotation.y = 0.38 * (1 - env) + 1.35 * env;
    bones.rLowerArm.rotation.x = -0.15 * (1 - env) + 0.12 * env;
  }
  if (bones.lHand && bones.rHand) {
    bones.lHand.rotation.y = 0.25 * (1 - env) - 0.35 * env;
    bones.rHand.rotation.y = -0.25 * (1 - env) + 0.35 * env;
    bones.lHand.rotation.z = 0.12 * (1 - env) + 0.35 * env;
    bones.rHand.rotation.z = -0.12 * (1 - env) - 0.35 * env;
  }
}
if (animName === 'bow') {
const env = smoothEnvelope(animProgress, 0.28, 0.30);
exprHappy = Math.max(exprHappy, 0.60 * env);
exprRelaxed = 0.50 * env;
lKneeX += 0.14 * env;
rKneeX += 0.14 * env;
lThighX -= 0.07 * env;
rThighX -= 0.07 * env;
hipDropY -= 0.014 * env;
if (bones.spine) bones.spine.rotation.x += 0.20 * env;
if (bones.chest) bones.chest.rotation.x += 0.16 * env;
headX = 0.18 * env;
if (bones.lUpperArm && bones.rUpperArm) {
bones.lUpperArm.rotation.z = -1.14 * (1 - env) - 1.24 * env;
bones.lUpperArm.rotation.y = -0.15 * (1 - env) - 0.25 * env;
bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 1.24 * env;
bones.rUpperArm.rotation.y = 0.15 * (1 - env) + 0.25 * env;
}
}
if (animName === 'surprised' || animName === 'idleCurious') {
const env = smoothEnvelope(animProgress, 0.20, 0.30);
exprSurprised = (animName === 'surprised' ? 0.85 : 0.45) * env;
exprHappy = 0.10;
headX = -0.08 * env;
headZ = (animName === 'surprised' ? -0.10 : 0.14) * env;
lKneeX = Math.max(0.02, lKneeX - 0.08 * env);
rKneeX = Math.max(0.02, rKneeX - 0.08 * env);
hipDropY += 0.010 * env;
if (bones.lUpperArm && bones.rUpperArm && bones.lLowerArm && bones.rLowerArm) {
bones.lUpperArm.rotation.z = -1.14 * (1 - env) - 0.88 * env;
bones.lLowerArm.rotation.z = 0.85 * env;
bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 0.88 * env;
bones.rLowerArm.rotation.z = -0.85 * env;
}
}
if (animName === 'idleLookAround') {
const env = smoothEnvelope(animProgress, 0.22, 0.22);
const scan = Math.sin(animProgress * Math.PI * 2);
headY = scan * 0.34 * env;
headZ = -scan * 0.08 * env;
sceneYawOffset += scan * 0.14 * env;
if (bones.chest) bones.chest.rotation.y = scan * 0.10 * env;
exprHappy = 0.35 * env;
}
if (animName === 'idleStretch') {
const env = smoothEnvelope(animProgress, 0.28, 0.28);
exprRelaxed = 0.75 * env;
exprHappy = 0.42 * env;
headX = -0.10 * env;
headZ = 0.06 * env;
lKneeX = Math.max(0.02, lKneeX - 0.08 * env);
rKneeX = Math.max(0.02, rKneeX - 0.08 * env);
hipDropY += 0.012 * env;
if (bones.chest) bones.chest.rotation.x -= 0.08 * env;
if (bones.lUpperArm && bones.rUpperArm && bones.lLowerArm && bones.rLowerArm) {
bones.lUpperArm.rotation.z = -1.14 * (1 - env) - 0.25 * env;
bones.lUpperArm.rotation.y = -0.15 * (1 - env) - 0.30 * env;
bones.lLowerArm.rotation.z = 0.65 * env;
bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 0.25 * env;
bones.rUpperArm.rotation.y = 0.15 * (1 - env) + 0.30 * env;
bones.rLowerArm.rotation.z = -0.65 * env;
}
}
if (animName === 'idleSway') {
const env = smoothEnvelope(animProgress, 0.24, 0.24);
const sway = Math.sin(animProgress * Math.PI * 3);
if (bones.hips) bones.hips.rotation.z = 0.035 + sway * 0.075 * env;
if (bones.spine) bones.spine.rotation.z = -0.025 - sway * 0.055 * env;
lThighZ -= sway * 0.055 * env;
rThighZ -= sway * 0.055 * env;
lKneeX += Math.max(0, sway) * 0.22 * env;
rKneeX += Math.max(0, -sway) * 0.22 * env;
lThighX -= Math.max(0, sway) * 0.11 * env;
rThighX -= Math.max(0, -sway) * 0.11 * env;
hipDropY -= Math.abs(sway) * 0.018 * env;
headZ = sway * 0.10 * env;
exprHappy = 0.48 * env;
exprRelaxed = 0.30 * env;
if (bones.lUpperArm && bones.rUpperArm) {
bones.lUpperArm.rotation.z = -1.14 + sway * 0.08 * env;
bones.rUpperArm.rotation.z = 1.14 + sway * 0.08 * env;
}
}
if (animName === 'idleHairTuck' && bones.rUpperArm && bones.rLowerArm && bones.rHand) {
  const env = smoothEnvelope(animProgress, 0.25, 0.28);
  const brush = Math.sin(animProgress * Math.PI * 3) * 0.06 * env;
  headZ = -0.10 * env;
  headY = 0.05 * env;
  exprHappy = Math.max(exprHappy, 0.52 * env);
  exprRelaxed = 0.28 * env;
  if (bones.rShoulder) {
    bones.rShoulder.rotation.z = 0.06 - 0.14 * env;
    bones.rShoulder.rotation.y = 0.20 * env;
  }
  bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 0.62 * env;
  bones.rUpperArm.rotation.x = 0.14 * (1 - env) - 0.68 * env;
  bones.rUpperArm.rotation.y = 0.15 * (1 - env) + 0.40 * env;
  bones.rLowerArm.rotation.x = -0.15 * (1 - env) + 0.55 * env;
  bones.rLowerArm.rotation.y = 0.38 * (1 - env);
  bones.rLowerArm.rotation.z = (-2.35 + brush) * env;
  bones.rHand.rotation.x = -0.12 * (1 - env) - 2.50 * env;
  bones.rHand.rotation.y = -0.25 * (1 - env);
  bones.rHand.rotation.z = -0.12 * (1 - env) + 0.25 * env;
  if (humRef) {
    curlFinger(humRef, 'Index', 0.12, 0.14, 0.08);
    curlFinger(humRef, 'Middle', 0.16, 0.18, 0.10);
    curlFinger(humRef, 'Ring', 0.26, 0.30, 0.20);
    curlFinger(humRef, 'Little', 0.34, 0.38, 0.26);
  }
}

if (animName === 'idleYawn' && bones.lUpperArm && bones.lLowerArm && bones.lHand) {
  const env = smoothEnvelope(animProgress, 0.28, 0.30);
  const yawnPeak = Math.sin(animProgress * Math.PI);
  exprRelaxed = 0.85 * env;
  exprHappy = 0.15;
  mouthSmileO = 0.52 * yawnPeak;
  headX = -0.11 * env;
  headZ = 0.07 * env;
  if (bones.chest) bones.chest.rotation.x -= 0.06 * env;
  bones.lUpperArm.rotation.z = -1.14 * (1 - env) - 0.52 * env;
  bones.lUpperArm.rotation.y = -0.15 * (1 - env) - 0.68 * env;
  bones.lUpperArm.rotation.x = 0.14 * (1 - env) - 0.22 * env;
  bones.lLowerArm.rotation.z = 2.02 * env;
  bones.lLowerArm.rotation.y = -0.38 * (1 - env) - 0.35 * env;
  bones.lHand.rotation.x = -0.12 * (1 - env) - 0.40 * env;
  bones.lHand.rotation.z = 0.12 * (1 - env) + 0.25 * env;
  if (bones.rUpperArm) {
    bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 0.95 * env;
  }
}

if (animName === 'idleShyFidget') {
  const env = smoothEnvelope(animProgress, 0.24, 0.26);
  const wiggle = Math.sin(animProgress * Math.PI * 3);
  exprHappy = Math.max(exprHappy, 0.58 * env);
  exprRelaxed = 0.25 * env;
  headZ = -0.12 * env;
  headX = 0.08 * env;
  headY = wiggle * 0.10 * env;
  lThighZ += 0.04 * env;
  rThighZ -= 0.04 * env;
  lKneeX += 0.16 * env;
  rKneeX += 0.16 * env;
  hipDropY -= 0.015 * env;
  if (bones.spine) bones.spine.rotation.x += 0.06 * env;
  if (bones.lUpperArm && bones.rUpperArm && bones.lLowerArm && bones.rLowerArm) {
    bones.lUpperArm.rotation.z = -1.14 * (1 - env) - 0.92 * env;
    bones.lUpperArm.rotation.y = -0.15 * (1 - env) - 0.48 * env;
    bones.lLowerArm.rotation.z = 1.25 * env;
    bones.lLowerArm.rotation.y = -0.38 * (1 - env) - 0.45 * env;
    bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 0.92 * env;
    bones.rUpperArm.rotation.y = 0.15 * (1 - env) + 0.48 * env;
    bones.rLowerArm.rotation.z = -1.25 * env;
    bones.rLowerArm.rotation.y = 0.38 * (1 - env) + 0.45 * env;
  }
}

if (animName === 'idleDanceStep') {
  const env = smoothEnvelope(animProgress, 0.20, 0.22);
  const step = Math.sin(animProgress * Math.PI * 4);
  const bounce = Math.abs(step);
  if (bones.hips) bones.hips.rotation.z = 0.035 + step * 0.085 * env;
  if (bones.spine) bones.spine.rotation.z = -0.025 - step * 0.06 * env;
  lKneeX += (0.05 + bounce * 0.20) * env;
  rKneeX += (0.05 + (1 - bounce) * 0.20) * env;
  lThighX -= bounce * 0.10 * env;
  rThighX -= (1 - bounce) * 0.10 * env;
  hipDropY -= bounce * 0.020 * env;
  headZ = -step * 0.11 * env;
  headY = step * 0.08 * env;
  exprHappy = Math.max(exprHappy, 0.68 * env);
  if (bones.lUpperArm && bones.rUpperArm && bones.lLowerArm && bones.rLowerArm) {
    bones.lUpperArm.rotation.z = -1.14 * (1 - env) - (0.75 + step * 0.20) * env;
    bones.lLowerArm.rotation.z = (0.95 - step * 0.25) * env;
    bones.rUpperArm.rotation.z = 1.14 * (1 - env) + (0.75 - step * 0.20) * env;
    bones.rLowerArm.rotation.z = (-0.95 - step * 0.25) * env;
  }
}

if (animName === 'idlePeekForward') {
  const env = smoothEnvelope(animProgress, 0.25, 0.25);
  const tilt = Math.sin(animProgress * Math.PI * 2) * 0.08 * env;

  // Inclinaison franche du buste vers l'avant (spine + chest) et compensation des hanches
  if (bones.hips) {
    bones.hips.rotation.x = 0.14 * env;
  }
  if (bones.spine) {
    bones.spine.rotation.x += 0.28 * env;
  }
  if (bones.chest) {
    bones.chest.rotation.x += 0.18 * env;
  }

  // Tete relevee pour regarder droit vers vous malgre le buste penche
  headX = -0.34 * env;
  headZ = tilt;
  headY = Math.sin(animProgress * Math.PI * 2) * 0.07 * env;
  exprSurprised = 0.35 * env;
  exprHappy = Math.max(exprHappy, 0.62 * env);

  // Legere flexion des genoux pour garder l'equilibre
  lKneeX += 0.18 * env;
  rKneeX += 0.18 * env;
  lThighX -= 0.12 * env;
  rThighX -= 0.12 * env;
  hipDropY -= 0.022 * env;

// Deux bras et mains degages derriere le bas du dos
  if (bones.lShoulder && bones.rShoulder) {
    bones.lShoulder.rotation.y = -0.35 * env;
    bones.rShoulder.rotation.y = 0.35 * env;
    bones.lShoulder.rotation.z = -0.06 + 0.08 * env;
    bones.rShoulder.rotation.z = 0.06 - 0.08 * env;
  }
  if (bones.lUpperArm && bones.rUpperArm && bones.lLowerArm && bones.rLowerArm) {
    bones.lUpperArm.rotation.z = -1.14 * (1 - env) - 1.10 * env;
    bones.lUpperArm.rotation.x = 0.14 * (1 - env) + 0.62 * env;
    bones.lUpperArm.rotation.y = -0.15 * (1 - env) - 0.92 * env;
    bones.lLowerArm.rotation.z = 0;
    bones.lLowerArm.rotation.y = -0.38 * (1 - env) - 0.98 * env;
    bones.lLowerArm.rotation.x = -0.15 * (1 - env);

    bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 1.10 * env;
    bones.rUpperArm.rotation.x = 0.14 * (1 - env) + 0.62 * env;
    bones.rUpperArm.rotation.y = 0.15 * (1 - env) + 0.92 * env;
    bones.rLowerArm.rotation.z = 0;
    bones.rLowerArm.rotation.y = 0.38 * (1 - env) + 0.98 * env;
    bones.rLowerArm.rotation.x = -0.15 * (1 - env);
  }
  if (bones.lHand && bones.rHand) {
    bones.lHand.rotation.y = 0.25 * (1 - env) - 0.30 * env;
    bones.rHand.rotation.y = -0.25 * (1 - env) + 0.30 * env;
  }
}

if (animName === 'idleGiggle') {
  const env = smoothEnvelope(animProgress, 0.20, 0.24);
  const laugh = Math.sin(animProgress * Math.PI * 8);
  exprHappy = Math.max(exprHappy, 0.85 * env);
  exprRelaxed = 0.45 * env;
  mouthSmileO = (0.15 + Math.abs(laugh) * 0.20) * env;
  headX = (0.04 + laugh * 0.03) * env;
  headZ = -0.08 * env;
  if (bones.chest) bones.chest.rotation.x += laugh * 0.025 * env;
  if (bones.rUpperArm && bones.rLowerArm && bones.rHand) {
    bones.rUpperArm.rotation.z = 1.14 * (1 - env) + 0.56 * env;
    bones.rUpperArm.rotation.y = 0.15 * (1 - env) + 0.68 * env;
    bones.rUpperArm.rotation.x = 0.14 * (1 - env) - 0.20 * env;
    bones.rLowerArm.rotation.z = -1.98 * env;
    bones.rLowerArm.rotation.y = 0.38 * (1 - env) + 0.38 * env;
    bones.rHand.rotation.x = -0.12 * (1 - env) - 0.42 * env;
  }
}

// Application finale des articulations souples des jambes et compensation des chevilles
if (bones.lUpperLeg) {
bones.lUpperLeg.rotation.x = lThighX;
bones.lUpperLeg.rotation.z = lThighZ;
}
if (bones.rUpperLeg) {
bones.rUpperLeg.rotation.x = rThighX;
bones.rUpperLeg.rotation.z = rThighZ;
}
if (bones.lLowerLeg) {
bones.lLowerLeg.rotation.x = lKneeX;
}
if (bones.rLowerLeg) {
bones.rLowerLeg.rotation.x = rKneeX;
}
if (bones.lFoot) {
bones.lFoot.rotation.x = -(lThighX + lKneeX);
bones.lFoot.rotation.z = -lThighZ;
}
if (bones.rFoot) {
bones.rFoot.rotation.x = -(rThighX + rKneeX);
bones.rFoot.rotation.z = -rThighZ;
}
currentVrm.scene.rotation.y = userYaw + sceneYawOffset;
currentVrm.scene.position.y = baseY + hipDropY;
if (bones.head) {
bones.head.rotation.y = headY;
bones.head.rotation.x = headX;
bones.head.rotation.z = headZ;
}
let blinkVal = 0;
if (isSleeping) {
blinkVal = 1.0;
} else if (t >= nextBlinkTime) {
const blinkPhase = (t - nextBlinkTime) / 0.16;
if (blinkPhase < 1.0) {
blinkVal = Math.sin(blinkPhase * Math.PI);
} else {
nextBlinkTime = t + 2.5 + Math.random() * 3.0;
}
}
if (!isSleeping && winkLeft > 0.01) {
setVrm(currentVrm, 'blinkLeft', 'Blink_L', winkLeft);
setVrm(currentVrm, 'blinkRight', 'Blink_R', blinkVal);
setVrm(currentVrm, 'blink', 'Blink', 0);
} else {
setVrm(currentVrm, 'blinkLeft', 'Blink_L', 0);
setVrm(currentVrm, 'blinkRight', 'Blink_R', 0);
setVrm(currentVrm, 'blink', 'Blink', blinkVal);
}
setVrm(currentVrm, 'surprised', 'Surprised', exprSurprised);
setVrm(currentVrm, 'relaxed', 'Fun', exprRelaxed);
setVrm(currentVrm, 'angry', 'Angry', exprAngry);
if (window.isSpeaking) {
const vA = Math.max(0, Math.sin(t * 15.5)) * 0.78;
const vO = Math.max(0, Math.cos(t * 11.2)) * 0.45;
const vE = Math.max(0, Math.sin(t * 8.7 + 1.2)) * 0.35;
setVrm(currentVrm, 'aa', 'A', vA);
setVrm(currentVrm, 'oh', 'O', vO);
setVrm(currentVrm, 'ee', 'E', vE);
setVrm(currentVrm, 'happy', 'Joy', Math.max(0.38, exprHappy));
} else {
setVrm(currentVrm, 'aa', 'A', 0);
setVrm(currentVrm, 'oh', 'O', Math.max(mouthSmileO, exprSurprised * 0.55));
setVrm(currentVrm, 'ee', 'E', 0);
setVrm(currentVrm, 'happy', 'Joy', exprHappy);
}
currentVrm.update(dt);
}
renderer.render(scene, camera);
}
animate();
window.addEventListener('resize', () => {
camera.aspect = window.innerWidth / window.innerHeight;
camera.updateProjectionMatrix();
renderer.setSize(window.innerWidth, window.innerHeight);
});
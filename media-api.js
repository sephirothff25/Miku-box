window.stage = window.stage || document.getElementById('stage');
window.statusEl = window.statusEl || document.getElementById('status');
window.sayInput = window.sayInput || document.getElementById('sayInput');
window.btnAuto = window.btnAuto || document.getElementById('btnAuto');
window.btnNight = window.btnNight || document.getElementById('btnNight');
window.holoClockTime = window.holoClockTime || document.getElementById('holoClockTime');
window.holoClockDate = window.holoClockDate || document.getElementById('holoClockDate');

window.mediaBar = window.mediaBar || document.getElementById('mediaBar');
window.ytBox = window.ytBox || document.getElementById('ytBox');
window.mediaLabel = window.mediaLabel || document.getElementById('mediaLabel');
window.btnMediaPause = window.btnMediaPause || document.getElementById('btnMediaPause');
window.btnMediaNext = window.btnMediaNext || document.getElementById('btnMediaNext');
window.btnMediaStop = window.btnMediaStop || document.getElementById('btnMediaStop');
window.audioPlayer = window.audioPlayer || document.getElementById('audioPlayer');

window.isSpeaking = false;
window.isListening = false;
window.isMusicPlaying = false;
window.userPausedMedia = false;
window.activeMediaType = '';
window.isDucked = false;
window.duckRestoreTimer = null;
window.autoStandby = true;
window.recognition = null;
window.restartTimer = null;
window.interimCommitTimer = null;
window.lastTranscriptCaptured = '';
window.availableVoices = new Array();
window.selectedFrenchVoice = null;
window.awakeUntil = 0;

window.isNightMode = false;
window.nightPreference = localStorage.getItem('miku_night_mode') || 'auto';

window.currentAnim = null;
window.animStartTime = 0;
window.animDuration = 0;
window.nextIdleAnimTime = 6.0;
window.lastIdlePick = '';

window.triggerAnimation = function(name, durationSec = 2.4) {
  window.currentAnim = name;
  window.animStartTime = performance.now() / 1000;
  window.animDuration = durationSec;
};

// =========================================================
// HORLOGE HOLOGRAPHIQUE & MODE NUIT (23H - 07H / MANUEL)
// =========================================================
window.lastHueNightSynced = null;

window.lastHueNightSynced = null;

function syncHueWithNightMode(isNight) {
  if (window.lastHueNightSynced === isNight) return;
  window.lastHueNightSynced = isNight;

  const payload = isNight
    ? { target: 'all', on: true, bri: 50, ct: 440 }   // Mode Nuit : blanc chaud doux (20%)
    : { target: 'all', on: true, bri: 204, ct: 300 }; // Mode Jour : blanc neutre (80%)

  fetch('/api/hue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).catch(() => {});
}

function applyNightState(active, updateLabel) {
  const stateChanged = (window.isNightMode !== active);
  window.isNightMode = active;
  if (document.body) {
    document.body.classList.toggle('night-mode', active);
  }
  if (btnNight) {
    btnNight.classList.toggle('night-active', active);
    if (updateLabel !== false) {
      if (window.nightPreference === 'auto') {
        btnNight.textContent = active ? 'Nuit: Auto (ON)' : 'Nuit: Auto';
      } else {
        btnNight.textContent = active ? 'Nuit: ON' : 'Nuit: OFF';
      }
    }
  }
  if (typeof window.updateSceneLighting === 'function') {
    window.updateSceneLighting(active);
  }
  if (stateChanged || window.lastHueNightSynced === null) {
    syncHueWithNightMode(active);
  }
}

function updateHoloClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  if (holoClockTime) holoClockTime.textContent = hh + ':' + mm;
  if (holoClockDate) {
    holoClockDate.textContent = now.toLocaleDateString('fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long'
    });
  }
  if (window.nightPreference === 'auto') {
    const h = now.getHours();
    applyNightState(h >= 23 || h < 7, true);
  }
}

if (btnNight) {
  btnNight.addEventListener('click', () => {
    if (window.nightPreference === 'auto') window.nightPreference = 'on';
    else if (window.nightPreference === 'on') window.nightPreference = 'off';
    else window.nightPreference = 'auto';

    localStorage.setItem('miku_night_mode', window.nightPreference);
    if (window.nightPreference === 'on') applyNightState(true, true);
    else if (window.nightPreference === 'off') applyNightState(false, true);
    else {
      const h = new Date().getHours();
      applyNightState(h >= 23 || h < 7, true);
    }
  });
}

updateHoloClock();
setInterval(updateHoloClock, 1000);
if (window.nightPreference === 'on') applyNightState(true, true);
else if (window.nightPreference === 'off') applyNightState(false, true);

// =========================================================
// GESTION DU VOLUME (ATTENUATION A 10% SUR MOT-CLE "MIKU")
// =========================================================
function setMediaVolumePercent(pct) {
  const clamped = Math.max(0, Math.min(100, pct));
  try {
    if (audioPlayer) audioPlayer.volume = clamped / 100;
  } catch (e) {}

  if (typeof ytPlayer !== 'undefined' && ytPlayer && typeof ytPlayer.setVolume === 'function') {
    try { ytPlayer.setVolume(clamped); } catch (e) {}
  }
}

function duckMediaVolume(durationMs = 10000) {
  window.isDucked = true;
  setMediaVolumePercent(10);
  if (window.duckRestoreTimer) clearTimeout(window.duckRestoreTimer);
  window.duckRestoreTimer = setTimeout(() => {
    if (!window.isSpeaking && Date.now() >= (window.awakeUntil || 0)) {
      restoreMediaVolume();
    }
  }, durationMs);
}

function restoreMediaVolume() {
  window.isDucked = false;
  if (window.duckRestoreTimer) {
    clearTimeout(window.duckRestoreTimer);
    window.duckRestoreTimer = null;
  }
  setMediaVolumePercent(100);
}

// =========================================================
// 1. SYNTHESE VOCALE RAPIDE DU NAVIGATEUR (GOOGLE FR AUTO)
// =========================================================
function pickBestFrenchVoice() {
  if (!('speechSynthesis' in window)) return null;
  const all = window.speechSynthesis.getVoices() || new Array();
  if (!all.length) return null;

  const fr = all.filter(v => v.lang && v.lang.toLowerCase().startsWith('fr'));
  window.availableVoices = fr.length ? fr : all;
  const pool = window.availableVoices;

  let best = pool.find(v => v.name.toLowerCase().includes('google') && v.lang.toLowerCase().includes('fr'));
  if (!best) {
    best = pool.find(v => {
      const n = v.name.toLowerCase();
      return n.includes('natural') || n.includes('vivienne') || n.includes('denise') || n.includes('eloise');
    });
  }
  if (!best) best = pool.find(v => v.default) || pool.at(0);

  window.selectedFrenchVoice = best;
  return best;
}

if ('speechSynthesis' in window) {
  pickBestFrenchVoice();
  window.speechSynthesis.onvoiceschanged = pickBestFrenchVoice;
}

function stopSpeechRecognition() {
  try {
    if (window.restartTimer) {
      clearTimeout(window.restartTimer);
      window.restartTimer = null;
    }
    if (window.interimCommitTimer) {
      clearTimeout(window.interimCommitTimer);
      window.interimCommitTimer = null;
    }
    window.lastTranscriptCaptured = '';
    if (window.recognition) {
      try {
        window.recognition.onstart = null;
        window.recognition.onresult = null;
        window.recognition.onend = null;
        window.recognition.onerror = null;
        if (typeof window.recognition.stop === 'function') {
          window.recognition.stop();
        }
      } catch (e) {}
      window.recognition = null;
    }
  } catch (err) {}
  window.isListening = false;
}

function finishSpeaking(keepAwakeAfter) {
  window.isSpeaking = false;
  if (!keepAwakeAfter) {
    window.awakeUntil = 0;
    restoreMediaVolume();
  } else {
    duckMediaVolume(10000);
  }
  // Sur Android/mobile : relancer automatiquement le flux audio que speechSynthesis a interrompu
  if (window.isMusicPlaying && !window.userPausedMedia && window.activeMediaType === 'audio' && audioPlayer) {
    if (audioPlayer.paused) {
      audioPlayer.play().catch(() => {});
    }
  }
  if (window.autoStandby && typeof startStandbyMic === 'function') {
    startStandbyMic();
  }
}

function splitSentencesSimple(text) {
  const out = new Array();
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    cur += ch;
    if (ch === '.' || ch === '!' || ch === '?' || ch === ';' || ch === ':') {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out.length ? out : new Array(text);
}

function speakFrench(text, keepAwakeAfter = false) {
  if (statusEl) statusEl.textContent = text;
  window.isSpeaking = true;
  setMediaVolumePercent(10);
  stopSpeechRecognition();
  const fallbackMs = Math.max(3000, text.length * 90);
  const stopTimer = setTimeout(() => {
    finishSpeaking(keepAwakeAfter);
  }, fallbackMs);
  if (!('speechSynthesis' in window)) {
    if (statusEl) statusEl.textContent = 'Synthese vocale non supportee';
    return;
  }
  try {
    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    const segments = splitSentencesSimple(text);
    const chosenVoice = pickBestFrenchVoice() || window.selectedFrenchVoice || null;
    let currentIdx = 0;
    function speakNextSegment() {
      if (currentIdx >= segments.length) {
        clearTimeout(stopTimer);
        finishSpeaking(keepAwakeAfter);
        return;
      }
      const clean = segments.at(currentIdx++);
      if (!clean) { speakNextSegment(); return; }
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = 'fr-FR';
      u.rate = window.isNightMode ? 0.96 : 1.02;
      u.pitch = window.isNightMode ? 1.24 : 1.38;
      u.volume = window.isNightMode ? 0.60 : 1.0;
      if (chosenVoice) u.voice = chosenVoice;
      u.onstart = () => { window.isSpeaking = true; };
      u.onend = () => {
        const lastChar = clean.slice(-1);
        const isEndSentence = (lastChar === '.' || lastChar === '!' || lastChar === '?');
        const pauseMs = isEndSentence ? 220 : 100;
        if (currentIdx < segments.length) {
          setTimeout(speakNextSegment, pauseMs);
        } else {
          clearTimeout(stopTimer);
          finishSpeaking(keepAwakeAfter);
        }
      };
      u.onerror = () => {
        clearTimeout(stopTimer);
        finishSpeaking(keepAwakeAfter);
      };
      window.speechSynthesis.speak(u);
    }
    speakNextSegment();
  } catch (e) {
    clearTimeout(stopTimer);
    finishSpeaking(keepAwakeAfter);
  }
}

// =========================================================
// 2. OUTILS RESEAU & TEXTE (SANS REGEX COMPLEXES)
// =========================================================
function buildApiUrl(hostParts, path, paramsObj) {
  const host = hostParts.join('.');
  const base = ['https:/', host, path].join('/');
const usp = new URLSearchParams();
for (const k in paramsObj) {
if (Object.prototype.hasOwnProperty.call(paramsObj, k)) {
usp.set(k, String(paramsObj[k]));
}
}
return base + String.fromCharCode(63) + usp.toString();
}
function normalizePlain(str) {
let s = String(str || '').toLowerCase();
if (s.normalize) {
s = s.normalize('NFD');
}
let out = '';
const punct = String.fromCharCode(63, 33, 46, 44, 59, 58, 39, 34, 40, 41, 91, 93, 123, 125);
for (let i = 0; i < s.length; i++) {
const code = s.charCodeAt(i);
if (code >= 0x0300 && code <= 0x036f) continue;
const ch = s.charAt(i);
out += (punct.indexOf(ch) !== -1) ? ' ' : ch;
}
return out.trim();
}
window.normalizePlain = normalizePlain;
function removeStopWords(rawText, stopList) {
const words = normalizePlain(rawText).split(' ');
const kept = new Array();
for (let i = 0; i < words.length; i++) {
const w = words.at(i).trim();
if (w && stopList.indexOf(w) === -1) {
kept.push(w);
}
}
return kept.join(' ').trim();
}
function getJsonXHR(url) {
return new Promise((resolve, reject) => {
const xhr = new XMLHttpRequest();
xhr.open('GET', url, true);
xhr.timeout = 8000;
xhr.onload = function() {
if (xhr.status >= 200 && xhr.status < 300) {
try {
resolve(JSON.parse(xhr.responseText));
} catch (e) {
reject(new Error('JSON invalide'));
}
} else {
reject(new Error('HTTP ' + xhr.status));
}
};
xhr.onerror = function() { reject(new Error('Reseau XHR')); };
xhr.ontimeout = function() { reject(new Error('Timeout XHR')); };
xhr.send();
});
}
// =========================================================
// 3. LECTEUR YOUTUBE INTEGRE (200x200 MIN) + ANTI-PAUSE
// =========================================================
let ytPlayer = null;
let ytPlaylistIds = new Array();
let ytPlaylistIdx = 0;
let pendingYtAction = null;
function loadYouTubeApi() {
if (document.getElementById('ytApiScript')) return;
const tag = document.createElement('script');
tag.id = 'ytApiScript';
tag.src = ['https:/', 'youtube.com', 'iframe_api'].join('/');
document.head.appendChild(tag);
}
window.onYouTubeIframeAPIReady = function() {
ytPlayer = new YT.Player('ytPlayer', {
height: '200',
width: '200',
playerVars: {
autoplay: 1,
controls: 1,
rel: 0,
playsinline: 1
},
events: {
onReady: function() {
if (pendingYtAction) {
const fn = pendingYtAction;
pendingYtAction = null;
fn();
}
},
onStateChange: function(ev) {
if (ev.data === YT.PlayerState.PLAYING) {
window.userPausedMedia = false;
window.isMusicPlaying = true;
if (btnMediaPause) btnMediaPause.textContent = 'Pause';
setMediaVolumePercent(window.isDucked || window.isSpeaking ? 10 : 100);
try {
const vData = ytPlayer.getVideoData();
if (vData && vData.title && mediaLabel) {
mediaLabel.textContent = vData.title;
}
} catch (e) {}
if (window.autoStandby && !window.isSpeaking && typeof startStandbyMic === 'function') startStandbyMic();
} else if (ev.data === YT.PlayerState.PAUSED) {
if (!window.userPausedMedia && window.activeMediaType === 'youtube') {
setTimeout(() => {
if (!window.userPausedMedia && window.activeMediaType === 'youtube' && ytPlayer && typeof ytPlayer.playVideo === 'function') {
try { ytPlayer.playVideo(); } catch (e) {}
}
}, 150);
} else {
window.isMusicPlaying = false;
if (btnMediaPause) btnMediaPause.textContent = 'Lire';
if (window.autoStandby && !window.isSpeaking && typeof startStandbyMic === 'function') startStandbyMic();
}
} else if (ev.data === YT.PlayerState.ENDED) {
playNextYtInQueue();
}
},
onError: function() {
if (ytPlaylistIds.length > 1 && ytPlaylistIdx + 1 < ytPlaylistIds.length) {
if (statusEl) statusEl.textContent = 'Video restreinte, essai de la suivante (' + (ytPlaylistIdx + 2) + '/' + ytPlaylistIds.length + ')...';
playNextYtInQueue();
} else {
if (statusEl) statusEl.textContent = 'Aucune video sans restriction disponible pour ce titre.';
window.isMusicPlaying = false;
if (window.autoStandby && !window.isSpeaking && typeof startStandbyMic === 'function') startStandbyMic();
}
}
}
});
};
function playNextYtInQueue() {
if (ytPlaylistIdx + 1 < ytPlaylistIds.length) {
ytPlaylistIdx++;
window.userPausedMedia = false;
const nextId = ytPlaylistIds.at(ytPlaylistIdx);
if (ytPlayer && typeof ytPlayer.loadVideoById === 'function') {
ytPlayer.loadVideoById(nextId);
}
} else {
window.isMusicPlaying = false;
if (btnMediaPause) btnMediaPause.textContent = 'Lire';
if (window.autoStandby && !window.isSpeaking && typeof startStandbyMic === 'function') startStandbyMic();
}
}
function isValidYtId(s) {
if (!s || s.length !== 11) return false;
const ok = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';
for (let i = 0; i < 11; i++) {
if (ok.indexOf(s.charAt(i)) === -1) return false;
}
return true;
}
function extractYouTubeId(text) {
const trimmed = text.trim();
if (isValidYtId(trimmed)) return trimmed;
const markers = ['v=', 'youtu.be/', 'embed/', 'shorts/'];
for (let i = 0; i < markers.length; i++) {
const idx = trimmed.indexOf(markers.at(i));
if (idx !== -1) {
const cand = trimmed.slice(idx + markers.at(i).length, idx + markers.at(i).length + 11);
if (isValidYtId(cand)) return cand;
}
}
return null;
}
async function searchYouTubeEmbeddableIds(query) {
const foundIds = new Array();
const pipedHosts = [
['pipedapi', 'kavin', 'rocks'],
['pipedapi', 'adminforge', 'de'],
['api', 'piped', 'private', 'coffee'],
['pipedapi', 'smnz', 'de']
];
for (let h = 0; h < pipedHosts.length; h++) {
try {
const url = buildApiUrl(pipedHosts.at(h), 'search', {
q: query,
filter: 'videos'
});
const res = await getJsonXHR(url);
const items = (res && Array.isArray(res.items)) ? res.items : new Array();
for (let i = 0; i < items.length; i++) {
const itemUrl = items.at(i) && items.at(i).url ? items.at(i).url : '';
const id = extractYouTubeId(itemUrl);
if (isValidYtId(id) && foundIds.indexOf(id) === -1) {
foundIds.push(id);
if (foundIds.length >= 10) break;
}
}
if (foundIds.length) return foundIds;
} catch (e) {}
}
const invHosts = [
['inv', 'nadeko', 'net'],
['invidious', 'nerdvpn', 'de'],
['yewtu', 'be']
];
for (let h = 0; h < invHosts.length; h++) {
try {
const url = buildApiUrl(invHosts.at(h), 'api/v1/search', {
q: query,
type: 'video'
});
const items = await getJsonXHR(url);
if (Array.isArray(items)) {
for (let i = 0; i < items.length; i++) {
const id = items.at(i) && items.at(i).videoId;
if (isValidYtId(id) && foundIds.indexOf(id) === -1) {
foundIds.push(id);
if (foundIds.length >= 10) break;
}
}
}
if (foundIds.length) return foundIds;
} catch (e) {}
}
return foundIds;
}
function stopAllMedia() {
window.userPausedMedia = true;
try {
if (audioPlayer) {
audioPlayer.pause();
audioPlayer.removeAttribute('src');
audioPlayer.load();
}
} catch (e) {}
if (ytPlayer && typeof ytPlayer.stopVideo === 'function') {
try { ytPlayer.stopVideo(); } catch (e) {}
}
ytPlaylistIds = new Array();
ytPlaylistIdx = 0;
if (ytBox) ytBox.classList.remove('show');
if (btnMediaNext) btnMediaNext.style.display = 'none';
window.activeMediaType = '';
window.isMusicPlaying = false;
if (mediaBar) mediaBar.classList.remove('show');
if (window.autoStandby && !window.isSpeaking && typeof startStandbyMic === 'function') startStandbyMic();
}
function pauseAllMedia() {
window.userPausedMedia = true;
if (window.activeMediaType === 'audio' && audioPlayer) {
audioPlayer.pause();
} else if (window.activeMediaType === 'youtube' && ytPlayer && typeof ytPlayer.pauseVideo === 'function') {
try { ytPlayer.pauseVideo(); } catch (e) {}
}
window.isMusicPlaying = false;
if (btnMediaPause) btnMediaPause.textContent = 'Lire';
if (window.autoStandby && !window.isSpeaking && typeof startStandbyMic === 'function') startStandbyMic();
}
function resumeAllMedia() {
window.userPausedMedia = false;
if (window.activeMediaType === 'audio' && audioPlayer) {
audioPlayer.play().catch(() => {});
} else if (window.activeMediaType === 'youtube' && ytPlayer && typeof ytPlayer.playVideo === 'function') {
try { ytPlayer.playVideo(); } catch (e) {}
}
window.isMusicPlaying = true;
if (btnMediaPause) btnMediaPause.textContent = 'Pause';
}
if (btnMediaPause) {
btnMediaPause.addEventListener('click', () => {
if (window.isMusicPlaying) {
pauseAllMedia();
if (statusEl) statusEl.textContent = 'Musique en pause';
} else {
resumeAllMedia();
if (statusEl) statusEl.textContent = 'Lecture en cours';
}
});
}
if (btnMediaNext) {
btnMediaNext.addEventListener('click', () => {
if (window.activeMediaType === 'youtube') {
playNextYtInQueue();
}
});
}
if (btnMediaStop) {
btnMediaStop.addEventListener('click', () => {
stopAllMedia();
if (statusEl) statusEl.textContent = 'Lecture arretee';
});
}
if (audioPlayer) {
audioPlayer.addEventListener('ended', () => {
window.isMusicPlaying = false;
if (btnMediaPause) btnMediaPause.textContent = 'Lire';
});
}
function playYouTubeQueue(videoIds, labelText) {
  stopAllMedia();
  window.userPausedMedia = false;
  ytPlaylistIds = videoIds.slice();
  ytPlaylistIdx = 0;

  if (audioPlayer) {
    const vid = ytPlaylistIds.at(0);
    audioPlayer.src = '/api/yt-audio?id=' + encodeURIComponent(vid);
    audioPlayer.volume = (window.isDucked || window.isSpeaking) ? 0.10 : 1.0;
    audioPlayer.play().then(() => {
      window.activeMediaType = 'audio';
      if (mediaBar) mediaBar.classList.add('show');
      if (ytBox) ytBox.classList.remove('show');
      if (btnMediaNext) btnMediaNext.style.display = 'none';
      if (mediaLabel) mediaLabel.textContent = labelText || 'YouTube Audio';
      if (btnMediaPause) btnMediaPause.textContent = 'Pause';
      window.isMusicPlaying = true;
    }).catch(() => {
      // Repli sur l'iframe YouTube si yt-dlp n'est pas disponible
      window.activeMediaType = 'youtube';
      if (mediaBar) mediaBar.classList.add('show');
      if (ytBox) ytBox.classList.add('show');
      if (btnMediaNext) btnMediaNext.style.display = ytPlaylistIds.length > 1 ? '' : 'none';
      if (mediaLabel) mediaLabel.textContent = labelText || 'YouTube';
      if (btnMediaPause) btnMediaPause.textContent = 'Pause';
      window.isMusicPlaying = true;
      const runLoad = () => {
        window.userPausedMedia = false;
        ytPlayer.loadVideoById(ytPlaylistIds.at(0));
        setMediaVolumePercent(window.isDucked || window.isSpeaking ? 10 : 100);
      };
      if (ytPlayer && typeof ytPlayer.loadVideoById === 'function') runLoad();
      else { pendingYtAction = runLoad; loadYouTubeApi(); }
    });
  }
}

async function searchAndPlayAudius(query) {
  const hosts = [
    ['discoveryprovider', 'audius', 'co'],
    ['discoveryprovider2', 'audius', 'co'],
    ['discoveryprovider3', 'audius', 'co']
  ];
  for (let i = 0; i < hosts.length; i++) {
    try {
      const searchUrl = buildApiUrl(hosts.at(i), 'v1/tracks/search', {
        query: query,
        app_name: 'CapsuleHolographiqueMiku'
      });
      const res = await getJsonXHR(searchUrl);
      const tracks = (res && Array.isArray(res.data)) ? res.data : new Array();
      for (let j = 0; j < tracks.length; j++) {
        const tr = tracks.at(j);
        if (tr && tr.id && tr.is_streamable !== false && audioPlayer) {
          const rawStream = buildApiUrl(hosts.at(i), 'v1/tracks/' + tr.id + '/stream', {
            app_name: 'CapsuleHolographiqueMiku'
          });
          const artist = (tr.user && tr.user.name) ? tr.user.name : '';
          const label = artist ? (tr.title + ' - ' + artist) : tr.title;
          stopAllMedia();
          window.userPausedMedia = false;
          audioPlayer.src = '/api/audio-proxy?url=' + encodeURIComponent(rawStream);
          audioPlayer.volume = (window.isDucked || window.isSpeaking) ? 0.10 : 1.0;
          await audioPlayer.play();
          window.activeMediaType = 'audio';
          if (mediaBar) mediaBar.classList.add('show');
          if (btnMediaNext) btnMediaNext.style.display = 'none';
          if (mediaLabel) mediaLabel.textContent = label;
          if (btnMediaPause) btnMediaPause.textContent = 'Pause';
          window.isMusicPlaying = true;
          return label;
        }
      }
    } catch (e) {}
  }
  return null;
}

async function searchAndPlayRadio(stationQuery) {
  const radioHosts = [
    ['de1', 'api', 'radio-browser', 'info'],
    ['nl1', 'api', 'radio-browser', 'info'],
    ['at1', 'api', 'radio-browser', 'info']
  ];
  for (let i = 0; i < radioHosts.length; i++) {
    try {
      const url = buildApiUrl(radioHosts.at(i), 'json/stations/search', {
        name: stationQuery,
        limit: 5,
        order: 'votes',
        reverse: 'true',
        hidebroken: 'true'
      });
      const list = await getJsonXHR(url);
      if (Array.isArray(list)) {
        for (let j = 0; j < list.length; j++) {
          const st = list.at(j);
          const stream = st.url_resolved || st.url;
          if (stream && (stream.startsWith('https://') || stream.startsWith('http://')) && audioPlayer) {
            stopAllMedia();
            window.userPausedMedia = false;
            audioPlayer.src = '/api/audio-proxy?url=' + encodeURIComponent(stream);
            audioPlayer.volume = (window.isDucked || window.isSpeaking) ? 0.10 : 1.0;
            await audioPlayer.play();
            window.activeMediaType = 'audio';
            if (mediaBar) mediaBar.classList.add('show');
            if (btnMediaNext) btnMediaNext.style.display = 'none';
            if (mediaLabel) mediaLabel.textContent = 'Radio : ' + st.name;
            if (btnMediaPause) btnMediaPause.textContent = 'Pause';
            window.isMusicPlaying = true;
            return st.name;
          }
        }
      }
    } catch (e) {}
  }
  return null;
}

async function handleMusicCommand(rawQuery) {
const trimmed = rawQuery.trim();
const plain = normalizePlain(trimmed);
const directId = extractYouTubeId(trimmed);
if (directId) {
if (typeof triggerAnimation === 'function') triggerAnimation('happyJump', 2.4);
playYouTubeQueue(new Array(directId), 'Video YouTube');
speakFrench("Je lance votre video YouTube dans la page.");
return;
}
if (plain.includes('radio')) {
const stationName = removeStopWords(trimmed, [
'miku', 'mets', 'lance', 'ecoute', 'ecouter', 'joue', 'la', 'radio', 'fm', 'webradio'
]) || 'FIP';
if (typeof triggerAnimation === 'function') triggerAnimation('think', 2.2);
if (statusEl) statusEl.textContent = 'Recherche radio : ' + stationName + '...';
const playedRadio = await searchAndPlayRadio(stationName);
if (playedRadio) {
if (typeof triggerAnimation === 'function') triggerAnimation('happyJump', 2.4);
speakFrench("Je mets la radio " + playedRadio + ".");
return;
}
}
const forceYoutube = plain.includes('youtube');
const songQuery = removeStopWords(trimmed, [
'miku', 'joue', 'mets', 'lance', 'ecoute', 'ecouter', 'lire', 'lis', 'ouvre',
'sur', 'youtube', 'la', 'musique', 'une', 'chanson', 'de', 'du'
]) || 'Hatsune Miku';
if (typeof triggerAnimation === 'function') triggerAnimation('think', 2.2);
if (statusEl) statusEl.textContent = 'Recherche : ' + songQuery + '...';
if (!forceYoutube) {
const playedLabel = await searchAndPlayAudius(songQuery);
if (playedLabel) {
if (typeof triggerAnimation === 'function') triggerAnimation('happyJump', 2.5);
speakFrench("Je lance " + playedLabel + ".");
return;
}
}
const ytIds = await searchYouTubeEmbeddableIds(songQuery);
if (ytIds.length > 0) {
if (typeof triggerAnimation === 'function') triggerAnimation('happyJump', 2.5);
playYouTubeQueue(ytIds, 'YouTube : ' + songQuery);
speakFrench("Je lance " + songQuery + " sur YouTube.");
return;
}
const fallbackAudius = await searchAndPlayAudius(songQuery);
if (fallbackAudius) {
if (typeof triggerAnimation === 'function') triggerAnimation('happyJump', 2.5);
speakFrench("Je lance " + fallbackAudius + ".");
return;
}
if (typeof triggerAnimation === 'function') triggerAnimation('surprised', 2.0);
speakFrench("Desolee, je n'ai trouve aucune video lisible pour " + songQuery + ".");
}
// =========================================================
// 4. METEO ACTUELLE & PREVISIONS DEMAIN / APRES-DEMAIN
// =========================================================
function extractCityName(rawQuery) {
const stopWords = [
'miku', 'meteo', 'prevision', 'previsions', 'quel', 'quelle', 'quels', 'quelles',
'temps', 'fait', 'fera', 'il', 't', 'sera', 'a', 'au', 'aux',
'sur', 'de', 'du', 'des', 'la', 'le', 'les', 'en', 'pour', 'dans',
'vers', 'chez', 'ville', 'aujourd', 'hui', 'demain', 'apres',
'donne', 'moi', 'dis', 'est', 'temperature', 'actuelle', 'maintenant'
];
return removeStopWords(rawQuery, stopWords) || 'paris';
}
function weatherCodeToText(code) {
if (code === 0) return 'un ciel degage';
if (code === 1 || code === 2) return 'un ciel partiellement nuageux';
if (code === 3) return 'un temps couvert';
if (code === 45 || code === 48) return 'du brouillard';
if (code >= 51 && code <= 67) return 'de la pluie';
if (code >= 71 && code <= 77) return 'de la neige';
if (code >= 80 && code <= 82) return 'des averses';
return "de l'orage";
}
async function findCoords(city) {
const presets = {
'paris': { name: 'Paris', lat: 48.8566, lon: 2.3522 },
'lyon': { name: 'Lyon', lat: 45.7640, lon: 4.8357 },
'marseille': { name: 'Marseille', lat: 43.2965, lon: 5.3698 },
'toulouse': { name: 'Toulouse', lat: 43.6047, lon: 1.4442 },
'nice': { name: 'Nice', lat: 43.7102, lon: 7.2620 },
'nantes': { name: 'Nantes', lat: 47.2184, lon: -1.5536 },
'strasbourg': { name: 'Strasbourg', lat: 48.5734, lon: 7.7521 },
'montpellier': { name: 'Montpellier', lat: 43.6108, lon: 3.8767 },
'bordeaux': { name: 'Bordeaux', lat: 44.8378, lon: -0.5792 },
'lille': { name: 'Lille', lat: 50.6292, lon: 3.0573 },
'rennes': { name: 'Rennes', lat: 48.1173, lon: -1.6778 },
'annecy': { name: 'Annecy', lat: 45.8992, lon: 6.1294 },
'grenoble': { name: 'Grenoble', lat: 45.1885, lon: 5.7245 },
'tokyo': { name: 'Tokyo', lat: 35.6762, lon: 139.6503 }
};
if (presets[city]) return presets[city];
try {
const u1 = buildApiUrl(['api-adresse', 'data', 'gouv', 'fr'], 'search/', {
q: city,
type: 'municipality',
limit: 1
});
const d1 = await getJsonXHR(u1);
if (d1 && d1.features && d1.features.length) {
const f = d1.features.at(0);
return {
name: f.properties.city || f.properties.name,
lat: f.geometry.coordinates.at(1),
lon: f.geometry.coordinates.at(0)
};
}
} catch (e) {}
try {
const u2 = buildApiUrl(['geocoding-api', 'open-meteo', 'com'], 'v1/search', {
name: city,
count: 1,
language: 'fr',
format: 'json'
});
const d2 = await getJsonXHR(u2);
if (d2 && d2.results && d2.results.length) {
const r0 = d2.results.at(0);
return {
name: r0.name,
lat: r0.latitude,
lon: r0.longitude
};
}
} catch (e) {}
try {
const u3 = buildApiUrl(['photon', 'komoot', 'io'], 'api/', {
q: city,
limit: 1
});
const d3 = await getJsonXHR(u3);
if (d3 && d3.features && d3.features.length) {
const f = d3.features.at(0);
return {
name: f.properties.name || city,
lat: f.geometry.coordinates.at(1),
lon: f.geometry.coordinates.at(0)
};
}
} catch (e) {}
return null;
}
async function handleWeather(rawQuery) {
if (typeof triggerAnimation === 'function') triggerAnimation('think', 2.2);
const plain = normalizePlain(rawQuery);
const isAfterTomorrow = plain.includes('apres demain') || plain.includes('apres-demain');
const isTomorrow = !isAfterTomorrow && plain.includes('demain');
const dayOffset = isAfterTomorrow ? 2 : (isTomorrow ? 1 : 0);
const city = extractCityName(rawQuery);
if (statusEl) statusEl.textContent = 'Recherche meteo' + (dayOffset === 1 ? ' de demain' : (dayOffset === 2 ? " d'apres-demain" : '')) + ' pour ' + city + '...';
const place = await findCoords(city);
if (!place) {
if (typeof triggerAnimation === 'function') triggerAnimation('surprised', 2.0);
speakFrench("Je n'ai pas trouve la ville " + city + ".");
return;
}
const lat = Number(place.lat).toFixed(4);
const lon = Number(place.lon).toFixed(4);
try {
if (dayOffset > 0) {
const fUrl = buildApiUrl(['api', 'open-meteo', 'com'], 'v1/forecast', {
latitude: lat,
longitude: lon,
daily: 'weather_code,temperature_2m_max,temperature_2m_min',
timezone: 'auto',
forecast_days: 3
});
const fData = await getJsonXHR(fUrl);
if (fData && fData.daily && Array.isArray(fData.daily.temperature_2m_max) && fData.daily.temperature_2m_max.length > dayOffset) {
const tMin = Math.round(fData.daily.temperature_2m_min.at(dayOffset));
const tMax = Math.round(fData.daily.temperature_2m_max.at(dayOffset));
const ciel = weatherCodeToText(fData.daily.weather_code.at(dayOffset));
const labelJour = dayOffset === 1 ? 'Demain' : 'Apres-demain';
if (typeof triggerAnimation === 'function') triggerAnimation('nod', 2.2);
speakFrench(labelJour + ' a ' + place.name + ', il est prevu ' + ciel + ' avec des temperatures allant de ' + tMin + ' a ' + tMax + ' degres.');
return;
}
} else {
const wUrl = buildApiUrl(['api', 'open-meteo', 'com'], 'v1/forecast', {
latitude: lat,
longitude: lon,
current: 'temperature_2m,weather_code'
});
const wData = await getJsonXHR(wUrl);
if (wData && wData.current && typeof wData.current.temperature_2m === 'number') {
const temp = Math.round(wData.current.temperature_2m);
const ciel = weatherCodeToText(wData.current.weather_code);
if (typeof triggerAnimation === 'function') triggerAnimation('nod', 2.2);
speakFrench('A ' + place.name + ', il fait actuellement ' + temp + ' degres avec ' + ciel + '.');
return;
}
}
} catch (err) {
const msg = err && err.message ? err.message : 'erreur';
speakFrench('Erreur meteo : ' + msg);
}
}
// =========================================================
// 5. BASE DE CONNAISSANCES WIKIPEDIA (FR) - JSONP SANS CORS
// =========================================================
function extractWikiTopic(rawQuery) {
const stopWords = [
'miku', 'qu', 'est', 'ce', 'que', 'qui', 'etait', 'definition',
'explique', 'moi', 'parle', 'de', 'du', 'des', 'le', 'la', 'les',
'l', 'un', 'une', 'd', 'wikipedia', 'recherche', 'cherche',
'infos', 'information', 'informations', 'sur', 'sais', 'tu', 'connais'
];
return removeStopWords(rawQuery, stopWords);
}
function cleanWikiExtract(rawExtract) {
if (!rawExtract) return '';
let noParens = '';
let depth = 0;
for (let i = 0; i < rawExtract.length; i++) {
const ch = rawExtract.charAt(i);
if (ch === '(') { depth++; continue; }
if (ch === ')') { if (depth > 0) depth--; continue; }
if (depth === 0) noParens += ch;
}
const txt = noParens.split('  ').join(' ').trim();
const sentences = splitSentencesSimple(txt);
let summary = sentences.slice(0, 2).join(' ').trim();
if (summary.length > 340) {
summary = summary.slice(0, 337) + '...';
}
return summary;
}
function wikiJsonp(paramsObj) {
return new Promise((resolve, reject) => {
const cbName = 'wikiCb_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
const script = document.createElement('script');
const timer = setTimeout(() => {
cleanup();
reject(new Error('Delai Wikipedia depasse'));
}, 8000);
function cleanup() {
clearTimeout(timer);
try { delete window[cbName]; } catch (e) { window[cbName] = undefined; }
if (script.parentNode) script.parentNode.removeChild(script);
}
window[cbName] = function(data) {
cleanup();
resolve(data);
};
const fullParams = Object.assign({ format: 'json', callback: cbName }, paramsObj);
script.src = buildApiUrl(['fr', 'wikipedia', 'org'], 'w/api.php', fullParams);
script.onerror = function() {
cleanup();
reject(new Error('Connexion Wikipedia impossible'));
};
document.head.appendChild(script);
});
}
async function handleWikipedia(rawQuery) {
if (typeof triggerAnimation === 'function') triggerAnimation('think', 2.4);
const topic = extractWikiTopic(rawQuery);
if (!topic) {
speakFrench("Sur quel sujet souhaitez-vous que je fasse une recherche ?");
return;
}
if (statusEl) statusEl.textContent = 'Recherche Wikipedia : ' + topic + '...';
try {
const searchData = await wikiJsonp({
action: 'query',
list: 'search',
srsearch: topic,
srlimit: 1
});
const hits = (searchData && searchData.query && Array.isArray(searchData.query.search))
? searchData.query.search
: new Array();
if (!hits.length) {
if (typeof triggerAnimation === 'function') triggerAnimation('surprised', 2.0);
speakFrench("Je n'ai trouve aucun article sur Wikipedia concernant " + topic + ".");
return;
}
const bestTitle = hits.at(0).title;
const extractData = await wikiJsonp({
action: 'query',
prop: 'extracts',
exintro: 1,
explaintext: 1,
redirects: 1,
titles: bestTitle
});
const pages = (extractData && extractData.query && extractData.query.pages)
? extractData.query.pages
: {};
let rawText = '';
for (const pageId in pages) {
if (Object.prototype.hasOwnProperty.call(pages, pageId) && pages[pageId].extract) {
rawText = pages[pageId].extract;
break;
}
}
const summary = cleanWikiExtract(rawText);
if (!summary || summary.toLowerCase().includes('peut faire reference a')) {
speakFrench("J'ai trouve plusieurs sujets pour " + bestTitle + ". Pouvez-vous preciser votre demande ?");
return;
}
if (typeof triggerAnimation === 'function') triggerAnimation('nod', 2.4);
speakFrench(summary);
} catch (err) {
const msg = err && err.message ? err.message : 'erreur';
speakFrench('Erreur Wikipedia : ' + msg);
}
}
// =========================================================
// 6. CONTROLE DES LAMPES PHILIPS HUE (COULEURS, PIECES, INTENSITE)
// =========================================================
function parseHueColor(plainText) {
if (plainText.includes('miku') || plainText.includes('cyan') || plainText.includes('turquoise')) {
return { hue: 31500, sat: 254, label: 'bleu turquoise Miku' };
}
if (plainText.includes('rouge')) return { hue: 0, sat: 254, label: 'rouge' };
if (plainText.includes('orange')) return { hue: 5500, sat: 254, label: 'orange' };
if (plainText.includes('jaune')) return { hue: 11000, sat: 254, label: 'jaune' };
if (plainText.includes('vert') || plainText.includes('verte')) return { hue: 25500, sat: 254, label: 'vert' };
if (plainText.includes('bleu') || plainText.includes('bleue')) return { hue: 46920, sat: 254, label: 'bleu' };
if (plainText.includes('violet') || plainText.includes('violette') || plainText.includes('mauve')) {
return { hue: 50000, sat: 254, label: 'violet' };
}
if (plainText.includes('rose') || plainText.includes('magenta')) return { hue: 56100, sat: 254, label: 'rose' };
if (plainText.includes('blanc chaud') || plainText.includes('chaude') || plainText.includes('tamise') || plainText.includes('lecture')) {
return { ct: 420, label: 'blanc chaud' };
}
if (plainText.includes('blanc froid') || plainText.includes('froide') || plainText.includes('jour')) {
return { ct: 180, label: 'blanc froid' };
}
if (plainText.includes('blanc') || plainText.includes('blanche') || plainText.includes('normale')) {
return { ct: 300, label: 'blanc neutre' };
}
return null;
}
function extractHueTarget(rawQuery) {
const stopWords = [
'miku', 'allume', 'allumer', 'eteins', 'eteint', 'eteindre', 'eteignez', 'ferme', 'coupe', 'mets', 'mettre',
'passe', 'change', 'regle', 'baisse', 'diminue', 'augmente', 'monte',
'la', 'le', 'les', 'l', 'de', 'du', 'des', 'dans', 'en', 'a', 'au', 'aux',
'lumiere', 'lumieres', 'lampe', 'lampes', 'eclairage', 'couleur', 'ambiance',
'luminosite', 'intensite', 'pourcent', 'rouge', 'orange', 'jaune', 'vert', 'verte',
'bleu', 'bleue', 'cyan', 'turquoise', 'violet', 'violette', 'mauve', 'rose',
'magenta', 'blanc', 'blanche', 'chaud', 'chaude', 'froid', 'froide', 'tamise',
'lecture', 'jour', 'normale', 'maximum', 'max', 'minimum', 'min'
];
const words = normalizePlain(rawQuery).split(' ');
const kept = new Array();
for (let i = 0; i < words.length; i++) {
const w = words.at(i).trim();
if (!w) continue;
if (!isNaN(Number(w))) continue;
if (stopWords.indexOf(w) === -1) kept.push(w);
}
return kept.join(' ').trim() || 'all';
}
async function handleHueCommand(rawQuery) {
if (typeof triggerAnimation === 'function') triggerAnimation('think', 1.8);
const plain = normalizePlain(rawQuery);
const payload = {};
const speechParts = new Array();
const isTurnOff = (
  plain.includes('etein') ||
  plain.includes('coupe') ||
  plain.includes('ferme') ||
  plain.includes('off')
);

if (isTurnOff) {
  payload.on = false;
} else {
  payload.on = true;
  const colorInfo = parseHueColor(plain);
  if (colorInfo) {
    if (typeof colorInfo.hue === 'number') {
      payload.hue = colorInfo.hue;
      payload.sat = colorInfo.sat;
    }
    if (typeof colorInfo.ct === 'number') {
      payload.ct = colorInfo.ct;
    }
    speechParts.push('en ' + colorInfo.label);
  }
}
let pct = null;
const pctMatch = plain.match(/(\d{1,3})\s*(?:%|pourcent|pour cent)?/);
if (pctMatch) {
const num = parseInt(pctMatch[1], 10);
if (num >= 0 && num <= 100) pct = num;
} else if (plain.includes('maximum') || plain.includes('a fond') || plain.includes('max')) {
pct = 100;
} else if (plain.includes('minimum') || plain.includes('min') || plain.includes('tamise')) {
pct = 20;
} else if (plain.includes('moitie') || plain.includes('demi')) {
pct = 50;
}
if (pct !== null) {
if (pct === 0) {
payload.on = false;
} else {
payload.on = true;
payload.bri = Math.max(1, Math.round((pct / 100) * 254));
speechParts.push('a ' + pct + ' pour cent');
}
}
payload.target = extractHueTarget(rawQuery);
try {
const res = await fetch('/api/hue', {
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify(payload)
});
const data = await res.json();
if (!res.ok || !data.ok) {
if (typeof triggerAnimation === 'function') triggerAnimation('surprised', 2.0);
speakFrench("Erreur Philips Hue : " + (data.error || "pont inaccessible"));
return;
}
const cible = data.target || 'les lumieres';
if (typeof triggerAnimation === 'function') triggerAnimation('nod', 2.0);
if (payload.on === false) {
speakFrench("J'eteins " + cible + ".");
} else if (speechParts.length > 0) {
speakFrench("Je regle " + cible + " " + speechParts.join(' ') + ".");
} else {
speakFrench("J'allume " + cible + ".");
}
} catch (err) {
speakFrench("Impossible de joindre le pont Philips Hue.");
}
}
// =========================================================
// 7. CONTROLE DES LOGICIELS PC (LISTE BLANCHE AUTOMATIQUE)
// =========================================================
window.whitelistedApps = new Array();

async function loadWhitelistedApps() {
  try {
    const res = await fetch('/api/apps', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (data && Array.isArray(data.apps)) {
      window.whitelistedApps = data.apps;
    }
  } catch (e) {}
}

loadWhitelistedApps();

function matchWhitelistedApp(plainText) {
  if (!Array.isArray(window.whitelistedApps) || !window.whitelistedApps.length) return null;
  for (let i = 0; i < window.whitelistedApps.length; i++) {
    const app = window.whitelistedApps.at(i);
    if (app && app.key && plainText.includes(app.key)) {
      return app;
    }
  }
  return null;
}

async function handleAppCommand(action, appKey) {
  if (typeof triggerAnimation === 'function') triggerAnimation('think', 1.8);
  try {
    const res = await fetch('/api/app', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: action, app: appKey })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      if (typeof triggerAnimation === 'function') triggerAnimation('surprised', 2.0);
      speakFrench(data.error || "Impossible de piloter ce logiciel.");
      return;
    }
    if (typeof triggerAnimation === 'function') triggerAnimation('nod', 2.0);
    if (action === 'close') {
      speakFrench("Je ferme " + data.name + ".");
    } else {
      speakFrench("J'ouvre " + data.name + ".");
    }
  } catch (err) {
    speakFrench("Erreur de communication avec le serveur PC.");
  }
}
// =========================================================
// 8. CONTROLE TV SAMSUNG & PLAYSTATION 5
// =========================================================
async function handleMediaDeviceCommand(rawQuery) {
  if (typeof triggerAnimation === 'function') triggerAnimation('think', 1.8);
  const plain = normalizePlain(rawQuery);

  const isPs5 = (
    plain.includes('ps5') || plain.includes('ps 5') ||
    plain.includes('playstation') || plain.includes('play station') ||
    plain.includes('console') || plain.includes('la play')
  );
  const device = isPs5 ? 'ps5' : 'tv';

    const isOff = (
    plain.includes('etein') || plain.includes('coupe') ||
    plain.includes('veille') || plain.includes('arrete') ||
    plain.includes('ferme') || plain.includes('off')
  );

  let action = isOff ? 'off' : 'on';
  if (device === 'tv') {
    if (plain.includes('monte le son') || plain.includes('augmente le son') || plain.includes('monte le volume')) {
      action = 'vol_up';
    } else if (plain.includes('baisse le son') || plain.includes('diminue le son') || plain.includes('baisse le volume')) {
      action = 'vol_down';
    } else if (plain.includes('coupe le son') || plain.includes('mute') || plain.includes('muet')) {
      action = 'mute';
    }
  }

  try {
    const res = await fetch('/api/media_device', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device: device, action: action })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      if (typeof triggerAnimation === 'function') triggerAnimation('surprised', 2.0);
    const cleanErr = (data.error && !data.error.includes(device.toUpperCase()) && !/[0-9A-F]{8,}/i.test(data.error))
  ? data.error
  : "Impossible de piloter l'appareil pour le moment.";
speakFrench(cleanErr);
      return;
    }
    if (typeof triggerAnimation === 'function') triggerAnimation('nod', 2.0);
    speakFrench(data.message || "C'est fait !");
  } catch (err) {
    speakFrench("Erreur de communication avec le serveur PC.");
  }
}
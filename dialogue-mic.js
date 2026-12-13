// =========================================================
// 6. MOT-CLE "MIKU" & DIALOGUE IA OLLAMA (QWEN2.5:3B + MEMOIRE AUTO)
// =========================================================
const btnOllama = document.getElementById('btnOllama');

const defaultHost = window.location.hostname || '127.0.0.1';
let ollamaBaseUrl = localStorage.getItem('miku_ollama_url') || ('http://' + defaultHost + ':11434');
let ollamaModel = localStorage.getItem('miku_ollama_model') || 'qwen2.5:3b';

const MEMORY_STORAGE_KEY = 'miku_server_memory_cache_v2';
const RECENT_CONTEXT_LIMIT = 14;

function safeNormalizePlain(str) {
  if (typeof window.normalizePlain === 'function') {
    return window.normalizePlain(str);
  }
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

let memoryStore = {
  facts: new Array(),
  long_term_summary: '',
  recent_history: new Array(),
  all_interactions: new Array()
};

try {
  const cached = localStorage.getItem(MEMORY_STORAGE_KEY);
  if (cached) {
    const parsed = JSON.parse(cached);
    if (parsed && typeof parsed === 'object') {
      memoryStore.facts = Array.isArray(parsed.facts) ? parsed.facts : new Array();
      memoryStore.long_term_summary = typeof parsed.long_term_summary === 'string' ? parsed.long_term_summary : '';
      memoryStore.recent_history = Array.isArray(parsed.recent_history) ? parsed.recent_history : new Array();
      memoryStore.all_interactions = Array.isArray(parsed.all_interactions) ? parsed.all_interactions : new Array();
    }
  }
} catch (e) {}

async function loadMemoryFromServer() {
  try {
    const res = await fetch('/api/memory', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (data && typeof data === 'object') {
      memoryStore.facts = Array.isArray(data.facts) ? data.facts : new Array();
      memoryStore.long_term_summary = typeof data.long_term_summary === 'string' ? data.long_term_summary : '';
      memoryStore.recent_history = Array.isArray(data.recent_history) ? data.recent_history : new Array();
      memoryStore.all_interactions = Array.isArray(data.all_interactions) ? data.all_interactions : new Array();
      localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(memoryStore));
    }
  } catch (e) {}
}

function syncMemoryToServer() {
  if (memoryStore.recent_history.length > RECENT_CONTEXT_LIMIT) {
    memoryStore.recent_history = memoryStore.recent_history.slice(memoryStore.recent_history.length - RECENT_CONTEXT_LIMIT);
  }
  try {
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(memoryStore));
  } catch (e) {}
  fetch('/api/memory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(memoryStore)
  }).catch(() => {});
}

loadMemoryFromServer();

function clearAllMemory() {
  memoryStore = {
    facts: new Array(),
    long_term_summary: '',
    recent_history: new Array(),
    all_interactions: new Array()
  };
  syncMemoryToServer();
}

function addPermanentFact(factText) {
  const clean = (factText || '').replace(/^[-•*\s]+/, '').trim();
  if (!clean || clean.length < 3) return;
  const lowNew = clean.toLowerCase();
  const exists = memoryStore.facts.some(f => f.toLowerCase() === lowNew);
  if (!exists) {
    memoryStore.facts.push(clean);
    memoryStore.all_interactions.push({
      date: new Date().toISOString(),
      role: 'fact',
      content: clean
    });
  }
  syncMemoryToServer();
}

if (btnOllama) {
  btnOllama.classList.add('active');
  btnOllama.addEventListener('click', () => {
    const newUrl = prompt(
      'Adresse du serveur Ollama sur votre PC (ex: http://192.168.1.25:11434) :',
      ollamaBaseUrl
    );
    if (newUrl === null) return;
    const cleanUrl = newUrl.trim().replace(/\/+$/, '');
    if (cleanUrl) {
      ollamaBaseUrl = cleanUrl;
      localStorage.setItem('miku_ollama_url', ollamaBaseUrl);
    }

    const newModel = prompt(
      'Nom du modele Ollama (ex: qwen2.5:3b, qwen2.5:1.5b) :',
      ollamaModel
    );
    if (newModel !== null && newModel.trim()) {
      ollamaModel = newModel.trim();
      localStorage.setItem('miku_ollama_model', ollamaModel);
    }

    const totalSaved = memoryStore.all_interactions.length;
    const resetMem = confirm(
      'Ollama configure (' + ollamaModel + ').\n' +
      'Interactions archivees sur le PC : ' + totalSaved + ' messages | Faits retenus : ' + memoryStore.facts.length + '.\n\n' +
      'Voulez-vous effacer toute la memoire sur le PC ? (Annuler = tout conserver)'
    );
    if (resetMem) {
      clearAllMemory();
      if (statusEl) statusEl.textContent = 'Memoire PC effacee';
    } else {
      if (statusEl) statusEl.textContent = 'Ollama pret (' + ollamaModel + ', ' + memoryStore.facts.length + ' souvenirs)';
    }
  });
}

function parseAiMoodAndCleanText(rawReply) {
  let text = (rawReply || '').trim();
  let anim = 'nod';
  let dur = 2.4;
  const extractedFacts = new Array();

  // 1. Extraire et supprimer les balises [MEMOIRE: ...]
  text = text.replace(/\[\s*M[ÉE]MOIRE\s*:?\s*([^\]]+)\]/gi, (match, factContent) => {
    const cleanFact = factContent.trim();
    if (cleanFact.length > 2) extractedFacts.push(cleanFact);
    return '';
  });

  // 2. Detecter l'animation (avec ou sans accents/crochets)
  const normHead = safeNormalizePlain(text.slice(0, 40));
  const moodMap = [
    { key: 'joie', anim: 'happyJump', dur: 2.5 },
    { key: 'salut', anim: 'wave', dur: 2.6 },
    { key: 'pense', anim: 'think', dur: 2.4 },
    { key: 'surprise', anim: 'surprised', dur: 2.2 },
    { key: 'clin', anim: 'winkCheer', dur: 2.4 },
    { key: 'fiere', anim: 'handsOnHips', dur: 2.5 },
    { key: 'reverence', anim: 'bow', dur: 2.3 },
    { key: 'oui', anim: 'nod', dur: 2.0 }
  ];

  for (let i = 0; i < moodMap.length; i++) {
    const item = moodMap.at(i);
    if (normHead.includes(item.key)) {
      anim = item.anim;
      dur = item.dur;
      break;
    }
  }

  // 3. Supprimer TOUTES les balises entre crochets [...] ou parentheses d'action (...)
  text = text.replace(/\[[^\]]*\]/g, ' ');
  text = text.replace(/\(\s*(joie|salut|pense|surprise|clin|fi[eè]re|r[eé]v[eé]rence|oui)[^)]*\)/gi, ' ');

  // 4. Supprimer le mot-cle d'action s'il est ecrit en majuscules au tout debut sans crochets
  text = text.replace(/^\s*(JOIE|SALUT|PENSE|SURPRISE|CLIN|FI[EÈ]RE|R[EÉ]V[EÉ]RENCE|OUI)\s*[:\-–.,!]?\s*/i, '');

  // 5. Nettoyer les caracteres parasites (*, #, espaces multiples)
  text = text.replace(/\*/g, '').replace(/#/g, '').replace(/\s+/g, ' ').trim();

  return { cleanText: text, anim: anim, dur: dur, facts: extractedFacts };
}

async function askOllamaWithMemory(userMessage) {
  if (typeof triggerAnimation === 'function') triggerAnimation('think', 3.0);
  if (statusEl) statusEl.textContent = 'Miku reflechit (' + ollamaModel + ')...';

  const now = new Date();
  const dateContext = now.toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  }) + ' a ' + now.getHours() + 'h' + String(now.getMinutes()).padStart(2, '0');

  let memoryBlock = '';
  if (memoryStore.facts.length > 0) {
    memoryBlock += "\nSouvenirs deja connus sur l'utilisateur (a utiliser naturellement) : " + memoryStore.facts.join(' ; ') + ".";
  }
  if (memoryStore.long_term_summary) {
    memoryBlock += "\nContexte passe : " + memoryStore.long_term_summary;
  }

  const systemPrompt =
    "Tu es Hatsune Miku, une assistante holographique chaleureuse, enjouee et bienveillante dans une capsule holographique. " +
    "Date et heure : " + dateContext + "." + memoryBlock + "\n" +
    "Regles strictes :\n" +
    "1. Commence obligatoirement ta reponse par UNE balise parmi : [JOIE], [SALUT], [PENSE], [SURPRISE], [CLIN], [FIERE], [REVERENCE], [OUI].\n" +
    "2. Reponds en francais naturel et oral en 2 a 4 phrases courtes maximum, sans markdown, sans listes, sans emojis ni asterisques.\n" +
    "3. Si l'utilisateur te donne une information personnelle (prenom, gout, projet, habitude, entourage, evenement) qui n'est pas encore dans tes souvenirs, ajoute a la toute fin de ta reponse : [MEMOIRE: fait resume en quelques mots]. Sinon n'ajoute rien.";

  const nowIso = now.toISOString();
  memoryStore.recent_history.push({ role: 'user', content: userMessage });
  memoryStore.all_interactions.push({ date: nowIso, role: 'user', content: userMessage });

  if (memoryStore.recent_history.length > RECENT_CONTEXT_LIMIT) {
    memoryStore.recent_history = memoryStore.recent_history.slice(memoryStore.recent_history.length - RECENT_CONTEXT_LIMIT);
  }

  const messagesPayload = [{ role: 'system', content: systemPrompt }].concat(memoryStore.recent_history);

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    const response = await fetch(ollamaBaseUrl + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: ollamaModel,
        messages: messagesPayload,
        stream: false,
        options: {
          temperature: 0.7,
          num_ctx: 2048
        }
      })
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      let errDetail = 'HTTP ' + response.status;
      try {
        const errJson = await response.json();
        if (errJson && errJson.error) errDetail += ' - ' + errJson.error;
      } catch (e) {}
      throw new Error(errDetail);
    }

    const data = await response.json();
    const rawAssistantText = (data && data.message && data.message.content) ? data.message.content : '';

    if (!rawAssistantText) {
      throw new Error('Reponse vide');
    }

    const parsed = parseAiMoodAndCleanText(rawAssistantText);
    const cleanReply = parsed.cleanText || "Je suis la !";

    if (parsed.facts && parsed.facts.length > 0) {
      for (let i = 0; i < parsed.facts.length; i++) {
        addPermanentFact(parsed.facts.at(i));
      }
    }

    memoryStore.recent_history.push({ role: 'assistant', content: cleanReply });
    memoryStore.all_interactions.push({ date: new Date().toISOString(), role: 'assistant', content: cleanReply });
syncMemoryToServer();
if (typeof triggerAnimation === 'function') triggerAnimation(parsed.anim, parsed.dur);
if (typeof speakFrench === 'function') speakFrench(cleanReply);
} catch (err) {
if (memoryStore.recent_history.length && memoryStore.recent_history.at(-1).role === 'user') {
memoryStore.recent_history.pop();
}
if (memoryStore.all_interactions.length && memoryStore.all_interactions.at(-1).role === 'user') {
memoryStore.all_interactions.pop();
}
if (typeof triggerAnimation === 'function') triggerAnimation('surprised', 2.2);
const reason = (err && err.name === 'AbortError') ? 'delai depasse' : (err && err.message ? err.message : 'connexion impossible');
if (statusEl) statusEl.textContent = 'Erreur Ollama : ' + reason;
if (typeof speakFrench === 'function') speakFrench("Ollama a rencontre une erreur : " + reason);
}
}
function extractAfterWakeWord(rawText) {
const wakeVariants = [
'miku', 'mikou', 'micou', 'miko', 'mickou', 'myku', 'miquou',
'mickey', 'mickeys', 'nikou', 'nicou', 'mi-cou', 'mi-kou', 'mie'
];
const plainFull = safeNormalizePlain(rawText)
.split('mi cou').join('miku')
.split('mi kou').join('miku')
.split('mie coup').join('miku')
.split('mie cou').join('miku');
const words = plainFull.split(' ');
let found = false;
const keptWords = new Array();
for (let i = 0; i < words.length; i++) {
const w = words.at(i).trim();
if (!w) continue;
if (wakeVariants.indexOf(w) !== -1) {
found = true;
} else {
keptWords.push(w);
}
}
if (!found && Date.now() > (window.awakeUntil || 0)) return null;
return {
wakeDetected: found,
command: keptWords.join(' ').trim()
};
}
function tryCalculate(low) {
let cleaned = low
.split('combien font').join('')
.split('calcule').join('')
.split('multiplie par').join('')
.split('divise par').join('/')
.split('fois').join('')
.split('x').join('')
.split('plus').join('+')
.split('moins').join('-')
.split(',').join('.');
let expr = '';
const allowed = '0123456789+/.-';
for (let i = 0; i < cleaned.length; i++) {
const ch = cleaned.charAt(i);
if (allowed.indexOf(ch) !== -1) expr += ch;
}
if (!expr) return null;
let opIdx = -1;
let opChar = '';
for (let i = 1; i < expr.length; i++) {
const c = expr.charAt(i);
if (c === '+' || c === '-' || c === '' || c === '/') {
opIdx = i;
opChar = c;
break;
}
}
if (opIdx === -1) return null;
const a = parseFloat(expr.slice(0, opIdx));
const b = parseFloat(expr.slice(opIdx + 1));
if (!isFinite(a) || !isFinite(b)) return null;
let res = NaN;
if (opChar === '+') res = a + b;
else if (opChar === '-') res = a - b;
else if (opChar === '') res = a * b;
else if (opChar === '/' && b !== 0) res = a / b;
if (typeof res === 'number' && isFinite(res)) {
return 'Cela fait ' + String(Math.round(res * 100) / 100).split('.').join(' virgule ') + '.';
}
return null;
}
function isWikiQuery(plain) {
const triggers = [
'c est quoi', 'qu est ce que', 'qu est ce qu', 'qui est', 'qui etait',
'definition', 'explique', 'parle moi de', 'parle de', 'wikipedia',
'recherche', 'cherche', 'infos sur', 'information sur', 'informations sur',
'que sais tu sur', 'connais tu'
];
for (let i = 0; i < triggers.length; i++) {
if (plain.includes(triggers.at(i))) return true;
}
return false;
}
function processQuestion(rawText, fromVoice = false) {
let q = rawText.trim();
if (fromVoice) {
const extracted = extractAfterWakeWord(q);
if (extracted === null) {
window.awakeUntil = 0;
if (!window.isSpeaking && typeof restoreMediaVolume === 'function') restoreMediaVolume();
if (statusEl) statusEl.textContent = 'En veille (dites Miku)...';
return;
}
if (typeof duckMediaVolume === 'function') duckMediaVolume(10000);
if (extracted.command === '') {
window.awakeUntil = Date.now() + 10000;
if (typeof triggerAnimation === 'function') triggerAnimation('wave', 2.4);
if (typeof speakFrench === 'function') speakFrench("Oui, je vous ecoute !", true);
return;
}
q = extracted.command;
}
window.awakeUntil = 0;
const low = q.toLowerCase();
const plain = safeNormalizePlain(q);
if (plain.startsWith('retiens que ') || plain.startsWith('note que ') || plain.startsWith('souviens toi que ') || plain.startsWith('enregistre que ')) {
const fact = q.replace(/^(retiens|note|souviens[- ]toi|enregistre)\s+que\s+/i, '').trim();
if (fact) {
addPermanentFact(fact);
if (typeof triggerAnimation === 'function') triggerAnimation('nod', 2.2);
if (typeof speakFrench === 'function') speakFrench("C'est bien note dans ma memoire permanente sur votre ordinateur : " + fact);
return;
}
}
if (plain.includes('qu est ce que tu sais sur moi') || plain.includes('que sais tu sur moi') || plain.includes('lis ta memoire')) {
if (memoryStore.facts.length === 0 && !memoryStore.long_term_summary) {
if (typeof triggerAnimation === 'function') triggerAnimation('think', 2.0);
if (typeof speakFrench === 'function') speakFrench("Je n'ai pas encore enregistre de faits particuliers sur vous. Parlez-moi simplement de toi et je m'en souviendrai !");
} else {
if (typeof triggerAnimation === 'function') triggerAnimation('happyJump', 2.4);
const parts = new Array();
if (memoryStore.facts.length > 0) parts.push("Voici ce que j'ai note : " + memoryStore.facts.join(', ') + ".");
if (memoryStore.long_term_summary) parts.push(memoryStore.long_term_summary);
if (typeof speakFrench === 'function') speakFrench(parts.join(' '));
}
return;
}
if (plain.includes('oublie notre conversation') || plain.includes('efface ta memoire') || plain.includes('reinitialise ta memoire')) {
clearAllMemory();
if (typeof triggerAnimation === 'function') triggerAnimation('bow', 2.2);
if (typeof speakFrench === 'function') speakFrench("C'est fait, j'ai efface le fichier de memoire sur votre PC. Nous repartons de zero !");
return;
}
if (plain.includes('bonne nuit')) {
  window.nightPreference = 'on';
  localStorage.setItem('miku_night_mode', 'on');
  window.lastHueNightSynced = true;
  if (typeof applyNightState === 'function') applyNightState(true, true);
  if (typeof stopAllMedia === 'function') stopAllMedia();
  fetch('/api/hue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target: 'all', on: false })
  }).catch(() => {});
  if (typeof triggerAnimation === 'function') triggerAnimation('bow', 2.4);
  if (typeof speakFrench === 'function') speakFrench("Bonne nuit ! J'eteins toutes les lumieres et je passe en veille.");
  return;
}

if (plain.includes('mode nuit') || plain.includes('va dormir')) {
  window.nightPreference = 'on';
  localStorage.setItem('miku_night_mode', 'on');
  if (typeof applyNightState === 'function') applyNightState(true, true);
  if (typeof triggerAnimation === 'function') triggerAnimation('bow', 2.2);
  if (typeof speakFrench === 'function') speakFrench("Je passe en mode nuit avec un eclairage doux et tamise.");
  return;
}

if (plain.includes('mode jour') || plain.includes('reveille')) {
window.nightPreference = 'off';
localStorage.setItem('miku_night_mode', 'off');
if (typeof applyNightState === 'function') applyNightState(false, true);
if (typeof triggerAnimation === 'function') triggerAnimation('happyJump', 2.3);
if (typeof speakFrench === 'function') speakFrench("Me revoila en mode jour !");
return;
}
if (plain === 'stop' || plain === 'arrete' || plain.includes('arrete la musique') || plain.includes('stop la musique') || plain.includes('coupe la musique') || plain.includes('coupe youtube')) {
if (typeof stopAllMedia === 'function') stopAllMedia();
if (typeof triggerAnimation === 'function') triggerAnimation('nod', 1.8);
if (typeof speakFrench === 'function') speakFrench("J'ai arrete la lecture.");
return;
}
if (plain === 'pause' || plain.includes('mets en pause') || plain.includes('met en pause')) {
if (typeof pauseAllMedia === 'function') pauseAllMedia();
if (typeof restoreMediaVolume === 'function') restoreMediaVolume();
if (statusEl) statusEl.textContent = 'Musique en pause';
return;
}
if (plain === 'reprends' || plain === 'lecture' || plain === 'play' || plain.includes('reprends la musique')) {
if (typeof resumeAllMedia === 'function') resumeAllMedia();
if (typeof restoreMediaVolume === 'function') restoreMediaVolume();
if (statusEl) statusEl.textContent = 'Reprise de la lecture';
return;
}
if (plain === 'suivant' || plain === 'morceau suivant' || plain === 'video suivante') {
if (window.activeMediaType === 'youtube' && typeof playNextYtInQueue === 'function') {
playNextYtInQueue();
}
if (typeof restoreMediaVolume === 'function') restoreMediaVolume();
return;
}
// --- AJOUT TV SAMSUNG & PS5 ---
const isTvOrPs5 = (
  plain.includes('tele') || plain.includes('television') || plain.includes('tv') ||
  plain.includes('ps5') || plain.includes('ps 5') || plain.includes('playstation') ||
  plain.includes('play station') || plain.includes('la play') || plain.includes('console')
);

if (isTvOrPs5 && typeof handleMediaDeviceCommand === 'function') {
  handleMediaDeviceCommand(q);
  return;
}
// --- FIN AJOUT TV SAMSUNG & PS5 ---

// --- AJOUT PHILIPS HUE ---
const hasHueColorWord = (
  plain.includes('couleur miku') || plain.includes('en bleu') || plain.includes('en rouge') ||
  plain.includes('en vert') || plain.includes('en jaune') || plain.includes('en orange') ||
  plain.includes('en violet') || plain.includes('en rose') || plain.includes('en cyan') ||
  plain.includes('en turquoise') || plain.includes('en blanc') || plain.includes('lumiere chaude') ||
  plain.includes('lumiere froide') || plain.includes('lumiere tamisee')
);

const isHueLight = (
  plain.includes('lumiere') || plain.includes('lampe') ||
  plain.includes('allume') || plain.includes('etein') ||
  plain.includes('eclairage') || plain.includes('luminosite') ||
  plain.includes('coupe tout') || plain.includes('coupe le salon') || plain.includes('coupe la chambre') ||
  hasHueColorWord
) && !plain.includes('musique') && !plain.includes('radio') && !plain.includes('youtube') && !plain.includes('tele') && !plain.includes('ps5') && !plain.includes('playstation') && !plain.includes('console');

if (isHueLight && typeof handleHueCommand === 'function') {
  handleHueCommand(q);
  return;
}
// --- FIN AJOUT PHILIPS HUE ---

// --- AJOUT LOGICIELS PC (LISTE BLANCHE) ---
if (typeof matchWhitelistedApp === 'function' && typeof handleAppCommand === 'function') {
  const matchedApp = matchWhitelistedApp(plain);
  if (matchedApp) {
    const isClose = plain.includes('ferme') || plain.includes('quitte') || plain.includes('coupe') || plain.includes('arrete');
    handleAppCommand(isClose ? 'close' : 'open', matchedApp.key);
    return;
  }
}
// --- FIN AJOUT LOGICIELS PC ---

if ((typeof extractYouTubeId === 'function' && extractYouTubeId(q)) || plain.startsWith('joue ') || plain.startsWith('mets ') || plain.startsWith('lance ') || plain.startsWith('ecoute ') || plain.includes('youtube') || plain.includes('chanson') || plain.includes('musique') || plain.includes('radio')) {
if (typeof handleMusicCommand === 'function') handleMusicCommand(q);
return;
}
if (low.includes('meteo') || low.includes('m\u00e9t\u00e9o') || low.includes('quel temps')) {
if (typeof handleWeather === 'function') handleWeather(q);
return;
}
if (low.includes('quelle heure') || low === 'heure') {
if (typeof triggerAnimation === 'function') triggerAnimation('nod', 1.8);
const now = new Date();
if (typeof speakFrench === 'function') speakFrench('Il est actuellement ' + now.getHours() + ' heures ' + String(now.getMinutes()).padStart(2, '0') + '.');
return;
}
if (low.includes('quel jour') || low.includes('quelle date') || low === 'date') {
if (typeof triggerAnimation === 'function') triggerAnimation('nod', 1.8);
const dateStr = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
if (typeof speakFrench === 'function') speakFrench('Nous sommes le ' + dateStr + '.');
return;
}
const calcReply = tryCalculate(low);
if (calcReply) {
if (typeof triggerAnimation === 'function') triggerAnimation('think', 2.2);
if (typeof speakFrench === 'function') speakFrench(calcReply);
return;
}
if (isWikiQuery(plain)) {
if (typeof handleWikipedia === 'function') handleWikipedia(q);
return;
}
askOllamaWithMemory(q);
}
if (typeof loadYouTubeApi === 'function') loadYouTubeApi();
const btnTestEl = document.getElementById('btnTest');
if (btnTestEl) {
btnTestEl.addEventListener('click', () => {
window.autoStandby = true;
if (btnAuto) btnAuto.classList.add('active');
if (typeof triggerAnimation === 'function') triggerAnimation('wave', 2.8);
if (typeof speakFrench === 'function') speakFrench("Bonjour ! Je suis Hatsune Miku, connectee a votre memoire locale sur PC.");
});
}
const btnSayEl = document.getElementById('btnSay');
if (btnSayEl) {
btnSayEl.addEventListener('click', () => {
if (!sayInput) return;
const txt = sayInput.value.trim();
if (!txt) return;
sayInput.value = '';
processQuestion(txt, false);
});
}
if (sayInput) {
sayInput.addEventListener('keydown', (e) => {
if (e.key === 'Enter') {
const txt = sayInput.value.trim();
if (!txt) return;
sayInput.value = '';
processQuestion(txt, false);
}
});
}
// =========================================================
// 7. ECOUTE RAPIDE DU MOT-CLE "MIKU" (3 HYPOTHESES + DIRECT)
// =========================================================
function startStandbyMic() {
if (window.isListening || window.isSpeaking || !window.autoStandby) return;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SR) {
window.autoStandby = false;
if (btnAuto) btnAuto.classList.remove('active');
if (statusEl) statusEl.textContent = 'Micro bloque (activez chrome://flags sur Android)';
return;
}
if (typeof stopSpeechRecognition === 'function') {
stopSpeechRecognition();
}
try {
const rec = new SR();
window.recognition = rec;
rec.lang = 'fr-FR';
rec.continuous = true;
rec.interimResults = true;
rec.maxAlternatives = 3;
rec.onstart = () => {
window.isListening = true;
if (statusEl) {
statusEl.textContent = Date.now() < (window.awakeUntil || 0)
? 'Miku vous ecoute (son a 10%)...'
: 'En veille (dites Miku)...';
}
};
rec.onresult = (e) => {
const last = e.results.length - 1;
const resultList = e.results.item(last);
if (!resultList || !resultList.length) return;
let bestTranscript = resultList.item(0) ? resultList.item(0).transcript : '';
for (let a = 0; a < resultList.length; a++) {
const cand = resultList.item(a).transcript || '';
const normCand = safeNormalizePlain(cand);
if (
normCand.includes('miku') || normCand.includes('mikou') ||
normCand.includes('micou') || normCand.includes('miko') ||
normCand.includes('mickey') || normCand.includes('mi cou')
) {
bestTranscript = cand;
if (typeof duckMediaVolume === 'function') duckMediaVolume(10000);
break;
}
}
if (!bestTranscript) return;
window.lastTranscriptCaptured = bestTranscript;
if (statusEl) statusEl.textContent = 'Micro : ' + bestTranscript;
if (window.interimCommitTimer) {
clearTimeout(window.interimCommitTimer);
window.interimCommitTimer = null;
}
if (resultList.isFinal) {
window.lastTranscriptCaptured = '';
processQuestion(bestTranscript, true);
} else {
window.interimCommitTimer = setTimeout(() => {
if (window.lastTranscriptCaptured && !window.isSpeaking) {
const toRun = window.lastTranscriptCaptured;
window.lastTranscriptCaptured = '';
try {
if (window.recognition && typeof window.recognition.stop === 'function') {
window.recognition.stop();
}
} catch (err) {}
processQuestion(toRun, true);
}
}, 1100);
}
};
rec.onerror = (ev) => {
window.isListening = false;
const code = ev ? ev.error : '';
if (code === 'not-allowed' || code === 'service-not-allowed') {
window.autoStandby = false;
if (btnAuto) btnAuto.classList.remove('active');
if (statusEl) statusEl.textContent = "Micro bloque : activez chrome://flags sur Android";
}
};
rec.onend = () => {
window.isListening = false;
if (window.autoStandby && !window.isSpeaking) {
window.restartTimer = setTimeout(startStandbyMic, 250);
}
};
rec.start();
} catch (e) {
window.isListening = false;
window.autoStandby = false;
if (btnAuto) btnAuto.classList.remove('active');
if (statusEl) statusEl.textContent = 'Micro indisponible en HTTP (utilisez chrome://flags)';
}
}
const btnMicEl = document.getElementById('btnMic');
if (btnMicEl) {
btnMicEl.addEventListener('click', () => {
window.awakeUntil = Date.now() + 10000;
if (typeof duckMediaVolume === 'function') duckMediaVolume(10000);
if (!window.isListening) {
window.autoStandby = true;
if (btnAuto) btnAuto.classList.add('active');
startStandbyMic();
} else {
if (statusEl) statusEl.textContent = 'Miku vous ecoute (son a 10%)...';
}
});
}
if (btnAuto) {
btnAuto.addEventListener('click', () => {
window.autoStandby = !window.autoStandby;
btnAuto.classList.toggle('active', window.autoStandby);
if (window.autoStandby) {
startStandbyMic();
} else {
if (typeof stopSpeechRecognition === 'function') stopSpeechRecognition();
if (typeof restoreMediaVolume === 'function') restoreMediaVolume();
if (statusEl) statusEl.textContent = 'Micro coupe';
}
window.addEventListener('load', () => {
  if (window.autoStandby && typeof startStandbyMic === 'function') {
    startStandbyMic();
  }
});
document.addEventListener('click', () => {
  if (window.autoStandby && !window.isListening && !window.isSpeaking && typeof startStandbyMic === 'function') {
    startStandbyMic();
  }
}, { once: true });

});
}
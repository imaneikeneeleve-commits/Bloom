// Synthèse vocale (voix anglaises de l'iPhone) et enregistrement au micro.

let voicesCache = [];
function loadVoices() {
  if (!('speechSynthesis' in window)) return [];
  voicesCache = speechSynthesis.getVoices();
  return voicesCache;
}
if ('speechSynthesis' in window) {
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;
}

export function englishVoices() {
  return (voicesCache.length ? voicesCache : loadVoices()).filter((v) => /^en[-_]/i.test(v.lang));
}

export function pickVoice(pref = {}) {
  const list = englishVoices();
  if (!list.length) return null;
  if (pref.name) { const v = list.find((x) => x.name === pref.name); if (v) return v; }
  const lang = pref.lang || 'en-GB';
  const local = list.filter((v) => v.localService !== false);
  return local.find((v) => v.lang.replace('_', '-') === lang) || list.find((v) => v.lang.replace('_', '-') === lang)
    || local[0] || list[0];
}

export const ttsAvailable = () => 'speechSynthesis' in window;

export function speak(text, { rate = 0.95, voiceName, lang } = {}) {
  return new Promise((resolve) => {
    if (!ttsAvailable()) return resolve(false);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice({ name: voiceName, lang });
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = lang || 'en-GB';
    u.rate = rate;
    u.onend = () => resolve(true);
    u.onerror = () => resolve(false);
    speechSynthesis.speak(u);
  });
}
export function stopSpeaking() { if (ttsAvailable()) speechSynthesis.cancel(); }

// ---------- Enregistrement ----------

export const recordingSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

function bestMime() {
  const types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
  for (const t of types) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
  return '';
}

// Crée un enregistreur. onLevel(0..1) reçoit le niveau sonore pour l'animation.
export async function createRecorder({ onLevel } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const mime = bestMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };

  let ctx = null; let raf = 0; let startedAt = 0;
  if (onLevel && (window.AudioContext || window.webkitAudioContext)) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      src.connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let peak = 0;
        for (const b of buf) peak = Math.max(peak, Math.abs(b - 128));
        onLevel(Math.min(1, peak / 64));
        raf = requestAnimationFrame(tick);
      };
      tick();
    } catch (_) { ctx = null; }
  }

  const cleanup = () => {
    cancelAnimationFrame(raf);
    stream.getTracks().forEach((t) => t.stop());
    if (ctx) ctx.close().catch(() => {});
  };

  return {
    start() { startedAt = performance.now(); rec.start(250); },
    stop() {
      return new Promise((resolve) => {
        rec.onstop = () => {
          cleanup();
          const type = rec.mimeType || mime || 'audio/mp4';
          resolve({ blob: new Blob(chunks, { type }), duration: (performance.now() - startedAt) / 1000 });
        };
        if (rec.state !== 'inactive') rec.stop(); else rec.onstop();
      });
    },
    cancel() { try { rec.stop(); } catch (_) { /* ignore */ } cleanup(); },
  };
}

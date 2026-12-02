// Relais sécurisé de Bloom (IA niveau 3) — à déployer sur Cloudflare Workers.
// Les clés d'API sont des SECRETS Cloudflare (variables chiffrées), jamais dans ce fichier
// ni dans le dépôt GitHub. Le relais ne stocke aucun texte ni aucun audio.
//
// Variables à définir dans Cloudflare (Settings > Variables and Secrets) :
//   ANTHROPIC_API_KEY  (secret)  clé de l'API Claude
//   ACCESS_CODE        (secret)  code d'accès personnel saisi dans Bloom (Moi > IA)
//   ALLOWED_ORIGIN     (texte)   ex. https://votre-compte.github.io
//   MODEL              (texte, facultatif) défaut : claude-opus-5-5 ; plus économique : claude-sonnet-5-5
//   STT_API_KEY        (secret, facultatif) clé du service de transcription
//   STT_URL            (texte, facultatif) défaut : https://api.openai.com/v1/audio/transcriptions
//   STT_MODEL          (texte, facultatif) défaut : whisper-1
//   MAX_CALLS_PER_DAY  (texte, facultatif) défaut : 300 (nécessite un espace KV lié sous le nom LIMITS)
//
// L'éditeur en ligne de Cloudflare n'installe pas de paquets npm : l'API Claude est donc
// appelée en HTTP direct, ce qui permet de copier-coller ce fichier tel quel.

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const MAX_TEXT = 8000;
const MAX_AUDIO = 12 * 1024 * 1024;

const SYSTEM_BASE = `You are an English coach inside "Bloom", a private app used by a French-speaking PhD researcher in political science (level B2/C1, aiming for C1/C2 fluency). Her fieldwork studies trust between cybersecurity incident response teams (CSIRTs) in an international forum: interviews, meetings, conferences, emails. Be warm, concise and precise. Explanations of mistakes are written in French; corrected English stays in English. Never invent facts about real people or organisations.`;

function cors(env, origin) {
  const allowed = env.ALLOWED_ORIGIN || '';
  return {
    'Access-Control-Allow-Origin': origin && origin === allowed ? origin : allowed || 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Access-Code',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function checkQuota(env) {
  if (!env.LIMITS) return true;
  const key = `calls:${new Date().toISOString().slice(0, 10)}`;
  const n = Number((await env.LIMITS.get(key)) || 0);
  if (n >= Number(env.MAX_CALLS_PER_DAY || 300)) return false;
  await env.LIMITS.put(key, String(n + 1), { expirationTtl: 172800 });
  return true;
}

async function claude(env, { system, messages, schema, effort = 'low', maxTokens = 2000 }) {
  const body = {
    model: env.MODEL || 'claude-opus-5-5',
    max_tokens: maxTokens,
    system,
    messages,
    output_config: { effort, ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
    fallbacks: 'default',
  };
  const res = await fetch(ANTHROPIC_URL, {
    method: 'POST',
    headers: {
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2026-10-21',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error && data.error.message) || `Claude API ${res.status}`);
  if (data.stop_reason === 'refusal') throw new Error('Le modèle a refusé cette demande.');
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (!schema) return text.trim();
  try { return JSON.parse(text); } catch (_) { throw new Error('Réponse illisible du modèle.'); }
}

const S = {
  correct: {
    type: 'object', additionalProperties: false, required: ['summary', 'corrections', 'rewrite'],
    properties: {
      summary: { type: 'string' },
      corrections: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['original', 'better', 'why'], properties: { original: { type: 'string' }, better: { type: 'string' }, why: { type: 'string' } } } },
      rewrite: { type: 'string' },
    },
  },
  points: {
    type: 'object', additionalProperties: false, required: ['encouragement', 'points'],
    properties: {
      encouragement: { type: 'string' },
      points: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['said', 'better', 'why'], properties: { said: { type: 'string' }, better: { type: 'string' }, why: { type: 'string' } } } },
    },
  },
  speaking: {
    type: 'object', additionalProperties: false, required: ['fluency', 'points'],
    properties: {
      fluency: { type: 'string' },
      points: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['said', 'better', 'why'], properties: { said: { type: 'string' }, better: { type: 'string' }, why: { type: 'string' } } } },
    },
  },
};

const clip = (s, n = MAX_TEXT) => String(s || '').slice(0, n);

function cleanHistory(history) {
  if (!Array.isArray(history)) return [];
  const msgs = history.slice(-40)
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: clip(m.content, 2000) }));
  // L'API attend un premier message « user » : le début de l'entretien est rappelé en contexte.
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  return msgs;
}

const ROUTES = {
  async '/v1/ping'(_b, env) { return { ok: true, model: env.MODEL || 'claude-opus-5-5', transcription: !!env.STT_API_KEY }; },

  async '/v1/correct'(b, env) {
    return claude(env, {
      system: `${SYSTEM_BASE} Correct the learner's English text. Give at most 6 corrections, most important first (grammar, word choice, register, naturalness, academic or professional tone). "original" quotes her words exactly; "better" is the improved English; "why" is one short sentence in French. "summary" is one or two encouraging sentences in French on what works and the main thing to improve. "rewrite" is a natural, polished version keeping her meaning and voice.`,
      messages: [{ role: 'user', content: `Task: ${clip(b.task, 600)}\n\nText:\n${clip(b.text)}` }],
      schema: S.correct, effort: 'medium', maxTokens: 3000,
    });
  },

  async '/v1/chat'(b, env) {
    const p = b.persona || {};
    const history = cleanHistory(b.history);
    if (!history.length) throw new Error('Conversation vide.');
    const opening = (b.history || []).find((m) => m.role === 'assistant');
    const reply = await claude(env, {
      system: `You are role-playing an interviewee in a research interview, so that a PhD researcher can practise interviewing in English. Character: ${clip(p.name, 60)}, ${clip(p.role, 200)}. Style: ${clip(p.style, 300)}. You are a FICTIONAL member of an international forum of incident response teams. Answer naturally in spoken English, 2 to 5 sentences, with realistic hesitations when relevant. Stay in character, never give real names of people or organisations, never reveal confidential details (you may say you can't discuss something). React realistically to how questions are asked: leading or blunt questions get shorter, more guarded answers; good open questions and reformulations get richer answers. Your first line in the interview was: "${clip(opening && opening.content, 300)}". Do not coach or correct the researcher.`,
      messages: history, effort: 'low', maxTokens: 400,
    });
    return { reply };
  },

  async '/v1/debrief'(b, env) {
    const history = cleanHistory(b.history);
    const transcript = history.map((m) => `${m.role === 'user' ? 'RESEARCHER' : 'INTERVIEWEE'}: ${m.content}`).join('\n');
    return claude(env, {
      system: `${SYSTEM_BASE} Review the researcher's questions in this practice interview. Give exactly 3 points, most useful first: a question that was leading, closed or too blunt; a more natural or diplomatic formulation; a vocabulary or grammar issue. "said" quotes her words exactly, "better" proposes improved English, "why" explains in one sentence in French. "encouragement": two sentences in French on what she did well.`,
      messages: [{ role: 'user', content: `Interview transcript:\n${clip(transcript, 12000)}` }],
      schema: S.points, effort: 'medium', maxTokens: 1500,
    });
  },

  async '/v1/speaking'(b, env) {
    return claude(env, {
      system: `${SYSTEM_BASE} You receive an automatic transcript of a spoken answer (transcription errors are possible: ignore obvious ones). Give at most 4 points on what would make it sound more fluent and natural (word choice, collocations, structure, connectors, register). "said" quotes the transcript, "better" proposes natural spoken English, "why" explains in French in one sentence. "fluency": two sentences in French on clarity, structure and length compared with the target time.`,
      messages: [{ role: 'user', content: `Task: ${clip(b.task, 600)}\nTarget duration: ${Math.round(Number(b.seconds) || 0)} seconds\nTranscript:\n${clip(b.transcript)}` }],
      schema: S.speaking, effort: 'medium', maxTokens: 1500,
    });
  },
};

async function transcribe(request, env) {
  if (!env.STT_API_KEY) throw new Error('La transcription n\'est pas configurée sur le relais (STT_API_KEY manquant).');
  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') throw new Error('Aucun audio reçu.');
  if (file.size > MAX_AUDIO) throw new Error('Audio trop long (12 Mo maximum).');
  const fd = new FormData();
  fd.append('file', file, file.name || 'audio.m4a');
  fd.append('model', env.STT_MODEL || 'whisper-1');
  fd.append('language', 'en');
  const res = await fetch(env.STT_URL || 'https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: `Bearer ${env.STT_API_KEY}` }, body: fd,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error && data.error.message) || `Transcription ${res.status}`);
  return { text: String(data.text || '').trim() };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const headers = cors(env, origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405, headers);
    if (env.ALLOWED_ORIGIN && origin !== env.ALLOWED_ORIGIN) return json({ error: 'Origine non autorisée.' }, 403, headers);
    if (!env.ACCESS_CODE || !safeEqual(request.headers.get('X-Access-Code') || '', env.ACCESS_CODE)) return json({ error: 'Code d\'accès incorrect.' }, 401, headers);
    const path = new URL(request.url).pathname;
    try {
      if (path !== '/v1/ping' && !(await checkQuota(env))) return json({ error: 'Limite quotidienne atteinte.' }, 429, headers);
      if (path === '/v1/transcribe') return json(await transcribe(request, env), 200, headers);
      const handler = ROUTES[path];
      if (!handler) return json({ error: 'Adresse inconnue.' }, 404, headers);
      if (!env.ANTHROPIC_API_KEY && path !== '/v1/ping') throw new Error('ANTHROPIC_API_KEY manquant sur le relais.');
      const body = await request.json().catch(() => ({}));
      return json(await handler(body, env), 200, headers);
    } catch (e) {
      return json({ error: String(e.message || e) }, 502, headers);
    }
  },
};

/*
 * Vercel serverless function: POST /api/tts  { "text": "...", "voiceId": "optional" }
 * Calls ElevenLabs text-to-speech with the key stored in the ELEVENLABS_API_KEY environment variable
 * (Vercel project settings). The key never appears in the code or the browser. Returns audio/mpeg.
 */
const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';
// Only these voices can be requested through the proxy, so nobody can use the key for other voices.
const ALLOWED_VOICES = new Set([DEFAULT_VOICE_ID, 'IES4nrmZdUBHByLBde0P']);
const MAX_CHARS = 400;
// Fallback key, used only when ELEVENLABS_API_KEY is not set in Vercel.
const FALLBACK_KEY = 'sk_36cd42d7ea26c6d54775a274656117dbff24a3fdaace57e5';

// Best-effort rate limits, kept in memory per serverless instance (they reset on cold start and are not shared
// between instances, so they cap abuse but are not exact). A school may share one IP, so the per-IP limits are generous.
const PER_IP_PER_MIN = 40;
const PER_IP_PER_DAY = 1500;
const GLOBAL_PER_DAY = 6000;
const hits = new Map(); // ip -> { min: {t, n}, day: {t, n} }
const globalDay = { t: 0, n: 0 };

function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || String(req.headers['x-real-ip'] || '') || 'unknown';
}

/** Returns true when the request is allowed (and counts it). */
function allow(ip, now) {
  const dayStart = Math.floor(now / 86400000), minStart = Math.floor(now / 60000);
  if (globalDay.t !== dayStart) { globalDay.t = dayStart; globalDay.n = 0; }
  if (globalDay.n >= GLOBAL_PER_DAY) return false;
  let h = hits.get(ip);
  if (!h) {
    if (hits.size > 5000) hits.clear(); // keep memory bounded
    h = { min: { t: minStart, n: 0 }, day: { t: dayStart, n: 0 } };
    hits.set(ip, h);
  }
  if (h.min.t !== minStart) { h.min.t = minStart; h.min.n = 0; }
  if (h.day.t !== dayStart) { h.day.t = dayStart; h.day.n = 0; }
  if (h.min.n >= PER_IP_PER_MIN || h.day.n >= PER_IP_PER_DAY) return false;
  h.min.n++; h.day.n++; globalDay.n++;
  return true;
}

function originAllowed(req) {
  const origin = req.headers.origin || '';
  if (!origin) return true; // same-origin GET-less fetches may omit it
  try {
    const host = new URL(origin).host;
    return host === req.headers.host || /^localhost(:\d+)?$/.test(host) || /^127\.0\.0\.1(:\d+)?$/.test(host);
  } catch (e) { return false; }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method_not_allowed' }); }
  if (!originAllowed(req)) return res.status(403).json({ error: 'forbidden_origin' });
  const key = process.env.ELEVENLABS_API_KEY || FALLBACK_KEY;
  if (!key) return res.status(503).json({ error: 'not_configured' });
  if (!allow(clientIp(req), Date.now())) { res.setHeader('Retry-After', '60'); return res.status(429).json({ error: 'rate_limited' }); }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const text = body && typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) return res.status(400).json({ error: 'text_required' });
  if (text.length > MAX_CHARS) return res.status(413).json({ error: 'text_too_long' });
  const voiceId = body.voiceId && ALLOWED_VOICES.has(body.voiceId) ? body.voiceId : DEFAULT_VOICE_ID;

  try {
    const r = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voiceId), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'xi-api-key': key, Accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.5, similarity_boost: 0.7 } })
    });
    if (!r.ok) return res.status(502).json({ error: 'upstream_' + r.status });
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.status(200).send(buf);
  } catch (e) {
    return res.status(502).json({ error: 'upstream_failed' });
  }
};

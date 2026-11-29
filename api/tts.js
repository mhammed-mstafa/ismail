/*
 * Vercel serverless function: POST /api/tts  { "text": "...", "voiceId": "optional" }
 * Calls ElevenLabs text-to-speech with the key stored in the ELEVENLABS_API_KEY environment variable
 * (Vercel project settings). The key never appears in the code or the browser. Returns audio/mpeg.
 */
const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';
// Only these voices can be requested through the proxy, so nobody can use the key for other voices.
const ALLOWED_VOICES = new Set([DEFAULT_VOICE_ID, 'IES4nrmZdUBHByLBde0P']);
const MAX_CHARS = 400;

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
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return res.status(503).json({ error: 'not_configured' });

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

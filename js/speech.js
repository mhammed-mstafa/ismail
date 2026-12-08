/*
 * Shared speech helper (window.PlatformSpeech). No API key lives in the repo.
 *
 *  - Default: the browser's speechSynthesis, Arabic (ar-SA), a male voice when the device has one.
 *  - Server voice: POST /api/tts (Vercel function holding ELEVENLABS_API_KEY as an environment variable). Works on any
 *    device with no setup. Used first when the teacher has no personal key in this browser.
 *  - Optional: ElevenLabs text-to-speech with a personal key, ONLY when the teacher has stored a key in this browser
 *    (settings.html saves it to localStorage). If the request fails (bad key, no credit, offline), it falls back to
 *    the browser voice, so speech never goes silent because of the key.
 *
 *  localStorage keys:  elevenlabs_api_key   elevenlabs_voice_id
 */
(function () {
  'use strict';
  var KEY_NAME = 'elevenlabs_api_key';
  var VOICE_NAME = 'elevenlabs_voice_id';
  var DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';
  var arVoice = null;
  var enVoice = null;
  var audioEl = null;
  var proxyDown = false; // set after a failed /api/tts so later phrases go straight to the next fallback

  function store(name, value) {
    try {
      if (value === null || value === undefined || value === '') window.localStorage.removeItem(name);
      else window.localStorage.setItem(name, value);
      return true;
    } catch (e) { return false; }
  }
  function load(name) { try { return window.localStorage.getItem(name) || ''; } catch (e) { return ''; } }

  function pickVoice() {
    try {
      var vs = window.speechSynthesis.getVoices();
      arVoice = vs.find(function (v) { return /^ar/i.test(v.lang) && /majed|hamed|zaid|faisal|naif|male|رجل/i.test(v.name); }) ||
                vs.find(function (v) { return /^ar/i.test(v.lang); }) || null;
      enVoice = vs.find(function (v) { return /^en[-_]US/i.test(v.lang) && /daniel|alex|david|guy|mark|male/i.test(v.name); }) ||
                vs.find(function (v) { return /^en[-_]US/i.test(v.lang); }) || vs.find(function (v) { return /^en/i.test(v.lang); }) || null;
    } catch (e) { /* ignore */ }
  }
  if ('speechSynthesis' in window) { pickVoice(); window.speechSynthesis.onvoiceschanged = pickVoice; }

  /** Speak with the browser voice (ar-SA). Never throws. */
  function speakBrowser(text, onend, lang) {
    try {
      if (!text || !('speechSynthesis' in window)) return;
      if (!arVoice && !enVoice) pickVoice();
      window.speechSynthesis.cancel();
      var en = lang === 'en';
      var u = new SpeechSynthesisUtterance(text);
      if (en ? enVoice : arVoice) u.voice = en ? enVoice : arVoice;
      u.lang = en ? 'en-US' : 'ar-SA'; u.rate = 0.95; u.pitch = 0.9;
      if (onend) u.onend = onend;
      window.speechSynthesis.speak(u);
    } catch (e) { /* speech is optional */ }
  }

  /** Speak with ElevenLabs using the stored key. Resolves true when audio played, false otherwise. */
  async function speakEleven(text, voiceId) {
    var key = load(KEY_NAME);
    if (!key) return false;
    try {
      var res = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voiceId || load(VOICE_NAME) || DEFAULT_VOICE_ID), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'xi-api-key': key },
        body: JSON.stringify({ text: text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.5, similarity_boost: 0.7 } })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var blob = await res.blob();
      if (!audioEl) { audioEl = document.createElement('audio'); audioEl.hidden = true; document.body.appendChild(audioEl); }
      audioEl.src = URL.createObjectURL(blob);
      await audioEl.play();
      return true;
    } catch (e) {
      console.warn('ElevenLabs speech failed, using the browser voice:', e && e.message);
      return false;
    }
  }

  /** Speak through the site's own /api/tts proxy (server holds the key). Resolves true when audio played. */
  async function speakProxy(text, voiceId) {
    if (proxyDown || !window.fetch || location.protocol === 'file:') return false;
    try {
      var res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text, voiceId: voiceId || DEFAULT_VOICE_ID })
      });
      if (!res.ok) { if (res.status === 404 || res.status === 503 || res.status === 405) proxyDown = true; throw new Error('HTTP ' + res.status); }
      var blob = await res.blob();
      if (!audioEl) { audioEl = document.createElement('audio'); audioEl.hidden = true; document.body.appendChild(audioEl); }
      audioEl.src = URL.createObjectURL(blob);
      await audioEl.play();
      return true;
    } catch (e) {
      console.warn('Server voice failed, using the browser voice:', e && e.message);
      return false;
    }
  }

  /** speak(text, voiceId?)  voiceId only matters when a key is stored. Callers check their own sound switch first. */
  var lastWasAudio = false;
  async function speak(text, voiceId, onend, lang) {
    lastWasAudio = false;
    if (!text || !String(text).trim()) return;
    if (load(KEY_NAME)) { if (await speakEleven(text, voiceId)) { lastWasAudio = true; if (onend) audioEl.onended = onend; return; } }
    else if (await speakProxy(text, voiceId)) { lastWasAudio = true; if (onend) audioEl.onended = onend; return; }
    speakBrowser(text, onend, lang);
  }

  /** speakThen(text, callback, voiceId?)  speaks, then calls callback once when done (with a time-out safety net). */
  function speakThen(text, callback, voiceId) {
    var done = false;
    function fin() { if (!done) { done = true; if (callback) callback(); } }
    setTimeout(fin, String(text || '').length * 150 + 4000);
    if (!text) return fin();
    speak(text, voiceId, fin).catch(fin);
  }

  window.PlatformSpeech = {
    speak: speak,
    speakThen: speakThen,
    speakBrowser: speakBrowser,
    supportsLang: true,
    hasKey: function () { return !!load(KEY_NAME); },
    getVoiceId: function () { return load(VOICE_NAME) || DEFAULT_VOICE_ID; },
    saveSettings: function (key, voiceId) { var ok = store(KEY_NAME, (key || '').trim()); store(VOICE_NAME, (voiceId || '').trim()); return ok; },
    clearKey: function () { return store(KEY_NAME, ''); },
    DEFAULT_VOICE_ID: DEFAULT_VOICE_ID
  };
})();

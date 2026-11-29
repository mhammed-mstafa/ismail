/*
 * Shared speech helper (window.PlatformSpeech). No API key lives in the repo.
 *
 *  - Default: the browser's speechSynthesis, Arabic (ar-SA), a male voice when the device has one.
 *  - Optional: ElevenLabs text-to-speech, ONLY when the teacher has stored a key in this browser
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
  var audioEl = null;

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
    } catch (e) { /* ignore */ }
  }
  if ('speechSynthesis' in window) { pickVoice(); window.speechSynthesis.onvoiceschanged = pickVoice; }

  /** Speak with the browser voice (ar-SA). Never throws. */
  function speakBrowser(text) {
    try {
      if (!text || !('speechSynthesis' in window)) return;
      if (!arVoice) pickVoice();
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      if (arVoice) u.voice = arVoice;
      u.lang = 'ar-SA'; u.rate = 0.95; u.pitch = 0.9;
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

  /** speak(text, voiceId?)  voiceId only matters when a key is stored. Callers check their own sound switch first. */
  async function speak(text, voiceId) {
    if (!text || !String(text).trim()) return;
    if (load(KEY_NAME)) { if (await speakEleven(text, voiceId)) return; }
    speakBrowser(text);
  }

  window.PlatformSpeech = {
    speak: speak,
    speakBrowser: speakBrowser,
    hasKey: function () { return !!load(KEY_NAME); },
    getVoiceId: function () { return load(VOICE_NAME) || DEFAULT_VOICE_ID; },
    saveSettings: function (key, voiceId) { var ok = store(KEY_NAME, (key || '').trim()); store(VOICE_NAME, (voiceId || '').trim()); return ok; },
    clearKey: function () { return store(KEY_NAME, ''); },
    DEFAULT_VOICE_ID: DEFAULT_VOICE_ID
  };
})();

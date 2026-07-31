/**
 * Native Speech Bridge for vocab-gzh
 *
 * Provides TTS (text-to-speech) and STT (speech-to-text) using
 * Capacitor native plugins when available, with automatic fallback
 * to the Web Speech API.
 *
 * This solves the Huawei/no-Google-services problem:
 * - Android's native TextToSpeech works on ALL Android 5+ devices
 * - Android's native SpeechRecognizer works with Huawei's speech engine
 *
 * Fallback chain:
 *   TTS: Native TextToSpeech → Web SpeechSynthesis → error
 *   STT: Native SpeechRecognizer → Web SpeechRecognition → manual
 *
 * Dependencies (loaded by Capacitor):
 *   @capacitor-community/text-to-speech
 *   @capgo/capacitor-speech-recognition
 */

(function(global) {
  'use strict';

  // ============================================================
  // Detection
  // ============================================================

  /**
   * Check if we're running inside Capacitor on a native platform.
   * On web/ GitHub Pages, this returns false and we use Web Speech API.
   */
  function isCapacitorNative() {
    try {
      // Capacitor injects this global in native WebView
      if (typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform()) {
        return true;
      }
      // Also check for Cordova (some Capacitor setups)
      if (typeof cordova !== 'undefined') {
        return true;
      }
    } catch(e) { /* ignore */ }
    return false;
  }

  // ============================================================
  // TTS: Text-to-Speech (pronunciation)
  // ============================================================

  /**
   * Speak text aloud.
   * Tries native Android TextToSpeech first, falls back to Web Speech API.
   *
   * @param {string} text - The text to speak
   * @param {object} opts - { lang: 'en-US', rate: 0.85, pitch: 1.0, volume: 1.0 }
   * @returns {Promise<{engine: 'native'|'web'|'none', error?: string}>}
   */
  async function speak(text, opts) {
    opts = opts || {};
    const lang = opts.lang || 'en-US';
    const rate = opts.rate || 0.85;
    const pitch = opts.pitch || 1.0;
    const volume = opts.volume || 1.0;

    // --- Try native Capacitor TTS ---
    if (isCapacitorNative()) {
      try {
        // @capacitor-community/text-to-speech
        const TTS = global.Capacitor?.Plugins?.TextToSpeech ||
                    global.TextToSpeech;
        if (TTS && typeof TTS.speak === 'function') {
          await TTS.speak({
            text: text,
            lang: lang,
            rate: rate,
            pitch: pitch,
            volume: volume
          });
          return { engine: 'native' };
        }
      } catch(e) {
        // Native TTS failed — fall through to web
        console.warn('Native TTS failed:', e.message);
      }
    }

    // --- Fallback: Web Speech API ---
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        // Cancel any ongoing speech
        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang;
        utterance.rate = rate;
        utterance.pitch = pitch;
        utterance.volume = volume;

        // Wait for speech to complete
        await new Promise((resolve, reject) => {
          utterance.onend = () => resolve();
          utterance.onerror = (e) => reject(new Error(e.error || 'speech-synthesis-error'));
          // Timeout after 10 seconds
          setTimeout(() => resolve(), 10000);
          window.speechSynthesis.speak(utterance);
        });

        return { engine: 'web' };
      } catch(e) {
        console.warn('Web Speech Synthesis failed:', e.message);
        return { engine: 'none', error: 'TTS unavailable: ' + e.message };
      }
    }

    return { engine: 'none', error: 'No TTS engine available' };
  }

  /**
   * Stop any ongoing speech.
   */
  function stopSpeak() {
    // Try native
    try {
      const TTS = global.Capacitor?.Plugins?.TextToSpeech ||
                  global.TextToSpeech;
      if (TTS && typeof TTS.stop === 'function') {
        TTS.stop();
      }
    } catch(e) { /* ignore */ }

    // Stop web speech
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  /**
   * Check if TTS is available and which engine will be used.
   * @returns {Promise<{available: boolean, engine: string, needsSetup: boolean}>}
   */
  async function checkTTS() {
    if (isCapacitorNative()) {
      try {
        const TTS = global.Capacitor?.Plugins?.TextToSpeech ||
                    global.TextToSpeech;
        if (TTS && typeof TTS.getSupportedLanguages === 'function') {
          const langs = await TTS.getSupportedLanguages();
          const hasEnglish = (langs.languages || []).some(l =>
            l.startsWith('en') || l.startsWith('EN')
          );
          return {
            available: hasEnglish,
            engine: 'native',
            needsSetup: !hasEnglish
          };
        }
      } catch(e) { /* fall through */ }
    }

    // Web Speech API check
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      const voices = window.speechSynthesis.getVoices();
      const hasEnglish = voices.some(v => v.lang.startsWith('en'));
      return {
        available: voices.length > 0,
        engine: 'web',
        needsSetup: !hasEnglish
      };
    }

    return { available: false, engine: 'none', needsSetup: true };
  }

  // ============================================================
  // STT: Speech-to-Text (voice recognition)
  // ============================================================

  /**
   * Listen for speech and return recognized text alternatives.
   * Tries native Android SpeechRecognizer first, falls back to Web Speech API.
   *
   * @param {object} opts - { language: 'en-US', maxResults: 5 }
   * @returns {Promise<{engine: 'native'|'web'|'none', matches: string[], error?: string}>}
   */
  async function listen(opts) {
    opts = opts || {};
    const language = opts.language || 'en-US';
    const maxResults = opts.maxResults || 5;

    // --- Try native Capacitor STT ---
    if (isCapacitorNative()) {
      try {
        // @capgo/capacitor-speech-recognition
        // The plugin exposes SpeechRecognition globally or via Capacitor plugins
        const SR = global.Capacitor?.Plugins?.SpeechRecognition ||
                   global.SpeechRecognition;

        if (SR && typeof SR.start === 'function') {
          // Check if speech recognition is available
          if (typeof SR.available === 'function') {
            const avail = await SR.available();
            if (!avail.available) {
              throw new Error('Speech recognition not available on this device');
            }
          }

          const result = await SR.start({
            language: language,
            maxResults: maxResults,
            partialResults: false,
            popup: false  // Don't show system dialog — we handle UI
          });

          // Extract matches from result
          const matches = [];
          if (result.matches && result.matches.length > 0) {
            for (const m of result.matches) {
              const cleaned = m.toLowerCase().trim().replace(/\s+/g, '').replace(/-/g, '');
              if (cleaned) matches.push(cleaned);
            }
          }

          return { engine: 'native', matches: matches };
        }
      } catch(e) {
        console.warn('Native STT failed:', e.message);
        var _nativeError = e.message || 'service-not-available';
        // Fall through to Web Speech API
      }
    }

    // --- Fallback: Web Speech API ---
    if (typeof window !== 'undefined') {
      const SRClass = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SRClass) {
        try {
          const recognition = new SRClass();
          recognition.lang = language;
          recognition.continuous = false;
          recognition.interimResults = false;
          recognition.maxAlternatives = maxResults;

          const result = await new Promise((resolve, reject) => {
            recognition.onresult = (event) => {
              const matches = [];
              for (let i = 0; i < event.results[0].length; i++) {
                const raw = event.results[0][i].transcript.toLowerCase();
                const cleaned = raw.replace(/\s+/g, '').replace(/-/g, '');
                if (cleaned) matches.push(cleaned);
              }
              resolve({ matches });
            };
            recognition.onerror = (event) => {
              reject(new Error(event.error || 'speech-recognition-error'));
            };
            recognition.onend = () => {
              // If onresult didn't fire (e.g., no speech detected)
              resolve({ matches: [] });
            };
            // Timeout after 15 seconds
            setTimeout(() => {
              try { recognition.stop(); } catch(e) {}
              resolve({ matches: [] });
            }, 15000);

            recognition.start();
          });

          return { engine: 'web', matches: result.matches };
        } catch(e) {
          console.warn('Web Speech Recognition failed:', e.message);
          return { engine: 'none', matches: [], error: e.message };
        }
      }
    }

    return { engine: 'none', matches: [], error: (typeof _nativeError !== 'undefined' ? _nativeError : 'No STT engine available') };
  }

  /**
   * Check if STT is available.
   * On native Android, this checks SpeechRecognizer.isRecognitionAvailable().
   */
  async function checkSTT() {
    if (isCapacitorNative()) {
      try {
        const SR = global.Capacitor?.Plugins?.SpeechRecognition ||
                   global.SpeechRecognition;
        if (SR && typeof SR.available === 'function') {
          const avail = await SR.available();
          return { available: avail.available, engine: 'native' };
        }
      } catch(e) { /* fall through */ }
    }

    // Web Speech API check
    if (typeof window !== 'undefined') {
      const hasSR = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
      return { available: hasSR, engine: 'web' };
    }

    return { available: false, engine: 'none' };
  }

  // ============================================================
  // Spelling Mode: Letter-by-letter recognition
  // ============================================================

  /**
   * Extract individual letters from a speech transcript.
   * Handles various ways people say letters:
   *   "e n g i n e" → ["e","n","g","i","n","e"]
   *   "E. N. G."   → ["e","n","g"]
   *   "A B C"      → ["a","b","c"]
   *   "abc"        → ["a","b","c"]
   *
   * @param {string} transcript - Raw speech recognition text
   * @returns {string[]} Array of single letters
   */
  function extractLetters(transcript) {
    if (!transcript) return [];
    return transcript
      .toLowerCase()
      .replace(/[^a-z]/g, '')  // keep only letters
      .split('');
  }

  /**
   * Listen for letter-by-letter spelling.
   * Uses continuous recognition mode. Each letter spoken is extracted
   * from the transcript and reported via callback.
   *
   * MUCH more reliable than whole-word recognition because:
   * - Only 26 possible outputs (A-Z) vs thousands of words
   * - Letters have distinct, unambiguous pronunciations
   *
   * @param {object} opts
   *   - language: 'en-US'
   *   - targetLength: number of letters expected (optional, for auto-stop)
   *   - onLetters: callback(letters[]) — called with all letters recognized so far
   *   - timeout: ms to wait for silence before auto-stopping (default 15000)
   * @returns {Promise<{engine, letters: string[], spelled: string}>}
   */
  async function listenForSpelling(opts) {
    opts = opts || {};
    const language = opts.language || 'en-US';
    const targetLength = opts.targetLength || 0;
    const onLetters = opts.onLetters || null;
    const timeout = opts.timeout || 15000;

    // ── Try native Capacitor STT (continuous mode) ──
    if (isCapacitorNative()) {
      try {
        const SR = global.Capacitor?.Plugins?.SpeechRecognition ||
                   global.SpeechRecognition;

        if (SR && typeof SR.start === 'function') {
          // Check availability
          if (typeof SR.available === 'function') {
            const avail = await SR.available();
            if (!avail.available) {
              throw new Error('Speech recognition not available');
            }
          }

          // Accumulate recognized letters across multiple results
          let allLetters = [];

          const result = await SR.start({
            language: language,
            maxResults: 1,
            partialResults: true,   // get interim results
            popup: false
          });

          // Process result
          if (result.matches && result.matches.length > 0) {
            const transcript = result.matches[0];
            allLetters = extractLetters(transcript);
            if (onLetters) onLetters(allLetters);
          }

          const spelled = allLetters.join('');
          return { engine: 'native', letters: allLetters, spelled: spelled };
        }
      } catch(e) {
        console.warn('Native spelling STT failed:', e.message);
        // Fall through to Web Speech API
      }
    }

    // ── Fallback: Web Speech API (continuous mode) ──
    if (typeof window !== 'undefined') {
      const SRClass = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SRClass) {
        try {
          const recognition = new SRClass();
          recognition.lang = language;
          recognition.continuous = true;      // keep listening
          recognition.interimResults = true;  // get partial results
          recognition.maxAlternatives = 1;

          let allLetters = [];
          let lastLetterCount = 0;
          let silenceTimer = null;

          const result = await new Promise((resolve) => {
            const finish = () => {
              try { recognition.stop(); } catch(e) {}
              resolve({ letters: allLetters, spelled: allLetters.join('') });
            };

            recognition.onresult = (event) => {
              // Get the latest transcript (last result, first alternative)
              const lastIdx = event.results.length - 1;
              const transcript = event.results[lastIdx][0].transcript;
              const letters = extractLetters(transcript);

              // Only update if we got new letters
              if (letters.length > lastLetterCount) {
                allLetters = letters;
                lastLetterCount = letters.length;
                if (onLetters) onLetters(allLetters);

                // Reset silence timer
                if (silenceTimer) clearTimeout(silenceTimer);
                silenceTimer = setTimeout(finish, 2000); // 2s silence = done

                // Auto-stop if target length reached
                if (targetLength > 0 && allLetters.length >= targetLength) {
                  setTimeout(finish, 500); // brief pause then stop
                }
              }
            };

            recognition.onerror = (event) => {
              console.warn('Spelling recognition error:', event.error);
              finish();
            };

            recognition.onend = () => {
              finish();
            };

            // Hard timeout
            setTimeout(finish, timeout);

            recognition.start();
          });

          return { engine: 'web', letters: result.letters, spelled: result.spelled };
        } catch(e) {
          console.warn('Web spelling STT failed:', e.message);
          return { engine: 'none', letters: [], spelled: '', error: e.message };
        }
      }
    }

    return { engine: 'none', letters: [], spelled: '', error: 'No STT engine available' };
  }

  /**
   * Stop any ongoing speech recognition.
   * Safe to call even if no recognition is running.
   */
  function stopListen() {
    try {
      const SR = global.Capacitor?.Plugins?.SpeechRecognition ||
                 global.SpeechRecognition;
      if (SR && typeof SR.stop === 'function') {
        SR.stop();
      }
    } catch(e) { /* ignore */ }

    // Also stop any web speech recognition
    if (typeof window !== 'undefined') {
      try {
        const rec = window.recognition;
        if (rec) rec.stop();
      } catch(e) { /* ignore */ }
    }
  }

  // ============================================================
  // Error Messages
  // ============================================================

  /**
   * Translate speech recognition error codes to user-friendly
   * Chinese messages. Covers both Web Speech API and native errors.
   */
  function getErrorMessage(err) {
    if (!err) return '未知错误';
    var e = err.toLowerCase ? err.toLowerCase() : String(err);
    if (e.indexOf('not-allowed') !== -1 || e.indexOf('not allowed') !== -1) {
      return '麦克风权限未授权。请在浏览器设置中允许麦克风访问（网页版需HTTPS）。如使用APK，请检查应用权限。';
    }
    if (e.indexOf('no-speech') !== -1 || e.indexOf('no speech') !== -1) {
      return '未检测到语音，请靠近麦克风并重试。';
    }
    if (e.indexOf('audio-capture') !== -1 || e.indexOf('audio capture') !== -1) {
      return '未找到麦克风设备，请检查设备连接。';
    }
    if (e.indexOf('network') !== -1) {
      return '网络错误，语音识别需要网络连接。请检查网络后重试。';
    }
    if (e.indexOf('service-not-allowed') !== -1 || e.indexOf('service not allowed') !== -1) {
      return '当前浏览器/环境不支持语音识别。请使用HTTPS网页或安装APK使用。';
    }
    if (e.indexOf('not-supported') !== -1 || e.indexOf('not supported') !== -1) {
      return '当前浏览器不支持语音识别功能。建议使用Chrome浏览器或安装APK。';
    }
    if (e.indexOf('aborted') !== -1) {
      return '语音识别已取消。';
    }
    return err;
  }

  // ============================================================
  // Exports
  // ============================================================
  const NativeSpeech = {
    // Detection
    isCapacitorNative: isCapacitorNative,
    isNativeAvailable: isCapacitorNative,  // alias for simpler API

    // TTS
    speak: speak,
    stopSpeak: stopSpeak,
    checkTTS: checkTTS,

    // STT
    listen: listen,
    stopListen: stopListen,
    listenForSpelling: listenForSpelling,
    extractLetters: extractLetters,
    checkSTT: checkSTT,

    // Error handling
    getErrorMessage: getErrorMessage
  };

  // Export as global
  global.NativeSpeech = NativeSpeech;

  // CommonJS support
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = NativeSpeech;
  }

})(typeof window !== 'undefined' ? window : this);

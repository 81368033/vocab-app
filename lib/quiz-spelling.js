/**
 * Letter keyboard for spelling quiz questions.
 * Provides tap-to-spell letter buttons as a reliable alternative
 * to speech recognition on mobile devices.
 *
 * Works on ALL devices — no permissions, no HTTPS requirement.
 */
(function(global) {
  'use strict';

  var LETTER_ROWS = [
    ['q','w','e','r','t','y','u','i','o','p'],
    ['a','s','d','f','g','h','j','k','l'],
    ['z','x','c','v','b','n','m']
  ];

  /**
   * Append a letter to the spelling input and update the answer.
   */
  function typeLetter(letter, idx) {
    var input = document.getElementById('spellInput' + idx);
    if (!input) return;
    input.value += letter;
    input.focus();
    // Trigger checkSpelling (defined in quiz page)
    if (typeof checkSpelling === 'function') checkSpelling(idx);
  }

  /**
   * Delete the last letter from the spelling input.
   */
  function deleteLetter(idx) {
    var input = document.getElementById('spellInput' + idx);
    if (!input) return;
    input.value = input.value.slice(0, -1);
    input.focus();
    if (typeof checkSpelling === 'function') checkSpelling(idx);
  }

  /**
   * Clear all letters from the spelling input.
   */
  function clearLetters(idx) {
    var input = document.getElementById('spellInput' + idx);
    if (!input) return;
    input.value = '';
    input.focus();
  }

  /**
   * Generate the HTML for a letter keyboard.
   * @param {number} idx - Question index
   * @returns {string} HTML string
   */
  function renderKeyboard(idx) {
    var html = '<div class="letter-keyboard">';
    for (var r = 0; r < LETTER_ROWS.length; r++) {
      html += '<div class="letter-row">';
      for (var c = 0; c < LETTER_ROWS[r].length; c++) {
        var ch = LETTER_ROWS[r][c];
        html += '<button class="letter-btn" onclick="QuizSpelling.typeLetter(\'' + ch + '\',' + idx + ')" type="button">' + ch.toUpperCase() + '</button>';
      }
      html += '</div>';
    }
    html += '<div class="letter-row letter-actions">';
    html += '<button class="letter-btn letter-fn" onclick="QuizSpelling.deleteLetter(' + idx + ')" type="button">⌫</button>';
    html += '<button class="letter-btn letter-confirm" onclick="QuizSpelling.confirmSpelling(' + idx + ')" type="button">✅</button>';
    html += '</div></div>';
    return html;
  }

  /**
   * Confirm spelling answer and move to next question.
   */
  function confirmSpelling(idx) {
    // Save the answer
    if (typeof checkSpelling === 'function') checkSpelling(idx);
    // Move to next question
    if (typeof nextQuestion === 'function') nextQuestion();
  }

  /**
   * Detect the current platform.
   * @returns {'ios'|'android'|'other'}
   */
  function detectPlatform() {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'other';
  }

  /**
   * Check if Web Speech API is likely to work.
   * On iOS, it never works. On Android, requires HTTPS.
   */
  function canUseWebSpeech() {
    if (detectPlatform() === 'ios') return false;
    var hasSecure = (window.location.protocol === 'https:' ||
                     window.location.hostname === 'localhost' ||
                     window.location.hostname === '127.0.0.1');
    return hasSecure;
  }

  /**
   * Focus the spelling input and highlight the keyboard hint.
   * Call this when voice recognition fails to guide the user.
   */
  function focusInputForVoice(idx) {
    var input = document.getElementById('spellInput' + idx);
    if (input) {
      input.focus();
      input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    // Highlight the kb-hint
    var hints = document.querySelectorAll('#qCard' + idx + ' .kb-hint');
    for (var i = 0; i < hints.length; i++) {
      hints[i].classList.add('highlight');
      setTimeout(function(el) { el.classList.remove('highlight'); }, 3000, hints[i]);
    }
  }

  // Export
  global.QuizSpelling = {
    typeLetter: typeLetter,
    deleteLetter: deleteLetter,
    clearLetters: clearLetters,
    renderKeyboard: renderKeyboard,
    confirmSpelling: confirmSpelling,
    detectPlatform: detectPlatform,
    canUseWebSpeech: canUseWebSpeech,
    focusInputForVoice: focusInputForVoice
  };

})(typeof window !== 'undefined' ? window : this);

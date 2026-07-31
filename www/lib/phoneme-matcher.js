/**
 * Phoneme-based matching for speech recognition results.
 * Uses ARPAbet phoneme sequences from CMUdict to compare
 * recognized text against target words with tolerance for
 * near-matches and homophones.
 *
 * Dependencies: www/lib/phoneme-dict.js (loaded separately)
 */

(function(global) {
  'use strict';

  // ============================================================
  // Levenshtein distance (edit distance) between two arrays
  // ============================================================
  function levenshteinDistance(a, b) {
    const m = a.length;
    const n = b.length;

    // Use single-row optimization for memory
    let prev = new Array(n + 1);
    let curr = new Array(n + 1);

    for (let j = 0; j <= n; j++) prev[j] = j;

    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(
          prev[j] + 1,       // deletion
          curr[j - 1] + 1,   // insertion
          prev[j - 1] + cost // substitution
        );
      }
      [prev, curr] = [curr, prev];
    }
    return prev[n];
  }

  // ============================================================
  // Normalize ARPAbet phoneme string: strip stress markers
  // for more forgiving comparison (stress is less important
  // for child learners' pronunciation)
  // ============================================================
  function stripStress(phoneme) {
    return phoneme.replace(/[0-2]/g, '');
  }

  // ============================================================
  // Tokenize phoneme string into array of phoneme tokens
  // ============================================================
  function tokenizePhonemes(phonemeStr) {
    if (!phonemeStr) return [];
    return phonemeStr.trim().split(/\s+/);
  }

  // ============================================================
  // Compute phoneme edit distance between two words.
  // Returns distance (lower = more similar).
  // If either word is not in dict, returns -1.
  // ============================================================
  function phonemeDistance(word1, word2, dict) {
    const p1 = dict[word1];
    const p2 = dict[word2];
    if (!p1 || !p2) return -1;

    // Handle multi-word phrases (phonemes joined by "|")
    const tokens1 = tokenizePhonemes(p1.replace(/\s*\|\s*/g, ' '));
    const tokens2 = tokenizePhonemes(p2.replace(/\s*\|\s*/g, ' '));

    // Try with stress first
    const distWithStress = levenshteinDistance(tokens1, tokens2);

    // Try without stress for more forgiving match
    const tokens1NoStress = tokens1.map(stripStress);
    const tokens2NoStress = tokens2.map(stripStress);
    const distNoStress = levenshteinDistance(tokens1NoStress, tokens2NoStress);

    // Return the lower of the two distances
    return Math.min(distWithStress, distNoStress);
  }

  // ============================================================
  // Look up phonemes for a word.
  // Returns array of phoneme tokens, or null if not found.
  // ============================================================
  function wordToPhonemes(word, dict) {
    if (!dict || !word) return null;
    const entry = dict[word];
    if (!entry) return null;
    return tokenizePhonemes(entry.replace(/\s*\|\s*/g, ' '));
  }

  // ============================================================
  // Compute phoneme distance between a recognized word (which
  // may not be in the dictionary) and a target word.
  //
  // For recognized words not in the dictionary, we use a
  // grapheme approximation: compare letter-by-letter as
  // a fallback Levenshtein distance.
  // ============================================================
  function phonemeDistanceFallback(recognized, targetWord, dict) {
    const targetPhonemes = wordToPhonemes(targetWord, dict);
    if (!targetPhonemes) return -1;

    const recognizedPhonemes = wordToPhonemes(recognized, dict);
    if (recognizedPhonemes) {
      // Both in dictionary — use phoneme distance
      return phonemeDistance(recognized, targetWord, dict);
    }

    // Recognized word not in dictionary — use character-level
    // Levenshtein as a rough proxy. This handles cases where
    // the speech engine returns "discription" instead of "description".
    const recChars = recognized.split('');
    const tgtChars = targetWord.split('');
    return levenshteinDistance(recChars, tgtChars);
  }

  // ============================================================
  // Determine the acceptable phoneme distance threshold based
  // on the length of the target word's phoneme sequence.
  // Longer words get more tolerance.
  // ============================================================
  function getThreshold(targetWord, dict) {
    const phonemes = wordToPhonemes(targetWord, dict);
    if (!phonemes) return 1; // conservative fallback
    const len = phonemes.length;
    if (len <= 3) return 1;   // short words: 1 phoneme off
    if (len <= 6) return 2;   // medium words: 2 phonemes off
    return 3;                   // long words: 3 phonemes off
  }

  // ============================================================
  // Find the best phoneme match from a list of speech
  // recognition alternatives against a target word.
  //
  // Returns:
  //   { recognized, target, distance, threshold, match: true }  — if matched
  //   { matched: false }                                        — if no match
  //   null                                                       — if dict unavailable
  // ============================================================
  function findBestPhonemeMatch(alternatives, targetWord, dict) {
    if (!dict || !alternatives || !alternatives.length || !targetWord) {
      return null;
    }

    const targetLower = targetWord.toLowerCase().trim();
    const threshold = getThreshold(targetLower, dict);

    // First: check for exact string match (fast path)
    for (const alt of alternatives) {
      const cleaned = alt.toLowerCase().trim().replace(/\s+/g, '').replace(/-/g, '');
      if (cleaned === targetLower) {
        return {
          recognized: alt,
          target: targetLower,
          distance: 0,
          threshold: threshold,
          matched: true
        };
      }
    }

    // Second: phoneme distance matching
    let best = null;
    for (const alt of alternatives) {
      const cleaned = alt.toLowerCase().trim().replace(/\s+/g, '').replace(/-/g, '');
      if (!cleaned) continue;

      const dist = phonemeDistanceFallback(cleaned, targetLower, dict);
      if (dist < 0) continue;

      if (best === null || dist < best.distance) {
        best = { recognized: alt, target: targetLower, distance: dist, threshold: threshold };
      }
    }

    if (best && best.distance <= best.threshold) {
      best.matched = true;
      return best;
    }

    // No match found — return best attempt with matched=false
    if (best) {
      best.matched = false;
      return best;
    }

    return { matched: false };
  }

  // ============================================================
  // Simple check: is recognized word a phoneme match for target?
  // Convenience wrapper around findBestPhonemeMatch.
  // ============================================================
  function isPhonemeMatch(recognized, targetWord, dict, thresholdOverride) {
    const result = findBestPhonemeMatch([recognized], targetWord, dict);
    if (!result || !result.matched) return false;
    if (thresholdOverride !== undefined) {
      return result.distance <= thresholdOverride;
    }
    return true;
  }

  // ============================================================
  // Exports
  // ============================================================
  const PhonemeMatcher = {
    levenshteinDistance: levenshteinDistance,
    tokenizePhonemes: tokenizePhonemes,
    stripStress: stripStress,
    wordToPhonemes: wordToPhonemes,
    phonemeDistance: phonemeDistance,
    phonemeDistanceFallback: phonemeDistanceFallback,
    getThreshold: getThreshold,
    findBestPhonemeMatch: findBestPhonemeMatch,
    isPhonemeMatch: isPhonemeMatch
  };

  // Export as global
  global.PhonemeMatcher = PhonemeMatcher;

  // Also support CommonJS / module
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PhonemeMatcher;
  }

})(typeof window !== 'undefined' ? window : this);

// Levenshtein (edit) distance: minimum number of single-character
// insertions, deletions, or substitutions to turn `a` into `b`.
//
// Classic bottom-up dynamic programming, O(n*m) time and space where
// n = a.length, m = b.length. dp[i][j] = edit distance between the
// first i characters of `a` and the first j characters of `b`.
function levenshteinDistance(a, b) {
  const n = a.length;
  const m = b.length;

  if (n === 0) return m;
  if (m === 0) return n;

  // dp[i][j] holds edit distance between a[0..i) and b[0..j)
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));

  for (let i = 0; i <= n; i++) dp[i][0] = i; // deleting all of a[0..i)
  for (let j = 0; j <= m; j++) dp[0][j] = j; // inserting all of b[0..j)

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1]; // characters match, no edit needed
      } else {
        dp[i][j] = 1 + Math.min(
          dp[i - 1][j],     // delete from a
          dp[i][j - 1],     // insert into a
          dp[i - 1][j - 1], // substitute
        );
      }
    }
  }

  return dp[n][m];
}

// Decide if a guess counts as "close enough" to the target word.
// Threshold scales gently with word length so short words still need to
// be near-exact, while longer words tolerate a couple of typos.
//   length <= 4  -> must be exact (distance 0)
//   length 5-7   -> allow distance 1
//   length 8+    -> allow distance 2
function isCloseGuess(guess, target) {
  const g = guess.trim().toLowerCase();
  const t = target.trim().toLowerCase();

  if (g === t) return { correct: true, distance: 0 };

  const distance = levenshteinDistance(g, t);
  let threshold = 0;
  if (t.length >= 8) threshold = 2;
  else if (t.length >= 5) threshold = 1;

  return { correct: distance <= threshold && distance > 0, distance };
}

module.exports = { levenshteinDistance, isCloseGuess };

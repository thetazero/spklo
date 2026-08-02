/**
 * Tridiagonal linear algebra for WHR.
 *
 * A player's log-posterior couples each of their rating points only to the
 * previous and next one (the Brownian-motion prior), so the Hessian of a single
 * player's rating vector is tridiagonal and symmetric. Both routines below are
 * O(n) and assume the matrix is symmetric positive definite, which the negated
 * WHR Hessian always is: every row is diagonally dominant, strictly so on the
 * rows carrying the debut prior or a game term.
 *
 * The matrix is passed as its diagonal `a` (length n) and its off-diagonal `b`
 * (length n-1, where b[i] = M[i][i+1] = M[i+1][i]).
 */

/** Thomas algorithm: solve M y = g for y. */
export function solveSymmetricTridiagonal(
  a: Float64Array,
  b: Float64Array,
  g: Float64Array,
): Float64Array {
  const n = a.length
  const y = new Float64Array(n)
  if (n === 0) return y

  // Forward sweep: c holds the modified super-diagonal, d the modified rhs.
  const c = new Float64Array(n)
  const d = new Float64Array(n)
  let pivot = a[0]
  c[0] = n > 1 ? b[0] / pivot : 0
  d[0] = g[0] / pivot
  for (let i = 1; i < n; i++) {
    pivot = a[i] - b[i - 1] * c[i - 1]
    c[i] = i < n - 1 ? b[i] / pivot : 0
    d[i] = (g[i] - b[i - 1] * d[i - 1]) / pivot
  }

  // Back substitution.
  y[n - 1] = d[n - 1]
  for (let i = n - 2; i >= 0; i--) y[i] = d[i] - c[i] * y[i + 1]
  return y
}

/**
 * Diagonal of M^-1 — the marginal variances of each rating point.
 *
 * Uses the forward/backward pivot identity  (M^-1)_ii = 1 / (f_i + g_i - a_i),
 * where f and g are the pivots of the LU sweeps run from each end. The textbook
 * determinant-ratio formula is equivalent but overflows for long histories
 * (the determinants grow geometrically); this form stays in O(1) magnitude.
 */
export function tridiagonalInverseDiagonal(a: Float64Array, b: Float64Array): Float64Array {
  const n = a.length
  const out = new Float64Array(n)
  if (n === 0) return out

  const forward = new Float64Array(n)
  const backward = new Float64Array(n)
  forward[0] = a[0]
  for (let i = 1; i < n; i++) forward[i] = a[i] - (b[i - 1] * b[i - 1]) / forward[i - 1]
  backward[n - 1] = a[n - 1]
  for (let i = n - 2; i >= 0; i--) backward[i] = a[i] - (b[i] * b[i]) / backward[i + 1]

  for (let i = 0; i < n; i++) out[i] = 1 / (forward[i] + backward[i] - a[i])
  return out
}

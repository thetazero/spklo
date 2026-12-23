import { describe, it, expect } from 'vitest'
import type { Match, PlayerName } from './types'
import { WhrEngine, type WhrConfig, ELO_ORIGIN, ELO_PER_NAT } from './whr'
import { solveSymmetricTridiagonal, tridiagonalInverseDiagonal } from './tridiagonal'
import { DEFAULT_ELO_CONFIG, DEFAULT_WHR_CONFIG, EloEngine } from './main'

const config = (overrides: Partial<WhrConfig> = {}): WhrConfig => ({
  ...DEFAULT_WHR_CONFIG,
  ...overrides,
})

const match = (win: [string, string], lose: [string, string]): Match => ({
  winner: new Set(win),
  loser: new Set(lose),
})

const run = (matches: Match[], cfg = config()) => {
  const engine = new WhrEngine(cfg)
  const analyses = matches.map(m => engine.analyzeMatch(m))
  engine.finalize()
  return { engine, analyses }
}

const eloToNat = (elo: number) => (elo - ELO_ORIGIN) / ELO_PER_NAT

describe('tridiagonal solvers', () => {
  // M = [[4,1,0],[1,3,1],[0,1,2]] — symmetric positive definite.
  const a = new Float64Array([4, 3, 2])
  const b = new Float64Array([1, 1])
  const dense = [
    [4, 1, 0],
    [1, 3, 1],
    [0, 1, 2],
  ]

  it('solves M y = g', () => {
    const g = new Float64Array([1, 2, 3])
    const y = solveSymmetricTridiagonal(a, b, g)
    // Verify by multiplying back out rather than hard-coding the answer.
    for (let i = 0; i < 3; i++) {
      const row = dense[i].reduce((sum, m, j) => sum + m * y[j], 0)
      expect(row).toBeCloseTo(g[i], 10)
    }
  })

  it('reads the inverse diagonal off the pivots', () => {
    const diag = tridiagonalInverseDiagonal(a, b)
    // Column i of M^-1 solves M y = e_i, so y[i] is the inverse's i-th diagonal.
    for (let i = 0; i < 3; i++) {
      const e = new Float64Array(3)
      e[i] = 1
      expect(diag[i]).toBeCloseTo(solveSymmetricTridiagonal(a, b, e)[i], 10)
    }
  })

  it('stays finite on long chains, where determinant ratios would overflow', () => {
    const n = 400
    const longA = new Float64Array(n).fill(200)
    const longB = new Float64Array(n - 1).fill(-99)
    const diag = tridiagonalInverseDiagonal(longA, longB)
    expect(diag.every(v => Number.isFinite(v) && v > 0)).toBe(true)
  })
})

describe('WHR ratings', () => {
  it('has no opinion before it has seen anything', () => {
    const { analyses } = run([match(['A', 'B'], ['C', 'D'])])
    expect(analyses[0].expectedWinProbability).toBeCloseTo(0.5, 12)
  })

  it('ranks a consistently winning pair above the pair it beats', () => {
    const matches = Array.from({ length: 20 }, () => match(['A', 'B'], ['C', 'D']))
    const { engine } = run(matches)
    expect(engine.getElo('A')).toBeGreaterThan(engine.getElo('C') + 50)
    // A and B are interchangeable here, so they land together up to the
    // convergence tolerance of the sweeps.
    expect(engine.getElo('A')).toBeCloseTo(engine.getElo('B'), 3)
    expect(engine.getElo('C')).toBeCloseTo(engine.getElo('D'), 3)
  })

  it('separates a carry from their partner when the partner also loses without them', () => {
    // A wins with everyone; B only wins alongside A.
    const matches = [
      ...Array.from({ length: 10 }, () => match(['A', 'B'], ['C', 'D'])),
      ...Array.from({ length: 10 }, () => match(['A', 'C'], ['B', 'D'])),
    ]
    const { engine } = run(matches)
    expect(engine.getElo('A')).toBeGreaterThan(engine.getElo('B'))
    expect(engine.getElo('A')).toBeGreaterThan(engine.getElo('C'))
  })

  it('revises the past: an early result is re-scored once later games explain it', () => {
    // C beats A once, then loses 15 straight. WHR should conclude C was weak all
    // along and mark that early rating down, even though at the time it went up.
    const matches = [
      match(['C', 'D'], ['A', 'B']),
      ...Array.from({ length: 15 }, () => match(['A', 'B'], ['C', 'D'])),
    ]
    const { analyses } = run(matches)
    const first = analyses[0]
    expect(first.smoothedElos).toBeDefined()
    // At the time, beating A/B pushed C up from the prior mean...
    expect(first.eloChanges.get('C')!).toBeGreaterThan(0)
    // ...but in hindsight C was already below it when that game was played.
    expect(first.smoothedElos!['C']).toBeLessThan(ELO_ORIGIN)
    expect(first.smoothedElos!['A']).toBeGreaterThan(first.beforeElos['A'])
  })

  it('only fills in smoothed ratings once finalize() has run', () => {
    const engine = new WhrEngine(config())
    const analysis = engine.analyzeMatch(match(['A', 'B'], ['C', 'D']))
    expect(analysis.smoothedElos).toBeUndefined()
    engine.finalize()
    expect(analysis.smoothedElos).toBeDefined()
  })

  it('shrinks predictions toward 50% while ratings are still uncertain', () => {
    const matches = Array.from({ length: 6 }, () => match(['A', 'B'], ['C', 'D']))
    const next = match(['A', 'B'], ['C', 'D'])
    const shrunk = new WhrEngine(config({ varianceShrink: true }))
    const raw = new WhrEngine(config({ varianceShrink: false }))
    for (const m of matches) {
      shrunk.analyzeMatch(m)
      raw.analyzeMatch(m)
    }
    const withShrink = shrunk.analyzeMatch(next).expectedWinProbability
    const withoutShrink = raw.analyzeMatch(next).expectedWinProbability
    expect(withShrink).toBeGreaterThan(0.5)
    expect(withShrink).toBeLessThan(withoutShrink)
  })

  it('gives the same chance for a match that might be played as for the match itself', () => {
    const next = match(['A', 'E'], ['C', 'D'])
    for (const engine of [new WhrEngine(config()), new EloEngine(DEFAULT_ELO_CONFIG)]) {
      for (let i = 0; i < 6; i++) engine.analyzeMatch(match(['A', 'B'], ['C', 'D']))
      const chance = engine.getWinProbability(next.winner, next.loser)
      expect(chance).toBeGreaterThan(0.5)
      expect(engine.getWinProbability(next.loser, next.winner)).toBeCloseTo(1 - chance, 12)
      expect(engine.analyzeMatch(next).expectedWinProbability).toBe(chance)
    }
  })

  it('always widens the winning team\'s margin, even when a winner\'s own rating falls', () => {
    // An individual winner CAN lose rating: the fit re-attributes credit inside
    // a team, and may decide the partner carried it. What must never happen is
    // the winning team's combined rating failing to gain on the losing team's.
    const roster = ['A', 'B', 'C', 'D', 'E', 'F']
    const engine = new WhrEngine(config())
    for (let i = 0; i < 60; i++) {
      // Rotate which four play and how they pair up, so the invariant is tested
      // across mismatched teams and not just one repeated fixture.
      const [p0, p1, p2, p3] = [0, 1, 2, 3].map(k => roster[(i + k) % roster.length])
      const teams = i % 2 === 0 ? match([p0, p1], [p2, p3]) : match([p0, p2], [p1, p3])
      const strength = (team: Set<PlayerName>) =>
        Array.from(team).reduce((sum, p) => sum + engine.getElo(p), 0)
      const before = strength(teams.winner) - strength(teams.loser)
      engine.analyzeMatch(teams)
      expect(strength(teams.winner) - strength(teams.loser)).toBeGreaterThan(before - 1e-6)
    }
  })

  it('gets less unsure about a player the more they play', () => {
    const matches = [
      ...Array.from({ length: 20 }, () => match(['A', 'B'], ['C', 'D'])),
      match(['A', 'B'], ['C', 'E']),
    ]
    const { engine } = run(matches)
    expect(engine.getEloStdev('E')).toBeGreaterThan(engine.getEloStdev('A'))
    expect(engine.getEloStdev('A')).toBeGreaterThan(0)
  })

  it('groups matches into steps, giving one rating point per step', () => {
    const matches = Array.from({ length: 12 }, () => match(['A', 'B'], ['C', 'D']))
    const { engine } = run(matches, config({ matchesPerStep: 4 }))
    expect(engine.getRatingHistory('A')).toHaveLength(3)
    expect(run(matches).engine.getRatingHistory('A')).toHaveLength(12)
  })
})

/**
 * The real correctness check: after fitting, the rating curve should sit at a
 * maximum of the log-posterior. This recomputes that objective from scratch —
 * independently of the engine's own gradient code — and confirms no nudge to any
 * single rating point improves it.
 */
describe('WHR fit is a stationary point of the log-posterior', () => {
  const matches: Match[] = [
    match(['A', 'B'], ['C', 'D']),
    match(['A', 'C'], ['B', 'D']),
    match(['B', 'D'], ['A', 'C']),
    match(['A', 'D'], ['B', 'C']),
    match(['C', 'D'], ['A', 'B']),
    match(['A', 'B'], ['C', 'D']),
    match(['B', 'C'], ['A', 'D']),
    match(['A', 'C'], ['B', 'D']),
  ]
  const cfg = config({ matchesPerStep: 1, finalSweeps: 400 })

  /** Natural-scale rating of every player at every step they played. */
  function ratingTable(engine: WhrEngine): Map<PlayerName, Map<number, number>> {
    const table = new Map<PlayerName, Map<number, number>>()
    for (const player of engine.getPlayers()) {
      const points = new Map<number, number>()
      for (const point of engine.getRatingHistory(player)) points.set(point.step, eloToNat(point.elo))
      table.set(player, points)
    }
    return table
  }

  function logPosterior(table: Map<PlayerName, Map<number, number>>): number {
    let total = 0
    matches.forEach((m, step) => {
      const strength = (team: Set<PlayerName>) =>
        Array.from(team).reduce((sum, p) => sum + table.get(p)!.get(step)!, 0)
      const diff = strength(m.winner) - strength(m.loser)
      total += Math.log(1 / (1 + Math.exp(-diff)))
    })

    const driftVariance = (cfg.driftEloPerStep / ELO_PER_NAT) ** 2
    const priorVariance = (cfg.priorEloStdev / ELO_PER_NAT) ** 2
    for (const points of table.values()) {
      const steps = Array.from(points.keys()).sort((a, b) => a - b)
      total -= points.get(steps[0])! ** 2 / (2 * priorVariance)
      for (let i = 1; i < steps.length; i++) {
        const gap = steps[i] - steps[i - 1]
        const delta = points.get(steps[i])! - points.get(steps[i - 1])!
        total -= delta ** 2 / (2 * driftVariance * gap)
      }
    }
    return total
  }

  it('cannot be improved by nudging any single rating point', () => {
    const { engine } = run(matches, cfg)
    const fitted = ratingTable(engine)
    const best = logPosterior(fitted)
    const epsilon = 1e-3

    for (const [player, points] of fitted) {
      for (const step of points.keys()) {
        for (const nudge of [epsilon, -epsilon]) {
          const perturbed = new Map(
            Array.from(fitted, ([p, pts]) => [p, new Map(pts)] as const),
          )
          const target = perturbed.get(player)!
          target.set(step, target.get(step)! + nudge)
          // Second-order slack: a true maximum can only lose ground, but allow
          // for the curvature term at this step size.
          expect(logPosterior(perturbed)).toBeLessThan(best + 1e-8)
        }
      }
    }
  })
})

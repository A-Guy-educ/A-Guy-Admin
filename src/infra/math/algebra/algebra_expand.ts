/**
 * Opening brackets: multiply out one bracketed term at a time (or use a short
 * multiplication formula), then combine like terms. Finished when no bracket
 * is left and no two terms are alike.
 */
import { abs, add, frac, fractionsEqual, isOne } from '@/infra/math/equation/equation_fraction'
import {
  fromMonomial,
  polynomial,
  sideFrom,
  termsOf,
  type Monomial,
} from '@/infra/math/equation/equation_terms'
import { exprLatex } from '@/infra/math/equation/equation_latex'
import type { Expr } from '@/infra/math/equation/equation_types'
import { HOLE, hole, wholeLine } from './algebra_hole'
import {
  collectMonomials,
  hasLikeTerms,
  monomialOf,
  mulMono,
  negMono,
  scaled,
  splitTerm,
  type SplitTerm,
} from './algebra_terms'
import type { AlgebraMistake, AlgebraMove, AlgebraRule, MistakeReason } from './algebra_types'

const allPresent = (terms: Array<Expr | null>): Expr[] | null =>
  terms.every((t) => t !== null) ? (terms as Expr[]) : null

/** outer times some bracket terms as one term; inner brackets stay: 2 · 3(x + 1) → 6(x + 1). */
function termTimes(outer: Monomial, parts: Expr[]): Expr | null {
  const split = splitTerm({ type: 'product', factors: parts })
  return (
    split &&
    scaled(
      mulMono(outer, split.outer),
      split.brackets.map((terms): Expr => ({ type: 'sum', terms })),
    )
  )
}

/** Every term of every bracket multiplied out: (x + 1)(x + 2) → x² + 2x + x + 2. */
function multiplyOut({ outer, brackets }: SplitTerm): Expr[] | null {
  const combos = brackets.reduce<Expr[][]>(
    (acc, terms) => acc.flatMap((combo) => terms.map((t) => [...combo, t])),
    [[]],
  )
  return allPresent(combos.map((parts) => termTimes(outer, parts)))
}

const replaceTerm = (terms: Expr[], index: number, replacement: Expr[]) =>
  sideFrom([...terms.slice(0, index), ...replacement, ...terms.slice(index + 1)])

interface Bracketed {
  index: number
  split: SplitTerm
}

function bracketedTerms(terms: Expr[]): Bracketed[] {
  return terms.flatMap((term, index) => {
    const split = splitTerm(term)
    return split?.brackets.length ? [{ index, split }] : []
  })
}

export const hasBrackets = (e: Expr) => bracketedTerms(termsOf(e)).length > 0

/**
 * Every bracket multiplied out, nested ones too: 2(x + 1) − (x − 3) → 2x + 2 − x + 3,
 * with the short formulas where they fit: (x + 3)² → x² + 6x + 9. Other like
 * terms are left for a separate step.
 */
export function openAllBrackets(e: Expr): Expr {
  let current = e
  for (let round = 0; round < 10; round++) {
    const terms = termsOf(current)
    const [first] = bracketedTerms(terms)
    const formula = first && formulaOf(first.split)
    const out = formula
      ? withOuter(first.split.outer, formulaTerms(formula))
      : first && multiplyOut(first.split)
    if (!first || !out) return current
    current = replaceTerm(terms, first.index, out)
  }
  return current
}

/**
 * Like terms combined. With no brackets left the result reads from the highest
 * power down (−6 + 2x + 5 → 2x − 1); otherwise each total stands where its
 * first like term stood, next to the brackets still to open.
 */
function collect(terms: Expr[]): Expr | null {
  const monos = terms.map(monomialOf)
  const plain = monos.filter((m): m is Monomial => m !== null)
  if (!hasLikeTerms(plain)) return null
  const merged = collectMonomials(plain)
  if (plain.length === terms.length) {
    return sideFrom([...merged].sort((a, b) => b.power - a.power).map(fromMonomial))
  }
  const out = terms.flatMap((term, index) => {
    const m = monos[index]
    if (!m) return [term]
    if (monos.findIndex((other) => other?.power === m.power) !== index) return []
    const total = merged.find((t) => t.power === m.power)
    return total ? [fromMonomial(total)] : []
  })
  return sideFrom(out)
}

function negateTerm(term: Expr): Expr {
  const m = monomialOf(term)
  if (m) return fromMonomial(negMono(m))
  return term.type === 'neg' ? term.arg : { type: 'neg', arg: term }
}

function distributionMistakes(terms: Expr[], { index, split }: Bracketed): AlgebraMistake[] {
  const correct = multiplyOut(split)
  if (!correct) return []
  const { outer, brackets } = split
  const [first] = brackets
  const unitOuter = isOne(abs(outer.coef)) && outer.power === 0
  const candidates: Array<{ terms: Array<Expr | null>; reason: MistakeReason }> = [
    // Last product's sign flipped: 3(x − 2) → 3x + 6, −(x − 3) → −x − 3.
    { terms: [...correct.slice(0, -1), negateTerm(correct[correct.length - 1])], reason: 'sign' },
  ]
  if (brackets.length === 1) {
    // Only the first term multiplied: 3(x − 2) → 3x − 2.
    candidates.push({
      terms: [termTimes(outer, [first[0]]), ...first.slice(1)],
      reason: unitOuter ? 'sign' : 'multiplyEveryTerm',
    })
    // The outer x skipped on numbers: 2x(x + 4) → 2x² + 8.
    if (outer.power > 0) {
      const numberOnly = { coef: outer.coef, power: 0 }
      candidates.push({
        terms: first.map((t) =>
          monomialOf(t)?.power === 0 ? termTimes(numberOnly, [t]) : termTimes(outer, [t]),
        ),
        reason: 'wholeFactor',
      })
    }
  } else if (!formulaOf(split)) {
    // Only firsts and lasts: (x + 1)(x + 2) → x² + 2. For (x + 3)² the formula
    // slips explain the same line better.
    candidates.push({
      terms: [
        termTimes(
          outer,
          brackets.map((b) => b[0]),
        ),
        termTimes(
          outer,
          brackets.map((b) => b[b.length - 1]),
        ),
      ],
      reason: 'multiplyEveryTerm',
    })
  }
  return candidates.flatMap(({ terms: replacement, reason }) => {
    const present = allPresent(replacement)
    return present ? [{ result: replaceTerm(terms, index, present), reason }] : []
  })
}

function collectMistakes(terms: Expr[]): AlgebraMistake[] {
  if (!collect(terms)) return []
  const monos = terms.map(monomialOf)
  const out: AlgebraMistake[] = []
  // Unlike terms merged: x² + 2x + x + 2 → 3x² + x + 2.
  const i = monos.findIndex((m) => m !== null)
  const j = monos.findIndex((m) => m !== null && m.power !== monos[i]?.power)
  const [mi, mj] = [monos[i], monos[j]]
  if (mi && mj) {
    const merged = { coef: add(mi.coef, mj.coef), power: Math.max(mi.power, mj.power) }
    const mixed = terms
      .map((t, k) => (k === i ? fromMonomial(merged) : t))
      .filter((_, k) => k !== j)
    out.push({ result: collect(mixed) ?? sideFrom(mixed), reason: 'likeTerms' })
  }
  // A minus read as a plus: 3x − 6 + 2x + 2 → 5x + 8.
  const k = monos.findIndex(
    (m, index) =>
      m !== null &&
      m.coef.n < 0 &&
      monos.some((other, o) => o !== index && other?.power === m.power),
  )
  if (k >= 0) {
    const flipped = terms.map((t, index) => (index === k ? negateTerm(t) : t))
    out.push({ result: collect(flipped) ?? sideFrom(flipped), reason: 'sign' })
  }
  return out
}

type FormulaKind = 'squareFormula' | 'conjugateFormula'

interface Formula {
  kind: FormulaKind
  a: Monomial
  b: Monomial
}

const sameMono = (x: Monomial, y: Monomial) => x.power === y.power && fractionsEqual(x.coef, y.coef)

/** (a ± b)² or (a + b)(a − b): two two-term brackets with the same first term. */
function formulaOf({ brackets }: SplitTerm): Formula | null {
  if (brackets.length !== 2 || brackets.some((terms) => terms.length !== 2)) return null
  const monos = brackets.flat().map(monomialOf)
  if (monos.some((m) => m === null)) return null
  const [a, b, c, d] = monos as Monomial[]
  if (!sameMono(a, c)) return null
  if (sameMono(b, d)) return { kind: 'squareFormula', a, b }
  return sameMono(b, negMono(d)) ? { kind: 'conjugateFormula', a, b } : null
}

const twice = (m: Monomial): Monomial => mulMono(m, { coef: frac(2), power: 0 })

/** The formula's result: a² ± 2ab + b², or a² − b². */
function formulaTerms({ kind, a, b }: Formula): Monomial[] {
  const [a2, ab, b2] = [mulMono(a, a), mulMono(a, b), mulMono(b, b)]
  return kind === 'squareFormula' ? [a2, twice(ab), b2] : [a2, negMono(b2)]
}

/** Typical formula slips: (x + 3)² → x² + 9 or x² + 3x + 9; (x + 2)(x − 2) → x² + 4. */
function formulaSlips({
  kind,
  a,
  b,
}: Formula): Array<{ terms: Monomial[]; reason: MistakeReason }> {
  const [a2, ab, b2] = [mulMono(a, a), mulMono(a, b), mulMono(b, b)]
  if (kind === 'conjugateFormula') return [{ terms: [a2, b2], reason: 'sign' }]
  return [
    { terms: [a2, b2], reason: 'middleTerm' },
    { terms: [a2, ab, b2], reason: 'middleTerm' },
    { terms: [a2, negMono(twice(ab)), b2], reason: 'sign' },
    { terms: [a2, twice(ab), negMono(b2)], reason: 'sign' },
  ]
}

const withOuter = (outer: Monomial, terms: Monomial[]) =>
  terms.map((t) => fromMonomial(mulMono(outer, t)))

function formulaMoves(terms: Expr[], { index, split }: Bracketed): AlgebraMove[] {
  const formula = formulaOf(split)
  if (!formula) return []
  const opened = withOuter(split.outer, formulaTerms(formula))
  const result = replaceTerm(terms, index, opened)
  return [{ result, label: { kind: formula.kind }, hole: termHole(terms, index, opened) }]
}

/** The opened bracket is the blank: 3(x − 2) + 2(x + 1) → □ + 2(x + 1). */
const termHole = (terms: Expr[], index: number, opened: Expr[]) =>
  hole(exprLatex(replaceTerm(terms, index, [HOLE])), sideFrom(opened))

function formulaMistakes(terms: Expr[], { index, split }: Bracketed): AlgebraMistake[] {
  const formula = formulaOf(split)
  if (!formula) return []
  return formulaSlips(formula).map(({ terms: slip, reason }) => ({
    result: replaceTerm(terms, index, withOuter(split.outer, slip)),
    reason,
  }))
}

const isFinished = (terms: Expr[]) => {
  const monos = terms.map(monomialOf)
  return monos.every((m) => m !== null) && !hasLikeTerms(monos as Monomial[])
}

export const expandRule: AlgebraRule = {
  moves(e) {
    const terms = termsOf(e)
    // A formula, when the brackets fit one, comes before multiplying out term by term.
    const opened = bracketedTerms(terms).flatMap((bracketed): AlgebraMove[] => {
      const out = multiplyOut(bracketed.split)
      const byTerms: AlgebraMove[] = out
        ? [
            {
              result: replaceTerm(terms, bracketed.index, out),
              label: { kind: 'expand' },
              hole: termHole(terms, bracketed.index, out),
            },
          ]
        : []
      return [...formulaMoves(terms, bracketed), ...byTerms]
    })
    const collected = collect(terms)
    if (!collected) return opened
    return [
      ...opened,
      { result: collected, label: { kind: 'collect' }, hole: wholeLine(collected) },
    ]
  },

  mistakes(e) {
    const terms = termsOf(e)
    return [
      ...bracketedTerms(terms).flatMap((b) => [
        ...formulaMistakes(terms, b),
        ...distributionMistakes(terms, b),
      ]),
      ...collectMistakes(terms),
    ]
  },

  isDone: (e) => isFinished(termsOf(e)),

  check(e) {
    if (!polynomial(e)) return 'Only whole powers of x up to x⁴ (no roots or x in a denominator)'
    const terms = termsOf(e)
    if (terms.some((t) => !splitTerm(t))) {
      return 'Brackets inside fractions or roots are not supported yet'
    }
    if (!bracketedTerms(terms).length) return 'Nothing to open: add brackets, like 3(x − 2)'
    return null
  },
}

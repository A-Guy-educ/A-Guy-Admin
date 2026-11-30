/**
 * Opening brackets: multiply out one bracketed term at a time, then combine
 * like terms. Finished when no bracket is left and no two terms are alike.
 */
import { abs, add, isOne } from '@/infra/math/equation/equation_fraction'
import {
  fromMonomial,
  polynomial,
  sideFrom,
  termsOf,
  type Monomial,
} from '@/infra/math/equation/equation_terms'
import type { Expr } from '@/infra/math/equation/equation_types'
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
  } else {
    // Only firsts and lasts: (x + 1)(x + 2) → x² + 2.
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

const isFinished = (terms: Expr[]) => {
  const monos = terms.map(monomialOf)
  return monos.every((m) => m !== null) && !hasLikeTerms(monos as Monomial[])
}

export const expandRule: AlgebraRule = {
  moves(e) {
    const terms = termsOf(e)
    const opened = bracketedTerms(terms).flatMap(({ index, split }): AlgebraMove[] => {
      const out = multiplyOut(split)
      return out ? [{ result: replaceTerm(terms, index, out), label: { kind: 'expand' } }] : []
    })
    const collected = collect(terms)
    return collected ? [...opened, { result: collected, label: { kind: 'collect' } }] : opened
  },

  mistakes(e) {
    const terms = termsOf(e)
    return [
      ...bracketedTerms(terms).flatMap((b) => distributionMistakes(terms, b)),
      ...collectMistakes(terms),
    ]
  },

  isDone: (e) => isFinished(termsOf(e)),

  check(e) {
    if (!polynomial(e)) return 'Only whole powers of x up to x⁴ (no roots or x in a denominator)'
    const terms = termsOf(e)
    if (terms.some((t) => !splitTerm(t))) {
      return 'Brackets inside powers or fractions are not supported yet'
    }
    if (!bracketedTerms(terms).length) return 'Nothing to open: add brackets, like 3(x − 2)'
    return null
  },
}

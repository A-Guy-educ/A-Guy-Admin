import { exprLatex } from '@/infra/math/equation/equation_latex'
import type { Expr } from '@/infra/math/equation/equation_types'
import { arithmeticLatex } from './arithmetic'
import type { AlgebraTechnique } from './algebra_types'

/** A line as LaTeX: × and ÷ for the order of operations, algebra notation otherwise. */
export const lineLatex = (e: Expr, technique: AlgebraTechnique) =>
  technique === 'order' ? arithmeticLatex(e) : exprLatex(e)

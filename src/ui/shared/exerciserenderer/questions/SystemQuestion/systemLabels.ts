import { fractionLatex } from '@/infra/math/equation/equation_fraction'
import { knownValue, otherIndex, type PairMove } from '@/infra/math/system/system_moves'
import type {
  SystemMethod,
  SystemMistakeReason,
  SystemState,
} from '@/infra/math/system/system_types'

export const METHOD_KEYS: Record<SystemMethod, string> = {
  substitution: 'systemMethodSubstitution',
  elimination: 'systemMethodElimination',
}

export const SYSTEM_NOTE_KEYS: Record<SystemMistakeReason, string> = {
  sign: 'systemNoteSign',
  divide: 'systemNoteDivide',
  brackets: 'systemNoteBrackets',
  sameEquation: 'systemNoteSameEquation',
  bothSides: 'systemNoteBothSides',
  everyTerm: 'systemNoteEveryTerm',
  combineSign: 'systemNoteCombineSign',
  match: 'systemNoteMatch',
  wrongLetter: 'systemNoteWrongLetter',
}

const number = (index: number) => `(${index + 1})`

/**
 * Caption for a move of the pair as markdown, from the state it was made in:
 * "Isolate y in (1)", (1) · 2, (1) − (2), "Put x = 3 into (1)".
 */
export function systemCaption(
  move: PairMove,
  before: SystemState,
  t: (key: string) => string,
): string {
  switch (move.kind) {
    case 'isolate':
      return t('systemMoveIsolate')
        .replace('{letter}', `$${move.letter}$`)
        .replace('{n}', number(move.index))
    case 'substitute':
      return t('systemMoveSubstitute')
        .replace('{from}', number(move.from))
        .replace('{into}', number(otherIndex(move.from)))
    case 'scale':
      return `$${number(move.index)} \\cdot ${fractionLatex(move.value)}$`
    case 'combine':
      return `$${number(move.first)} ${move.sign === 1 ? '+' : '-'} ${number(otherIndex(move.first))}$`
    case 'back': {
      const known = knownValue(before)
      const value = known ? `$${known.letter} = ${fractionLatex(known.value)}$` : ''
      return t('systemMoveBack').replace('{value}', value).replace('{n}', number(move.into))
    }
  }
}

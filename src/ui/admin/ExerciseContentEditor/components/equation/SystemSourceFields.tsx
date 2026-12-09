'use client'

import React, { useMemo } from 'react'
import { fractionLatex } from '@/infra/math/equation/equation_fraction'
import { analyzeSystem } from '@/infra/math/system/system_analysis'
import {
  SYSTEM_METHOD_NAMES,
  SYSTEM_METHODS,
  type SystemMethod,
} from '@/infra/math/system/system_types'
import { MathField } from '@/ui/shared/primitives/MathInput/MathField'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'

export interface SystemSources {
  source: string
  secondSource: string
  /** Without one the student picks. */
  systemMethod?: SystemMethod
}

interface SystemSourceFieldsProps {
  value: SystemSources
  blockId: string
  onChange: (value: SystemSources) => void
}

const METHOD_CHOICES: Array<{ value: SystemMethod | undefined; label: string }> = [
  { value: undefined, label: 'The student picks' },
  ...SYSTEM_METHODS.map((method) => ({ value: method, label: SYSTEM_METHOD_NAMES[method] })),
]

const FIELD = 'rounded-md border border-border bg-background px-2 py-1'

/**
 * The two equations of a system and its method, with live feedback: x and y
 * and the steps by each method, or why the solver cannot take it yet.
 */
export const SystemSourceFields: React.FC<SystemSourceFieldsProps> = ({
  value,
  blockId,
  onChange,
}) => {
  const { source, secondSource, systemMethod } = value
  const analysis = useMemo(
    () => analyzeSystem([source, secondSource], systemMethod ?? null),
    [source, secondSource, systemMethod],
  )
  const methods = systemMethod ? [systemMethod] : SYSTEM_METHODS
  return (
    <div className="flex flex-col gap-content-gap-xs">
      {(['source', 'secondSource'] as const).map((key, index) => (
        <div key={key} dir="ltr" className="flex items-center gap-content-gap-xs">
          <span className="text-body-sm text-muted-foreground">({index + 1})</span>
          <MathField
            value={value[key]}
            onChange={(typed) => onChange({ ...value, [key]: typed })}
            placeholder={index === 0 ? '2x + y = 7' : 'x - y = 2'}
            className={`flex-1 ${FIELD}`}
          />
        </div>
      ))}
      {analysis.ok ? (
        <div
          dir="ltr"
          className="flex flex-wrap items-center gap-content-gap-xs text-body-sm text-success"
        >
          <MathMarkdown
            content={`$x = ${fractionLatex(analysis.solution.x)},\\ y = ${fractionLatex(analysis.solution.y)}$`}
          />
          <span>
            ·{' '}
            {methods
              .map(
                (method) =>
                  `${SYSTEM_METHOD_NAMES[method].toLowerCase()} ${analysis.steps[method]} steps`,
              )
              .join(', ')}
          </span>
        </div>
      ) : (
        <span className="viewport-validation-error">{analysis.error}</span>
      )}
      <div role="radiogroup" className="flex flex-wrap gap-x-content-gap gap-y-1">
        {METHOD_CHOICES.map((choice) => (
          <label key={choice.label} className="flex items-center gap-1">
            <input
              type="radio"
              name={`system-method-${blockId}`}
              checked={systemMethod === choice.value}
              onChange={() => onChange({ ...value, systemMethod: choice.value })}
            />
            {choice.label}
          </label>
        ))}
      </div>
    </div>
  )
}

import React from 'react'
import { SYSTEM_METHODS, type SystemMethod } from '@/infra/math/system/system_types'
import { METHOD_KEYS } from './systemLabels'

interface MethodChoiceProps {
  onChoose: (method: SystemMethod) => void
  t: (key: string) => string
}

/** When the author left the method open: substitution or elimination. */
export function MethodChoice({ onChoose, t }: MethodChoiceProps) {
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <p className="text-body-md font-semibold text-foreground">{t('systemChooseMethod')}</p>
      <div className="grid grid-cols-2 gap-content-gap-xs">
        {SYSTEM_METHODS.map((method) => (
          <button
            key={method}
            type="button"
            onClick={() => onChoose(method)}
            className="min-h-12 rounded-xl border border-border bg-background px-3 text-body-md font-semibold text-foreground hover:border-primary/50 hover:bg-primary/5 active:scale-[.98] transition-all duration-normal"
          >
            {t(METHOD_KEYS[method])}
          </button>
        ))}
      </div>
    </div>
  )
}

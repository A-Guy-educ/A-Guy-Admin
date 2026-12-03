import React from 'react'
import { Lightbulb } from 'lucide-react'

/** The quiet hint button next to a step's prompt; using it counts against the step. */
export function HintLink({ onClick, t }: { onClick: () => void; t: (key: string) => string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-body-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-normal"
    >
      <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
      {t('equationHint')}
    </button>
  )
}

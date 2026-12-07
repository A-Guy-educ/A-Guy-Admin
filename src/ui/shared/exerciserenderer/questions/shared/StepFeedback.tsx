import React from 'react'
import { CheckCircle2, Lightbulb, XCircle } from 'lucide-react'
import { cn } from '@/infra/utils/ui'

export type FeedbackTone = 'hint' | 'bad' | 'good'

const TONES: Record<FeedbackTone, { box: string; icon: React.ElementType; iconColor: string }> = {
  hint: { box: 'border-warning/40 bg-warning/10', icon: Lightbulb, iconColor: 'text-warning' },
  bad: {
    box: 'border-destructive/30 bg-destructive/5',
    icon: XCircle,
    iconColor: 'text-destructive',
  },
  good: { box: 'border-success/30 bg-success/10', icon: CheckCircle2, iconColor: 'text-success' },
}

interface StepFeedbackProps {
  tone: FeedbackTone
  /** Plain text, or rich content (math) as children. */
  text?: string
  children?: React.ReactNode
}

/** A note under the notebook: a hint, a line to fix, or a level change. */
export function StepFeedback({ tone, text, children }: StepFeedbackProps) {
  const { box, icon: Icon, iconColor } = TONES[tone]
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-content-gap-xs rounded-xl border px-3 py-2 text-body-sm text-foreground',
        box,
      )}
    >
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconColor)} aria-hidden="true" />
      <span>{children ?? text}</span>
    </div>
  )
}

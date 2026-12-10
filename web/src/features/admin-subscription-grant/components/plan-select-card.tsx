/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/error-state'
import { Badge } from '@/components/ui/badge'
import { formatPlanPrice } from '@/features/custom-subscriptions/lib/format'
import type { CustomSubscriptionPlan } from '@/features/custom-subscriptions/types'
import { cn } from '@/lib/utils'

import { StepCard } from './step-card'

type PlanSelectCardProps = {
  plans: CustomSubscriptionPlan[]
  selectedPlanId: string | null
  onSelectPlan: (planId: string) => void
  isLoading: boolean
  isError: boolean
  onRetry: () => void
}

export function PlanSelectCard(props: PlanSelectCardProps) {
  const { t } = useTranslation()

  function renderPlans() {
    if (props.isError) {
      return (
        <ErrorState
          onRetry={props.onRetry}
          description={t('Failed to load plans')}
          className='min-h-[120px]'
        />
      )
    }
    if (props.isLoading) {
      return <p className='text-muted-foreground text-sm'>{t('Loading')}</p>
    }
    if (props.plans.length === 0) {
      return (
        <p className='text-muted-foreground text-sm'>
          {t('No plans available')}
        </p>
      )
    }
    return (
      <div className='grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'>
        {props.plans.map((plan) => {
          const selected = plan.id === props.selectedPlanId
          return (
            <button
              key={plan.id}
              type='button'
              aria-pressed={selected}
              className={cn(
                'relative rounded-lg border p-3.5 text-left transition-colors',
                selected
                  ? 'border-primary bg-accent'
                  : 'border-border hover:border-primary/40 hover:bg-accent/50',
                !plan.enabled && 'opacity-70'
              )}
              onClick={() => props.onSelectPlan(plan.id)}
            >
              {selected && (
                <span
                  aria-hidden='true'
                  className='bg-primary text-primary-foreground absolute top-2.5 right-2.5 flex size-5 items-center justify-center rounded-full'
                >
                  <HugeiconsIcon
                    icon={Tick02Icon}
                    strokeWidth={2.5}
                    className='size-3'
                  />
                </span>
              )}
              <div className='pr-6 text-sm font-semibold'>{plan.title}</div>
              <div className='mt-1.5 flex flex-wrap items-center gap-1.5'>
                <Badge variant={plan.enabled ? 'default' : 'destructive'}>
                  {plan.enabled ? t('Enabled') : t('Disabled')}
                </Badge>
                <span className='text-muted-foreground font-mono text-xs'>
                  {plan.code}
                </span>
              </div>
              <div className='mt-2 text-base font-bold'>
                {formatPlanPrice(plan.price_amount_minor)}
              </div>
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <StepCard
      step={2}
      title={t('Plan')}
      sub={
        props.plans.length > 0
          ? t('Includes disabled plans · {{count}} total', {
              count: props.plans.length,
            })
          : undefined
      }
    >
      {renderPlans()}
    </StepCard>
  )
}

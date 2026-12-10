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
import { CreditCardIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

import { StepCard } from './step-card'

export type SubscriptionPaymentMethod = { type: string; name: string }

type AmountPaymentCardProps = {
  amount: string
  onAmountChange: (value: string) => void
  // Yuan string of the selected plan price; empty when no plan is selected.
  defaultAmount: string
  // Preformatted plan price (formatPlanPrice); null when no plan is selected.
  planPriceText: string | null
  planSelected: boolean
  methods: SubscriptionPaymentMethod[]
  effectivePaymentMethod: string
  onPaymentMethodChange: (type: string) => void
}

export function AmountPaymentCard(props: AmountPaymentCardProps) {
  const { t } = useTranslation()
  const isCustomPrice =
    props.planSelected &&
    props.amount !== '' &&
    props.amount !== props.defaultAmount

  return (
    <StepCard step={3} title={t('Amount & payment method')}>
      <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
        <div className='flex min-w-0 flex-col gap-2'>
          <Label htmlFor='admin-grant-amount'>{t('Amount (CNY yuan)')}</Label>
          <InputGroup>
            <InputGroupAddon align='inline-start'>¥</InputGroupAddon>
            <InputGroupInput
              id='admin-grant-amount'
              value={props.amount}
              inputMode='decimal'
              disabled={!props.planSelected}
              onChange={(event) => props.onAmountChange(event.target.value)}
            />
          </InputGroup>
          {props.planSelected && (
            <div className='flex flex-wrap items-center gap-1.5'>
              <Button
                variant='outline'
                size='sm'
                className='rounded-full'
                onClick={() => props.onAmountChange(props.defaultAmount)}
              >
                {t('Original price {{price}}', {
                  price: props.planPriceText ?? props.defaultAmount,
                })}
              </Button>
              <span
                className={cn(
                  'border-border text-muted-foreground inline-flex h-7 items-center rounded-full border px-3 text-xs',
                  isCustomPrice &&
                    'border-primary bg-accent text-primary font-semibold'
                )}
              >
                {isCustomPrice
                  ? t('Custom price {{amount}}', { amount: props.amount })
                  : t('Custom price')}
              </span>
            </div>
          )}
          <p className='text-muted-foreground text-xs'>
            {t(
              'Leave empty or equal to the plan price to order at the standard plan price. Range: 0.01 – 1,000,000.00'
            )}
          </p>
        </div>
        <div className='flex min-w-0 flex-col gap-2'>
          <Label>{t('Payment Method')}</Label>
          <div className='flex flex-wrap gap-2'>
            {props.methods.map((method) => {
              const selected = method.type === props.effectivePaymentMethod
              return (
                <button
                  key={method.type}
                  type='button'
                  aria-pressed={selected}
                  className={cn(
                    'flex min-w-28 flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors',
                    selected
                      ? 'border-primary bg-accent text-primary'
                      : 'border-border hover:border-primary/40 hover:bg-accent/50'
                  )}
                  onClick={() => props.onPaymentMethodChange(method.type)}
                >
                  <HugeiconsIcon
                    icon={CreditCardIcon}
                    strokeWidth={2}
                    className='size-4 shrink-0'
                    aria-hidden='true'
                  />
                  {method.name}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </StepCard>
  )
}

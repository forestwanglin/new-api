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
import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'

type OrderSummaryCardProps = {
  // Null values render an em dash until the corresponding step is complete.
  userText: string | null
  planTitle: string | null
  planCode: string | null
  planPriceText: string | null
  paymentMethodName: string | null
  amountText: string | null
  isCustomPrice: boolean
  complianceConfirmed: boolean
  pending: boolean
  validationError: string | null
  requestId: string
  onSubmit: () => void
}

function SummaryRow(props: { label: string; children: ReactNode }) {
  return (
    <div className='border-border flex justify-between gap-3 border-b border-dashed py-2 text-sm'>
      <span className='text-muted-foreground shrink-0'>{props.label}</span>
      <span className='min-w-0 text-right font-medium break-all'>
        {props.children}
      </span>
    </div>
  )
}

function EmptyValue() {
  return <span className='text-muted-foreground font-normal'>—</span>
}

export function OrderSummaryCard(props: OrderSummaryCardProps) {
  const { t } = useTranslation()
  const shortRequestId = `${props.requestId.slice(0, 4)}…${props.requestId.slice(-4)}`

  return (
    <Card className='gap-3 px-4 py-4 sm:px-5 lg:sticky lg:top-0'>
      <h2 className='text-sm font-semibold'>{t('Order summary')}</h2>
      <div>
        <SummaryRow label={t('Target user')}>
          {props.userText ?? <EmptyValue />}
        </SummaryRow>
        <SummaryRow label={t('Plan')}>
          {props.planTitle != null ? (
            <>
              {props.planTitle}
              {props.planCode != null && (
                <span className='text-muted-foreground ml-1.5 font-mono text-xs font-normal'>
                  {props.planCode}
                </span>
              )}
            </>
          ) : (
            <EmptyValue />
          )}
        </SummaryRow>
        <SummaryRow label={t('Plan original price')}>
          {props.planPriceText ?? <EmptyValue />}
        </SummaryRow>
        <SummaryRow label={t('Payment Method')}>
          {props.paymentMethodName ?? <EmptyValue />}
        </SummaryRow>
      </div>
      <div className='border-border flex items-baseline justify-between gap-3 border-t pt-3'>
        <span className='text-sm font-semibold'>{t('Amount due')}</span>
        <span className='text-primary text-2xl font-extrabold tracking-tight'>
          {props.amountText != null && (
            <span className='text-sm font-semibold'>¥</span>
          )}
          {props.amountText ?? '—'}
        </span>
      </div>
      {props.isCustomPrice && (
        <div className='border-warning/40 bg-warning/10 text-warning flex items-start gap-2 rounded-md border px-2.5 py-2 text-xs'>
          <HugeiconsIcon
            icon={Alert02Icon}
            strokeWidth={2}
            className='mt-0.5 size-3.5 shrink-0'
            aria-hidden='true'
          />
          <span>
            {t(
              'This is a custom-price order. The amount due differs from the plan price; make sure you are authorized.'
            )}
          </span>
        </div>
      )}
      {props.validationError != null && (
        <p className='text-destructive text-sm'>{props.validationError}</p>
      )}
      <Button
        className='w-full'
        onClick={props.onSubmit}
        disabled={!props.complianceConfirmed || props.pending}
      >
        {props.pending && <Spinner data-icon='inline-start' />}
        {t('Create order and pay')}
      </Button>
      <p className='text-muted-foreground text-center font-mono text-[11px]'>
        {t('request_id: {{id}} (retry idempotent)', { id: shortRequestId })}
      </p>
    </Card>
  )
}

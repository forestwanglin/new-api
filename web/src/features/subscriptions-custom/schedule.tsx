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
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  DataTablePagination,
  StaticDataTable,
  useDataTable,
  type StaticDataTableColumn,
} from '@/components/data-table'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Badge } from '@/components/ui/badge'
import { toIntlLocale } from '@/i18n/languages'
import { getServerErrorMessage } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import {
  customSubscriptionSelfKey,
  getCustomSubscriptionSelf,
  type CustomSubscription,
} from './api'
import { SubscriptionTime } from './current-subscription'
import { formatRemainingDuration } from './format-duration'
import type { PublicSubscriptionPlan } from './plans'

// Status tones: active = green, paused = yellow, failures = red, ended/cancelled = neutral.
const statusToneClasses: Record<string, string> = {
  active: 'border-success/35 bg-success/10 text-success',
  paused:
    'border-yellow-500/40 bg-yellow-500/10 text-yellow-700 dark:border-yellow-400/40 dark:bg-yellow-400/10 dark:text-yellow-300',
  error: 'border-destructive/30 bg-destructive/10 text-destructive',
  failed: 'border-destructive/30 bg-destructive/10 text-destructive',
  invalid: 'border-destructive/30 bg-destructive/10 text-destructive',
  expired: 'border-border bg-muted text-muted-foreground',
  cancelled: 'border-border bg-muted text-muted-foreground',
}

const neutralStatusTone = statusToneClasses.expired

function statusToneClass(status: string) {
  return statusToneClasses[status] ?? neutralStatusTone
}

export function SubscriptionSchedule(props: {
  plans: PublicSubscriptionPlan[]
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const statusLabels: Record<string, string> = {
    active: t('Active'),
    paused: t('Paused'),
    expired: t('Expired'),
    cancelled: t('Cancelled'),
  }
  const userId = useAuthStore((state) => state.auth.user?.id)
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 })
  const query = useQuery({
    queryKey: customSubscriptionSelfKey(userId),
    queryFn: getCustomSubscriptionSelf,
    enabled: !!userId,
    refetchInterval: 10000,
  })
  const rows = query.data?.items ?? []
  const { table } = useDataTable<CustomSubscription>({
    data: rows,
    columns: [],
    pagination,
    onPaginationChange: setPagination,
  })
  const paginatedRows = table.getRowModel().rows.map((row) => row.original)
  const columns: StaticDataTableColumn<CustomSubscription>[] = [
    {
      id: 'plan',
      header: t('Subscription plan'),
      cell: (subscription) =>
        subscription.plan_title ||
        props.plans.find((plan) => plan.id === subscription.plan_id)?.title ||
        t('Plan {{id}}', { id: subscription.plan_id }),
    },
    {
      id: 'status',
      header: t('Status'),
      cell: (subscription) => (
        <Badge
          variant='outline'
          className={statusToneClass(subscription.status)}
        >
          {statusLabels[subscription.status] ?? subscription.status}
        </Badge>
      ),
    },
    {
      id: 'active_since',
      header: t('Active since'),
      cell: (subscription) => (
        <SubscriptionTime value={subscription.active_since_at} />
      ),
    },
    {
      id: 'active_until',
      header: t('Expires at'),
      cell: (subscription) => (
        <SubscriptionTime value={subscription.active_until_at} />
      ),
    },
    {
      id: 'priority',
      header: t('Priority'),
      cell: (subscription) => subscription.priority,
    },
    {
      id: 'remaining',
      header: t('Remaining service'),
      cell: (subscription) =>
        formatRemainingDuration(
          subscription.remaining_duration_ms,
          locale,
          (key) => t(key)
        ),
    },
  ]

  return (
    <section
      className='account-card subscription-schedule-card'
      aria-labelledby='subscription-schedule-title'
    >
      <h2 id='subscription-schedule-title'>{t('Subscription plans')}</h2>
      <p>
        {t(
          'Higher priority subscriptions activate first. Lower priority time is paused and retained; equal priorities follow payment time.'
        )}
      </p>
      {query.isPending && (
        <LoadingState message={t('Loading subscriptions…')} />
      )}
      {query.isError && (
        <ErrorState
          description={getServerErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isSuccess && !query.data.items.length && (
        <EmptyState title={t('No purchased subscriptions yet')} />
      )}
      {query.isSuccess && rows.length > 0 && (
        <>
          <StaticDataTable
            data={paginatedRows}
            columns={columns}
            getRowKey={(row) => row.id}
            tableClassName='min-w-[640px]'
          />
          <div className='sub-schedule-pagination'>
            <DataTablePagination table={table} />
          </div>
        </>
      )}
    </section>
  )
}

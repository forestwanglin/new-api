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
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import {
  customSubscriptionSelfKey,
  getCustomSubscriptionSelf,
} from '@/features/subscriptions-custom/api'
import { SubscriptionTime } from '@/features/subscriptions-custom/current-subscription'
import { formatRemainingDuration } from '@/features/subscriptions-custom/format-duration'
import { SubscriptionSchedule } from '@/features/subscriptions-custom/schedule'
import { toIntlLocale } from '@/i18n/languages'
import { useAuthStore } from '@/stores/auth-store'

import '@/styles/subscriptions-custom.css'
import '@/styles/points-account.css'

function getBillingCycleLabel(
  active: { billing_cycle: string } | undefined,
  t: (key: string) => string
) {
  if (!active) {
    return t('Not available yet')
  }
  return active.billing_cycle === 'year' ? t('Yearly') : t('Monthly')
}

export function MySubscription() {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const userId = useAuthStore((state) => state.auth.user?.id)
  const query = useQuery({
    queryKey: customSubscriptionSelfKey(userId),
    queryFn: getCustomSubscriptionSelf,
    enabled: !!userId,
  })
  const active = query.data?.items.find(
    (item) =>
      item.id === query.data.active_subscription_id && item.status === 'active'
  )
  const planTitle = active
    ? active.plan_title || t('Plan {{id}}', { id: active.plan_id })
    : t('No active subscription')
  const billingCycle = getBillingCycleLabel(active, t)
  const activationDate = active?.first_activated_at || active?.purchased_at
  return (
    <SectionPageLayout variant='user'>
      <SectionPageLayout.Title>{t('My subscription')}</SectionPageLayout.Title>
      <SectionPageLayout.Description>
        {t(
          'View your subscription and entitlement schedule, and manage renewal.'
        )}
      </SectionPageLayout.Description>
      <SectionPageLayout.Actions>
        <Button
          role='link'
          variant='outline'
          render={<Link to='/subscription' search={{ tab: 'orders' }} />}
        >
          {t('Subscription orders')}
        </Button>
        <Button
          role='link'
          render={<Link to='/subscription' search={{ tab: 'plans' }} />}
        >
          {t('View subscription plans')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <div className='points-account subscriptions-custom account-subscriptions'>
          <div className='subscription-stats'>
            <div className='subscription-stat-card'>
              <div className='subscription-stat-label'>{t('Current plan')}</div>
              <div className='subscription-stat-value'>{planTitle}</div>
              <div className='subscription-stat-sub'>
                {active && (
                  <span className='account-status'>{t('Active')}</span>
                )}
              </div>
            </div>
            <div className='subscription-stat-card'>
              <div className='subscription-stat-label'>
                {t('Service expires')}
              </div>
              <div className='subscription-stat-value'>
                {active ? (
                  <SubscriptionTime value={active.active_until_at} />
                ) : (
                  t('Not available yet')
                )}
              </div>
              <div className='subscription-stat-sub'>
                {active
                  ? formatRemainingDuration(
                      active.remaining_duration_ms,
                      locale,
                      (key) => t(key)
                    )
                  : ''}
              </div>
            </div>
            <div className='subscription-stat-card'>
              <div className='subscription-stat-label'>
                {t('Billing cycle')}
              </div>
              <div className='subscription-stat-value'>{billingCycle}</div>
              <div className='subscription-stat-sub'>
                {active && activationDate ? (
                  <>
                    {t('Active since')}{' '}
                    <SubscriptionTime value={activationDate} />
                  </>
                ) : (
                  ''
                )}
              </div>
            </div>
            <div className='subscription-stat-card'>
              <div className='subscription-stat-label'>{t('Auto renewal')}</div>
              <div className='subscription-stat-value'>
                {t('Not available yet')}
              </div>
              <div className='subscription-stat-sub'>
                {t('One-time purchases do not authorize future charges.')}
              </div>
            </div>
          </div>
          <div className='subscription-main-grid'>
            <section
              className='account-card subscription-renewal-card'
              aria-labelledby='renewal-title'
            >
              <h2 id='renewal-title'>{t('Renewal management')}</h2>
              <div className='account-renewal-fields'>
                <div>
                  <span>{t('Current plan')}</span>
                  <strong>{planTitle}</strong>
                </div>
                <div>
                  <span>{t('Payment method')}</span>
                  <strong>{t('Not available yet')}</strong>
                </div>
                <div>
                  <span>{t('Activation status')}</span>
                  <strong>{t('Not available yet')}</strong>
                </div>
                <div>
                  <span>{t('Auto renewal switch')}</span>
                  <Switch
                    aria-label={t('Automatic renewal')}
                    checked={false}
                    disabled
                    aria-describedby='renewal-unavailable'
                  />
                </div>
              </div>
              <p id='renewal-unavailable'>
                {t(
                  'Automatic renewal is not available yet. One-time purchases do not authorize future charges.'
                )}
              </p>
              <Button
                role='link'
                variant='outline'
                render={<Link to='/subscription' search={{ tab: 'plans' }} />}
              >
                {t('View renewal offers')}
              </Button>
            </section>
            <SubscriptionSchedule plans={[]} />
          </div>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}

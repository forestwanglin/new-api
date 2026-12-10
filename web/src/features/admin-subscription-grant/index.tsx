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
import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { listPlans } from '@/features/custom-subscriptions/api'
import { formatPlanPrice } from '@/features/custom-subscriptions/lib/format'
import { getSubscriptionPaymentMethods } from '@/features/subscriptions-custom/api'
import { usePaymentCompliance } from '@/features/system-settings/hooks/use-payment-compliance'
import { searchUsers } from '@/features/users/api'
import type { User } from '@/features/users/types'
import { submitPaymentForm } from '@/features/wallet/lib/payment'
import { handleServerError } from '@/lib/handle-server-error'
import { generateRequestId } from '@/lib/utils'

import {
  createAdminSubscriptionOrder,
  type AdminSubscriptionOrderInput,
} from './api'
import { minorToYuanString, validateAmountYuan } from './lib/amount'

// The backend request-id pattern is ^[A-Za-z0-9_-]{8,64}$; keep it dash-free.
function newRequestId(): string {
  return generateRequestId().replaceAll('-', '')
}

function userLabel(user: User): string {
  return user.display_name
    ? `${user.username} (${user.display_name}) #${user.id}`
    : `${user.username} #${user.id}`
}

export function AdminSubscriptionGrant() {
  const { t } = useTranslation()
  const complianceConfirmed = usePaymentCompliance()

  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  const [userKeyword, setUserKeyword] = useState('')
  const [debouncedKeyword, setDebouncedKeyword] = useState('')
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  // Stable per submission intent so a retry with the same payload replays the
  // same order instead of creating a duplicate; regenerated on any change.
  const [requestId, setRequestId] = useState(newRequestId)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedKeyword(userKeyword.trim()), 300)
    return () => clearTimeout(timer)
  }, [userKeyword])

  const usersQuery = useQuery({
    queryKey: ['admin-subscription-grant', 'users', debouncedKeyword],
    queryFn: () =>
      searchUsers({ keyword: debouncedKeyword, p: 1, page_size: 10 }),
  })
  // No `enabled` filter: the admin plan list includes disabled plans, which
  // this page is allowed to sell.
  const plansQuery = useQuery({
    queryKey: ['admin-subscription-grant', 'plans'],
    queryFn: () => listPlans({ p: 1, page_size: 100 }),
  })
  const methodsQuery = useQuery({
    queryKey: ['admin-subscription-grant', 'payment-methods'],
    queryFn: getSubscriptionPaymentMethods,
  })

  const plans = plansQuery.data?.items ?? []
  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId) ?? null
  const defaultAmount = selectedPlan
    ? minorToYuanString(selectedPlan.price_amount_minor)
    : ''
  const methods = methodsQuery.data ?? []
  const effectivePaymentMethod = methods.some(
    (method) => method.type === paymentMethod
  )
    ? paymentMethod
    : (methods[0]?.type ?? '')

  useEffect(() => {
    setAmount(defaultAmount)
  }, [defaultAmount])

  useEffect(() => {
    setRequestId(newRequestId())
  }, [selectedUser?.id, selectedPlanId, amount, paymentMethod])

  const mutation = useMutation({
    mutationFn: createAdminSubscriptionOrder,
    onSuccess: (result) => {
      setRequestId(newRequestId())
      if ('url' in result) {
        submitPaymentForm(result.url, result.params)
      } else {
        toast.info(
          t('Order created with status {{status}}', { status: result.status })
        )
      }
    },
    onError: (error) =>
      handleServerError(error, t('Failed to create admin subscription order')),
  })

  const submit = () => {
    if (!selectedUser) {
      setValidationError(t('Select a target user'))
      return
    }
    if (!selectedPlan) {
      setValidationError(t('Select a plan'))
      return
    }
    if (!validateAmountYuan(amount).valid) {
      setValidationError(
        t(
          'Enter an amount between 0.01 and 1,000,000.00 yuan with at most 2 decimals'
        )
      )
      return
    }
    if (!effectivePaymentMethod) {
      setValidationError(t('Payment method does not exist'))
      return
    }
    setValidationError(null)
    const payload: AdminSubscriptionOrderInput = {
      plan_id: selectedPlan.id,
      plan_version: selectedPlan.version,
      payment_method: effectivePaymentMethod,
      request_id: requestId,
      user_id: String(selectedUser.id),
    }
    // Omitting amount keeps the canonical plan price on the server.
    if (amount !== defaultAmount) payload.amount = amount
    mutation.mutate(payload)
  }

  function renderPlanList() {
    if (plansQuery.isError) {
      return (
        <ErrorState
          onRetry={() => void plansQuery.refetch()}
          description={t('Failed to load plans')}
          className='min-h-[120px]'
        />
      )
    }
    if (plansQuery.isLoading) {
      return <p className='text-muted-foreground text-sm'>{t('Loading')}</p>
    }
    if (plans.length === 0) {
      return (
        <p className='text-muted-foreground text-sm'>
          {t('No plans available')}
        </p>
      )
    }
    return (
      <div className='flex flex-col gap-1'>
        {plans.map((plan) => (
          <button
            key={plan.id}
            type='button'
            aria-pressed={plan.id === selectedPlanId}
            className={
              plan.id === selectedPlanId
                ? 'border-primary bg-accent rounded-md border px-3 py-2 text-left'
                : 'hover:bg-accent rounded-md border border-transparent px-3 py-2 text-left'
            }
            onClick={() => setSelectedPlanId(plan.id)}
          >
            <span className='flex flex-wrap items-center gap-2'>
              <span className='font-medium'>{plan.title}</span>
              <span className='text-muted-foreground text-xs'>{plan.code}</span>
              <Badge variant={plan.enabled ? 'default' : 'destructive'}>
                {plan.enabled ? t('Enabled') : t('Disabled')}
              </Badge>
              <span className='text-sm'>
                {formatPlanPrice(plan.price_amount_minor)}
              </span>
            </span>
          </button>
        ))}
      </div>
    )
  }

  return (
    <SectionPageLayout fixedContent>
      <SectionPageLayout.Title>
        {t('Admin subscription grant')}
      </SectionPageLayout.Title>
      <SectionPageLayout.Content>
        <div className='flex w-full max-w-3xl flex-col gap-6'>
          <p className='text-muted-foreground text-sm'>
            {t(
              'Grant a subscription to any user with an optional custom order amount. Quota and points still follow the plan rules.'
            )}
          </p>
          {!complianceConfirmed && (
            <Alert variant='destructive'>
              <AlertDescription>
                {t(
                  'Subscription orders are locked until the administrator confirms compliance terms in Payment Gateway settings.'
                )}
              </AlertDescription>
            </Alert>
          )}

          <section className='flex flex-col gap-2'>
            <Label>{t('Target user')}</Label>
            {selectedUser ? (
              <div className='flex items-center gap-2'>
                <Badge variant='secondary'>{userLabel(selectedUser)}</Badge>
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => setSelectedUser(null)}
                >
                  {t('Clear')}
                </Button>
              </div>
            ) : (
              <>
                <Input
                  value={userKeyword}
                  onChange={(event) => setUserKeyword(event.target.value)}
                  placeholder={t('Search users by username or display name')}
                  aria-label={t('Target user')}
                />
                {usersQuery.isError && (
                  <p className='text-destructive text-sm'>
                    {t('Failed to search users')}
                  </p>
                )}
                {usersQuery.data?.data?.items.length === 0 && (
                  <p className='text-muted-foreground text-sm'>
                    {t('No users found')}
                  </p>
                )}
                <div className='flex flex-col gap-1'>
                  {usersQuery.data?.data?.items.map((user) => (
                    <button
                      key={user.id}
                      type='button'
                      className='hover:bg-accent hover:text-accent-foreground rounded-md px-2 py-1 text-left text-sm'
                      onClick={() => {
                        setSelectedUser(user)
                        setUserKeyword('')
                      }}
                    >
                      {userLabel(user)}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className='flex flex-col gap-2'>
            <Label>{t('Plan')}</Label>
            {renderPlanList()}
          </section>

          <section className='flex flex-col gap-2'>
            <Label htmlFor='admin-grant-amount'>{t('Amount (CNY yuan)')}</Label>
            <Input
              id='admin-grant-amount'
              value={amount}
              inputMode='decimal'
              disabled={!selectedPlan}
              onChange={(event) => {
                setAmount(event.target.value)
                setValidationError(null)
              }}
            />
            {selectedPlan && (
              <p className='text-muted-foreground text-xs'>
                {t('Plan price: {{price}}', {
                  price: formatPlanPrice(selectedPlan.price_amount_minor),
                })}
              </p>
            )}
          </section>

          <section className='flex flex-col gap-2'>
            <Label htmlFor='admin-grant-payment-method'>
              {t('Payment Method')}
            </Label>
            <NativeSelect
              id='admin-grant-payment-method'
              value={effectivePaymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value)}
            >
              {methods.map((method) => (
                <NativeSelectOption key={method.type} value={method.type}>
                  {method.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </section>

          {validationError && (
            <p className='text-destructive text-sm'>{validationError}</p>
          )}

          <div>
            <Button
              onClick={submit}
              disabled={!complianceConfirmed || mutation.isPending}
            >
              {t('Create order and pay')}
            </Button>
          </div>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}

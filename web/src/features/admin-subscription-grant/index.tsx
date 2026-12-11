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
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { SectionPageLayout } from '@/components/layout'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { listPlans } from '@/features/custom-subscriptions/api'
import { formatPlanPrice } from '@/features/custom-subscriptions/lib/format'
import { getSubscriptionPaymentMethods } from '@/features/subscriptions-custom/api'
import { usePaymentCompliance } from '@/features/system-settings/hooks/use-payment-compliance'
import { searchUsers } from '@/features/users/api'
import { submitPaymentForm } from '@/features/wallet/lib/payment'
import { handleServerError } from '@/lib/handle-server-error'
import { generateRequestId } from '@/lib/utils'

import {
  createAdminSubscriptionOrder,
  type AdminSubscriptionOrderInput,
} from './api'
import { AmountPaymentCard } from './components/amount-payment-card'
import { OrderSummaryCard } from './components/order-summary-card'
import { PlanSelectCard } from './components/plan-select-card'
import { UserSelectCard } from './components/user-select-card'
import { minorToYuanString, validateAmountYuan } from './lib/amount'
import {
  loadRecentUsers,
  pushRecentUser,
  type RecentUser,
} from './lib/recent-users'

// The backend request-id pattern is ^[A-Za-z0-9_-]{8,64}$; keep it dash-free.
function newRequestId(): string {
  return generateRequestId().replaceAll('-', '')
}

// The candidate list is height-capped, so keep pages small for "load more".
const USER_PAGE_SIZE = 6

function userLabel(user: RecentUser): string {
  return user.display_name
    ? `${user.username} (${user.display_name}) #${user.id}`
    : `${user.username} #${user.id}`
}

export function AdminSubscriptionGrant() {
  const { t } = useTranslation()
  const complianceConfirmed = usePaymentCompliance()

  const [selectedUser, setSelectedUser] = useState<RecentUser | null>(null)
  const [recentUsers, setRecentUsers] = useState<RecentUser[]>(loadRecentUsers)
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

  const usersQuery = useInfiniteQuery({
    queryKey: ['admin-subscription-grant', 'users', debouncedKeyword],
    queryFn: ({ pageParam }) =>
      searchUsers({
        keyword: debouncedKeyword,
        p: pageParam,
        page_size: USER_PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const page = lastPage.data?.page ?? 1
      const pageSize = lastPage.data?.page_size ?? 1
      const shown =
        (page - 1) * pageSize + (lastPage.data?.items?.length ?? 0)
      return shown < (lastPage.data?.total ?? 0) ? page + 1 : undefined
    },
  })
  const userCandidates = usersQuery.data?.pages.flatMap(
    (page) => page.data?.items ?? []
  )
  const pages = usersQuery.data?.pages ?? []
  const userTotal = pages.at(-1)?.data?.total ?? 0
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

  const isCustomPrice =
    selectedPlan != null && amount !== '' && amount !== defaultAmount
  // An empty amount still orders at the plan price, so the summary falls back.
  let summaryAmount: string | null = null
  if (selectedPlan) {
    summaryAmount = amount !== '' ? amount : defaultAmount
  }

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>
        {t('Admin subscription grant')}
      </SectionPageLayout.Title>
      <SectionPageLayout.Content>
        <div className='flex w-full flex-col gap-4'>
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

          <div className='grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]'>
            <div className='flex min-w-0 flex-col gap-4'>
              <UserSelectCard
                selectedUser={selectedUser}
                keyword={userKeyword}
                searchActive={debouncedKeyword !== ''}
                onKeywordChange={setUserKeyword}
                onSelectUser={(user) => {
                  setSelectedUser(user)
                  setUserKeyword('')
                  setRecentUsers(pushRecentUser(user))
                }}
                onChangeUser={() => setSelectedUser(null)}
                searchError={usersQuery.isError}
                isLoading={usersQuery.isPending}
                candidates={userCandidates}
                total={userTotal}
                canLoadMore={
                  usersQuery.hasNextPage && !usersQuery.isFetchingNextPage
                }
                onLoadMore={() => void usersQuery.fetchNextPage()}
                recentUsers={recentUsers}
              />
              <PlanSelectCard
                plans={plans}
                selectedPlanId={selectedPlanId}
                onSelectPlan={setSelectedPlanId}
                isLoading={plansQuery.isLoading}
                isError={plansQuery.isError}
                onRetry={() => void plansQuery.refetch()}
              />
              <AmountPaymentCard
                amount={amount}
                onAmountChange={(value) => {
                  setAmount(value)
                  setValidationError(null)
                }}
                defaultAmount={defaultAmount}
                planPriceText={
                  selectedPlan
                    ? formatPlanPrice(selectedPlan.price_amount_minor)
                    : null
                }
                planSelected={selectedPlan != null}
                methods={methods}
                effectivePaymentMethod={effectivePaymentMethod}
                onPaymentMethodChange={setPaymentMethod}
              />
            </div>
            <OrderSummaryCard
              userText={selectedUser ? userLabel(selectedUser) : null}
              planTitle={selectedPlan?.title ?? null}
              planCode={selectedPlan?.code ?? null}
              planPriceText={
                selectedPlan
                  ? formatPlanPrice(selectedPlan.price_amount_minor)
                  : null
              }
              paymentMethodName={
                methods.find((method) => method.type === effectivePaymentMethod)
                  ?.name ?? null
              }
              amountText={summaryAmount}
              isCustomPrice={isCustomPrice}
              complianceConfirmed={complianceConfirmed}
              pending={mutation.isPending}
              validationError={validationError}
              requestId={requestId}
              onSubmit={submit}
            />
          </div>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}

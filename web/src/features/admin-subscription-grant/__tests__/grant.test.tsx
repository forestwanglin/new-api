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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CustomSubscriptionPlan } from '@/features/custom-subscriptions/types'
import type { User } from '@/features/users/types'
import { submitPaymentForm } from '@/features/wallet/lib/payment'
import { api } from '@/lib/api'

import { AdminSubscriptionGrant } from '..'

vi.mock('@/features/wallet/lib/payment', () => ({
  submitPaymentForm: vi.fn(),
}))

const plan: CustomSubscriptionPlan = {
  id: '1',
  version: '3',
  code: 'basic',
  title: 'Basic plan',
  subtitle: '',
  tier_code: 'basic',
  tier_rank: 1,
  priority: 0,
  billing_cycle: 'month',
  duration_months: 1,
  currency: 'CNY',
  price_amount_minor: '29',
  paid_points: '1000',
  paid_point_type_id: '1',
  bonus_points: '0',
  bonus_point_type_id: null,
  auto_renew_enabled: false,
  auto_renew_bonus_bps: 0,
  auto_bonus_point_type_id: null,
  benefits: [],
  enabled: true,
  sort_order: 0,
  created_at: 1000,
  updated_at: 2000,
  paid_point_type: { id: '1', code: 'GENERAL', name: 'General' },
  bonus_point_type: null,
  auto_bonus_point_type: null,
}
const disabledPlan: CustomSubscriptionPlan = {
  ...plan,
  id: '2',
  code: 'legacy',
  title: 'Legacy plan',
  enabled: false,
}
const user: User = {
  id: 42,
  username: 'alice',
  display_name: 'Alice',
  quota: 0,
  used_quota: 0,
  request_count: 0,
  group: 'default',
  status: 1,
  role: 1,
}
// Extra pool so the paginated candidate list can be exercised.
const extraUsers: User[] = Array.from({ length: 8 }, (_, index) => ({
  id: 101 + index,
  username: `bob${index + 1}`,
  display_name: `Bob ${index + 1}`,
  quota: 0,
  used_quota: 0,
  request_count: 0,
  group: 'default',
  status: 1,
  role: 1,
}))

const SEARCH_PLACEHOLDER =
  'Search users by username, display name, phone, or user ID'

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  client.setQueryData(['system-options'], {
    success: true,
    data: [
      { key: 'payment_setting.compliance_confirmed', value: 'true' },
      { key: 'payment_setting.compliance_terms_version', value: 'v1' },
    ],
  })
  render(
    <QueryClientProvider client={client}>
      <AdminSubscriptionGrant />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  window.localStorage.clear()
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url.startsWith('/api/user/search')) {
      const query = new URL(url, 'http://localhost').searchParams
      const keyword = query.get('keyword') ?? ''
      const page = Number(query.get('p') ?? '1')
      const pageSize = Number(query.get('page_size') ?? '10')
      const pool = [user, ...extraUsers].filter((candidate) => {
        if (keyword === '') return true
        if (String(candidate.id) === keyword) return true
        const needle = keyword.toLowerCase()
        return (
          candidate.username.toLowerCase().includes(needle) ||
          candidate.display_name.toLowerCase().includes(needle)
        )
      })
      return {
        data: {
          success: true,
          data: {
            items: pool.slice((page - 1) * pageSize, page * pageSize),
            total: pool.length,
            page,
            page_size: pageSize,
          },
        },
      }
    }
    if (url === '/api/custom_subscription/admin/plans') {
      return {
        data: {
          success: true,
          data: {
            page: 1,
            page_size: 100,
            total: 2,
            items: [plan, disabledPlan],
            point_types: [plan.paid_point_type],
          },
        },
      }
    }
    if (url === '/api/custom_subscription/payment_methods') {
      return {
        data: {
          success: true,
          data: {
            items: [
              { type: 'alipay', name: 'Alipay' },
              { type: 'wxpay', name: 'WeChat Pay' },
            ],
          },
        },
      }
    }
    throw new Error(`unexpected api.get url: ${url}`)
  })
  vi.spyOn(api, 'post').mockResolvedValue({
    data: {
      success: true,
      data: {
        trade_no: 'T1',
        url: 'https://pay.example.com/pay',
        params: { sign: 'x' },
      },
    },
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

async function selectUser(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByPlaceholderText(SEARCH_PLACEHOLDER), 'ali')
  await user.click(
    await screen.findByRole('option', { name: 'alice (Alice) #42' })
  )
}

async function selectPlan(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /Basic plan/ }))
}

describe('admin subscription grant page', () => {
  it('lists disabled plans with a destructive badge', async () => {
    renderPage()
    const disabledLabels = await screen.findAllByText('Disabled')
    expect(
      disabledLabels.find((label) =>
        label.classList.contains('bg-destructive/10')
      )
    ).toBeTruthy()
    expect(screen.getByText('Legacy plan')).toBeVisible()
  })

  it('rejects an invalid amount without posting', async () => {
    const user = userEvent.setup()
    renderPage()
    await selectUser(user)
    await selectPlan(user)
    await user.clear(screen.getByLabelText('Amount (CNY yuan)'))
    await user.type(screen.getByLabelText('Amount (CNY yuan)'), '1.005')
    await user.click(
      screen.getByRole('button', { name: 'Create order and pay' })
    )
    expect(
      await screen.findByText(
        'Enter an amount between 0.01 and 1,000,000.00 yuan with at most 2 decimals'
      )
    ).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('enforces the 1,000,000.00 yuan upper bound', async () => {
    const user = userEvent.setup()
    renderPage()
    await selectUser(user)
    await selectPlan(user)
    const amount = screen.getByLabelText('Amount (CNY yuan)')
    await user.clear(amount)
    await user.type(amount, '1000000.01')
    await user.click(
      screen.getByRole('button', { name: 'Create order and pay' })
    )
    expect(
      await screen.findByText(
        'Enter an amount between 0.01 and 1,000,000.00 yuan with at most 2 decimals'
      )
    ).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
    await user.clear(amount)
    await user.type(amount, '1000000.00')
    await user.click(
      screen.getByRole('button', { name: 'Create order and pay' })
    )
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
  })

  it('submits a custom amount and starts the payment form', async () => {
    const user = userEvent.setup()
    renderPage()
    await selectUser(user)
    await selectPlan(user)
    const amount = screen.getByLabelText('Amount (CNY yuan)')
    await user.clear(amount)
    await user.type(amount, '0.01')
    await user.click(
      screen.getByRole('button', { name: 'Create order and pay' })
    )
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    const [url, payload] = vi.mocked(api.post).mock.calls[0]
    expect(url).toBe('/api/custom_subscription/admin/orders')
    expect(payload).toMatchObject({
      plan_id: '1',
      plan_version: '3',
      payment_method: 'alipay',
      user_id: '42',
      amount: '0.01',
    })
    expect((payload as { request_id: string }).request_id).toMatch(
      /^[a-f0-9]{32}$/
    )
    expect(submitPaymentForm).toHaveBeenCalledWith(
      'https://pay.example.com/pay',
      { sign: 'x' }
    )
  })

  it('omits the amount when it stays at the plan price', async () => {
    const user = userEvent.setup()
    renderPage()
    await selectUser(user)
    await selectPlan(user)
    // Plan price 29 minor units prefills as 0.29 yuan.
    expect(screen.getByLabelText('Amount (CNY yuan)')).toHaveValue('0.29')
    await user.click(
      screen.getByRole('button', { name: 'Create order and pay' })
    )
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    const payload = vi.mocked(api.post).mock.calls[0][1] as Record<
      string,
      unknown
    >
    expect(payload).not.toHaveProperty('amount')
    expect(payload).toMatchObject({ plan_id: '1', user_id: '42' })
  })

  it('shows the selected user as a chip and returns to search when changed', async () => {
    const user = userEvent.setup()
    renderPage()
    await selectUser(user)
    expect(screen.getByText('User ID #42')).toBeVisible()
    expect(screen.queryByPlaceholderText(SEARCH_PLACEHOLDER)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Change user' }))
    expect(
      await screen.findByPlaceholderText(SEARCH_PLACEHOLDER)
    ).toBeVisible()
  })

  it('selects a candidate with the keyboard', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByPlaceholderText(SEARCH_PLACEHOLDER), 'ali')
    await screen.findByRole('option', { name: 'alice (Alice) #42' })
    await user.keyboard('{ArrowDown}{Enter}')
    expect(await screen.findByText('User ID #42')).toBeVisible()
  })

  it('appends the next candidate page through load more', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByPlaceholderText(SEARCH_PLACEHOLDER), 'bob')
    await screen.findByRole('option', { name: 'bob1 (Bob 1) #101' })
    expect(screen.getAllByRole('option')).toHaveLength(6)
    expect(screen.getByText('Showing 6 of 8 users')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(8))
    expect(screen.getByText('Showing 8 of 8 users')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })

  it('offers recent grants as chips after changing user', async () => {
    const user = userEvent.setup()
    renderPage()
    await selectUser(user)
    await user.click(screen.getByRole('button', { name: 'Change user' }))
    expect(await screen.findByText('Recent grants')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Alice' })).toBeVisible()
  })

  it('marks the selected plan card with a pressed state', async () => {
    const user = userEvent.setup()
    renderPage()
    await selectPlan(user)
    const selected = await screen.findByRole('button', { name: /Basic plan/ })
    expect(selected).toHaveAttribute('aria-pressed', 'true')
    const other = screen.getByRole('button', { name: /Legacy plan/ })
    expect(other).toHaveAttribute('aria-pressed', 'false')
  })

  it('restores the plan price through the original-price shortcut', async () => {
    const user = userEvent.setup()
    renderPage()
    await selectUser(user)
    await selectPlan(user)
    const amount = screen.getByLabelText('Amount (CNY yuan)')
    await user.clear(amount)
    await user.type(amount, '150.00')
    await user.click(
      screen.getByRole('button', { name: 'Original price ¥ 0.29' })
    )
    expect(amount).toHaveValue('0.29')
  })

  it('warns in the summary while the amount differs from the plan price', async () => {
    const user = userEvent.setup()
    renderPage()
    await selectUser(user)
    await selectPlan(user)
    expect(
      screen.queryByText(
        'This is a custom-price order. The amount due differs from the plan price; make sure you are authorized.'
      )
    ).toBeNull()
    const amount = screen.getByLabelText('Amount (CNY yuan)')
    await user.clear(amount)
    await user.type(amount, '150.00')
    expect(
      await screen.findByText(
        'This is a custom-price order. The amount due differs from the plan price; make sure you are authorized.'
      )
    ).toBeVisible()
    expect(screen.getByText('Custom price 150.00')).toBeVisible()
  })

  it('summarizes the current selection in the order summary sidebar', async () => {
    const user = userEvent.setup()
    renderPage()
    await selectUser(user)
    await selectPlan(user)
    const summary = screen
      .getByText('Order summary')
      .closest('[data-slot=card]')
    expect(summary).toBeTruthy()
    expect(summary).toHaveTextContent('alice (Alice) #42')
    expect(summary).toHaveTextContent('Basic plan')
    expect(summary).toHaveTextContent('basic')
    expect(summary).toHaveTextContent('¥ 0.29')
    expect(summary).toHaveTextContent('Alipay')
    expect(summary).toHaveTextContent('0.29')
  })

  it('submits the clicked payment method', async () => {
    const user = userEvent.setup()
    renderPage()
    await selectUser(user)
    await selectPlan(user)
    await user.click(screen.getByRole('button', { name: 'WeChat Pay' }))
    await user.click(
      screen.getByRole('button', { name: 'Create order and pay' })
    )
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    const payload = vi.mocked(api.post).mock.calls[0][1] as Record<
      string,
      unknown
    >
    expect(payload).toMatchObject({ payment_method: 'wxpay' })
  })

  it('disables the submit button while the order request is pending', async () => {
    const user = userEvent.setup()
    let resolvePost: (value: unknown) => void = () => {}
    vi.mocked(api.post).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePost = resolve
        }) as unknown as ReturnType<typeof api.post>
    )
    renderPage()
    await selectUser(user)
    await selectPlan(user)
    const submitButton = screen.getByRole('button', {
      name: 'Create order and pay',
    })
    await user.click(submitButton)
    await waitFor(() => expect(submitButton).toBeDisabled())
    resolvePost({
      data: {
        success: true,
        data: {
          trade_no: 'T1',
          status: 'paid',
        },
      },
    })
    await waitFor(() => expect(submitButton).toBeEnabled())
  })
})

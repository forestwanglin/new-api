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
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { MySubscription } from '..'

vi.mock('@/components/layout', () => ({
  SectionPageLayout: Object.assign(
    ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
    {
      Title: ({ children }: { children: React.ReactNode }) => (
        <h1>{children}</h1>
      ),
      Description: ({ children }: { children: React.ReactNode }) => (
        <p>{children}</p>
      ),
      Actions: ({ children }: { children: React.ReactNode }) => (
        <nav>{children}</nav>
      ),
      Content: ({ children }: { children: React.ReactNode }) => (
        <div>{children}</div>
      ),
    }
  ),
}))
const active = {
  id: '9007199254740993',
  plan_id: '42',
  plan_title: 'Archived purchased plan',
  status: 'active',
  priority: 9,
  billing_cycle: 'month',
  remaining_duration_ms: '2592000000',
  purchased_at: '1794614400000',
  first_activated_at: '1794614400000',
  active_since_at: '1794614400000',
  active_until_at: '1797206437000',
  ended_at: null,
}
const self = {
  active_subscription_id: active.id,
  observed_at: '1794614400000',
  items: [
    active,
    {
      ...active,
      id: '2',
      plan_title: 'Paused purchased plan',
      status: 'paused',
      priority: 2,
      remaining_duration_ms: '86400000',
      active_since_at: null,
      active_until_at: null,
    },
  ],
}
afterEach(() => useAuthStore.getState().auth.reset())

function badgeTone(className: string) {
  if (className.includes('text-success')) return 'success'
  if (className.includes('text-yellow-700')) return 'yellow'
  if (className.includes('text-destructive')) return 'destructive'
  return 'neutral'
}

function badgeTones(badges: NodeListOf<Element>) {
  return [...badges].map((badge) => ({
    label: badge.textContent,
    tone: badgeTone(badge.className),
  }))
}

async function renderPage() {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'buyer', role: 1 })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createRouter({
    routeTree: createRootRoute({ component: MySubscription }),
    history: createMemoryHistory({ initialEntries: ['/my-subscription'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
it('shows purchased snapshot identity and exact backend expiry, preserving the personal entitlement schedule', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: self },
  })
  await renderPage()
  // Stat cards: current plan, service expiry, billing cycle, auto renewal.
  await waitFor(() => {
    expect(
      document.querySelector('.subscription-stats')?.textContent
    ).toContain(active.plan_title)
  })
  const stats = document.querySelector('.subscription-stats')
  expect(stats).not.toBeNull()
  const statCards = stats?.querySelectorAll('.subscription-stat-card')
  expect(statCards).toHaveLength(4)
  expect(statCards?.[0].textContent).toContain(active.plan_title)
  expect(statCards?.[0].textContent).toContain('Active')
  const expiryTime = statCards?.[1].querySelector('time')
  expect(expiryTime).toHaveAttribute('datetime', '2026-12-14T00:00:37.000Z')
  expect(statCards?.[1].textContent).toContain('30 days')
  expect(statCards?.[2].textContent).toContain('Monthly')
  expect(statCards?.[2].textContent).toContain('Active since')
  expect(statCards?.[3].textContent).toContain('Not available yet')
  // Renewal card.
  const renewalCard = document.querySelector('.subscription-renewal-card')
  expect(renewalCard).not.toBeNull()
  expect(renewalCard?.textContent).toContain(active.plan_title)
  expect(renewalCard?.textContent).toContain('Payment method')
  expect(renewalCard?.textContent).toContain('Activation status')
  // Schedule card.
  expect(
    screen.getByRole('heading', { name: 'Subscription plans' })
  ).toBeVisible()
  expect(screen.getByText('Paused purchased plan')).toBeVisible()
  // The remaining duration appears both in the expiry stat card and the schedule.
  expect(screen.getAllByText('30 days').length).toBeGreaterThan(0)
  // Activation and expiry are separate columns so both timestamps stay readable.
  const headers = [
    ...document.querySelectorAll('.subscription-schedule-card thead th'),
  ].map((header) => header.textContent?.trim())
  expect(headers).toEqual([
    'Subscription plan',
    'Status',
    'Active since',
    'Expires at',
    'Priority',
    'Remaining service',
  ])
  // Status cells are toned per state instead of rendering plain grey text.
  const badges = document.querySelectorAll(
    '.subscription-schedule-card [data-slot="badge"]'
  )
  expect(badgeTones(badges)).toEqual([
    { label: 'Active', tone: 'success' },
    { label: 'Paused', tone: 'yellow' },
  ])
})
it('links both shortcuts to the top subscription tabs and keeps automatic renewal disabled and unchecked', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: self },
  })
  await renderPage()
  expect(
    screen.getByRole('link', { name: 'Subscription orders' })
  ).toHaveAttribute('href', '/subscription?tab=orders')
  expect(
    screen.getByRole('link', { name: 'View subscription plans' })
  ).toHaveAttribute('href', '/subscription?tab=plans')
  expect(
    screen.getByRole('link', { name: 'View renewal offers' })
  ).toHaveAttribute('href', '/subscription?tab=plans')
  const toggle = screen.getByRole('switch', { name: 'Automatic renewal' })
  expect(toggle).toHaveAttribute('aria-disabled', 'true')
  expect(toggle).toHaveAttribute('aria-checked', 'false')
  expect(toggle).toHaveAccessibleDescription(
    'Automatic renewal is not available yet. One-time purchases do not authorize future charges.'
  )
})
it('removes the previous viewer subscription while another viewer request is pending', async () => {
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({ data: { success: true, data: self } })
    .mockImplementation(() => new Promise(() => {}))
  await renderPage()
  await waitFor(() => {
    expect(screen.getAllByText(active.plan_title).length).toBeGreaterThan(0)
  })
  // Sync act: an async act would wait on the never-settling refetch and hang.
  act(() => {
    useAuthStore.getState().auth.setUser({ id: 2, username: 'other', role: 1 })
  })
  await waitFor(() => {
    expect(screen.queryByText(active.plan_title)).not.toBeInTheDocument()
    expect(screen.queryByText('Paused purchased plan')).not.toBeInTheDocument()
  })
})
it('shows no active subscription and no epoch date for an empty account', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: {
        active_subscription_id: null,
        observed_at: '1794614400000',
        items: [],
      },
    },
  })
  await renderPage()
  expect(
    await screen.findByText('No purchased subscriptions yet')
  ).toBeVisible()
  expect(screen.getAllByText('No active subscription').length).toBeGreaterThan(
    0
  )
  expect(document.querySelector('time')).toBeNull()
})
it('renders the schedule pagination below the schedule card', async () => {
  const manyItems = Array.from({ length: 25 }, (_, index) => ({
    id: String(index + 1),
    plan_id: '42',
    plan_title: `Plan ${index + 1}`,
    status: 'active' as const,
    priority: index + 1,
    billing_cycle: 'month',
    remaining_duration_ms: '2592000000',
    purchased_at: '1794614400000',
    first_activated_at: '1794614400000',
    active_since_at: '1794614400000',
    active_until_at: '1796246400000',
    ended_at: null,
  }))
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: { ...self, items: manyItems } },
  })
  await renderPage()
  // The pagination must sit inside the schedule card, below the table.
  await waitFor(
    () => {
      const heading = screen.getByRole('heading', {
        name: 'Subscription plans',
      })
      const card = heading.closest('.subscription-schedule-card')
      expect(card).not.toBeNull()
      expect(
        within(card as HTMLElement).getByRole('button', {
          name: 'Go to next page',
        })
      ).toBeVisible()
    },
    { timeout: 5000 }
  )
  const pagination = document.querySelector('.sub-schedule-pagination')
  expect(pagination).not.toBeNull()
  expect(pagination?.querySelector("[data-slot='table-container']")).toBeNull()
})

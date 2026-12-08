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
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { PersonalProfile } from '../index'

const profile = {
  id: 1,
  username: 'alice',
  display_name: 'Alice',
  role: 1,
  setting: JSON.stringify({
    notify_type: 'email',
    notification_email: 'alice@example.com',
  }),
}

beforeEach(() => {
  useAuthStore.getState().auth.setUser(profile)
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    let data: unknown = profile
    if (url.endsWith('/status')) {
      data = {
        bound: true,
        phone_masked: '138****8000',
        verification_required: false,
      }
    } else if (url.endsWith('/points/wallet/self')) {
      data = {
        balances: [
          {
            point_type_id: '101',
            code: 'GENERAL',
            name: 'General',
            available_points: '500',
            frozen_points: '0',
          },
        ],
        pending_gpt_points: null,
        pending_invitation_rewards: [],
        source_summaries: [],
      }
    }
    return { data: { success: true, data } }
  })
})
afterEach(() => {
  cleanup()
  useAuthStore.getState().auth.reset('idle')
  vi.restoreAllMocks()
  void i18next.changeLanguage('en')
})

function renderProfile() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <PersonalProfile />
    </QueryClientProvider>
  )
}

it('defaults to the basic information tab and keeps its content', async () => {
  renderProfile()
  expect(await screen.findByLabelText('Nickname')).toHaveValue('Alice')
  expect(screen.getByRole('tab', { name: 'Basic Information' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  expect(screen.getByRole('tab', { name: 'Notification Settings' })).toHaveAttribute(
    'aria-selected',
    'false'
  )
})

it('saves webhook notification settings from the notification tab', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const user = userEvent.setup()
  renderProfile()
  await screen.findByLabelText('Nickname')

  await user.click(screen.getByRole('tab', { name: 'Notification Settings' }))
  expect(await screen.findByLabelText('Notification Method')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Webhook' }))
  const webhookUrl = await screen.findByLabelText('Webhook URL')
  await user.clear(webhookUrl)
  await user.type(webhookUrl, 'https://example.com/notify')

  await user.click(screen.getByRole('button', { name: 'Save Settings' }))
  await waitFor(() => expect(put).toHaveBeenCalledWith('/api/user/setting', expect.anything()))
  const body = structuredClone(put.mock.calls[0][1])
  expect(body).toMatchObject({
    notify_type: 'webhook',
    webhook_url: 'https://example.com/notify',
  })
})

it('shows the low balance reminder threshold for regular users', async () => {
  renderProfile()
  await screen.findByLabelText('Nickname')
  const user = userEvent.setup()
  await user.click(screen.getByRole('tab', { name: 'Notification Settings' }))
  expect(
    await screen.findByRole('switch', { name: /Low balance reminder/i })
  ).toBeInTheDocument()
  expect(screen.getByLabelText(/Reminder threshold/)).toBeInTheDocument()
  // Channel test rule notifications are opt-in for every user.
  expect(
    screen.getByRole('switch', { name: /Channel test rule notifications/i })
  ).toBeInTheDocument()
  // Channel notifications are admin-only.
  expect(
    screen.queryByRole('switch', { name: /Channel notifications/i })
  ).not.toBeInTheDocument()
})

it('saves the channel test rule notification opt-in', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const user = userEvent.setup()
  renderProfile()
  await screen.findByLabelText('Nickname')
  await user.click(screen.getByRole('tab', { name: 'Notification Settings' }))
  const toggle = await screen.findByRole('switch', {
    name: /Channel test rule notifications/i,
  })
  await user.click(toggle)
  await user.click(screen.getByRole('button', { name: 'Save Settings' }))
  await waitFor(() => expect(put).toHaveBeenCalledWith('/api/user/setting', expect.anything()))
  const body = structuredClone(
    put.mock.calls[0][1]
  ) as Record<string, unknown>
  expect(body.channel_test_rule_notify_enabled).toBe(true)
})

it('the points reminder master switch defaults on, collapses via the title and hides thresholds when off', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const user = userEvent.setup()
  renderProfile()
  await screen.findByLabelText('Nickname')
  await user.click(screen.getByRole('tab', { name: 'Notification Settings' }))

  const title = await screen.findByRole('button', {
    name: /Low points reminder/,
  })
  expect(
    screen.getByRole('switch', { name: /Low points reminder/ })
  ).toBeChecked()
  expect(title).toHaveAttribute('aria-expanded', 'true')
  await waitFor(() =>
    expect(
      screen.getByRole('spinbutton', { name: 'General' })
    ).toBeInTheDocument()
  )

  // 点击标题折叠/展开按类型阈值配置。
  await user.click(title)
  expect(title).toHaveAttribute('aria-expanded', 'false')
  expect(
    screen.queryByRole('spinbutton', { name: 'General' })
  ).not.toBeInTheDocument()
  await user.click(title)
  expect(
    screen.getByRole('spinbutton', { name: 'General' })
  ).toBeInTheDocument()

  // 总开关关闭时隐藏配置区并保存开关。
  await user.click(
    screen.getByRole('switch', { name: /Low points reminder/ })
  )
  expect(
    screen.queryByRole('spinbutton', { name: 'General' })
  ).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Save Settings' }))
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('/api/user/setting', expect.anything())
  )
  const body = structuredClone(
    put.mock.calls[0][1]
  ) as Record<string, unknown>
  expect(body.point_warning_enabled).toBe(false)
})
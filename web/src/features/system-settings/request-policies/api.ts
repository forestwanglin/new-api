import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

export type PolicyConfig = {
  options: Record<string, string>
}
export type PolicyDecision = { action: string; reason: string; source: string }
export type PolicyEvent = {
  attempt: number
  channel_id?: number
  group?: string
  rule?: string
  status?: number
  error_code?: string
  error_source?: string
  elapsed_ms: number
  decision: PolicyDecision
  health?: string
}
type Response<T> = { success: boolean; message?: string; data: T }
export async function getPolicyConfig() {
  const response = await api.get<Response<PolicyConfig>>(
    '/api/option/request_policy'
  )
  return requireServerSuccess(response.data).data
}
export async function savePolicyConfig(options: Record<string, string>) {
  const response = await api.patch<Response<PolicyConfig>>(
    '/api/option/request_policy',
    { options }
  )
  return requireServerSuccess(response.data).data
}

// Channel test rule management API
export type ChannelTestRule = {
  id: number
  name: string
  channel_ids: number[]
  tags: string[]
  groups: string[]
  exclude_ids: number[]
  enabled: boolean
  interval_minutes: number
  notify_on: string
  notify_user_ids: number[]
  test_model?: string
  endpoint_type?: string
  priority: number
  created_at: number
  updated_at: number
}

export async function getChannelTestRules() {
  const response = await api.get<Response<ChannelTestRule[]>>(
    '/api/channel/test_rule'
  )
  return requireServerSuccess(response.data).data
}

export async function getChannelTestRule(id: number) {
  const response = await api.get<Response<ChannelTestRule>>(
    `/api/channel/test_rule/${id}`
  )
  return requireServerSuccess(response.data).data
}

export async function createChannelTestRule(rule: Omit<ChannelTestRule, 'id' | 'created_at' | 'updated_at'>) {
  const response = await api.post<Response<ChannelTestRule>>(
    '/api/channel/test_rule',
    rule
  )
  return requireServerSuccess(response.data).data
}

export async function updateChannelTestRule(id: number, rule: Partial<ChannelTestRule>) {
  const response = await api.put<Response<ChannelTestRule>>(
    `/api/channel/test_rule/${id}`,
    rule
  )
  return requireServerSuccess(response.data).data
}

export async function deleteChannelTestRule(id: number) {
  const response = await api.delete<Response<void>>(
    `/api/channel/test_rule/${id}`
  )
  return requireServerSuccess(response.data)
}

export async function testChannelRule(rule: { channel_ids: number[] }) {
  const response = await api.post<Response<{
    task_id: string
    status: string
    created: boolean
  }>>(
    '/api/channel/test_rule/test',
    rule
  )
  return requireServerSuccess(response.data).data
}

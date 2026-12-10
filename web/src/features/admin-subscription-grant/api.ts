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
import { z } from 'zod'

import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

export interface AdminSubscriptionOrderInput {
  plan_id: string
  plan_version: string
  payment_method: string
  request_id: string
  user_id: string
  // Yuan string with at most two decimals; omitted means the plan price.
  amount?: string
}

export type AdminSubscriptionOrderResult =
  | { trade_no: string; url: string; params: Record<string, string> }
  | { trade_no: string; status: string }

const resultSchema = z.union([
  z.object({
    trade_no: z.string().min(1),
    url: z
      .url()
      .refine((value) => ['https:', 'http:'].includes(new URL(value).protocol)),
    params: z.record(z.string(), z.string()),
  }),
  z.object({ trade_no: z.string().min(1), status: z.string() }),
])

// Root-only endpoint; a request-key replay of a settled order returns its
// status instead of a fresh payment intent.
export async function createAdminSubscriptionOrder(
  input: AdminSubscriptionOrderInput
): Promise<AdminSubscriptionOrderResult> {
  const response = await api.post(
    '/api/custom_subscription/admin/orders',
    input
  )
  return resultSchema.parse(requireServerSuccess(response.data).data)
}

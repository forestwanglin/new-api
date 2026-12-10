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
import { createFileRoute, redirect } from '@tanstack/react-router'

import { AdminSubscriptionGrant } from '@/features/admin-subscription-grant'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

export const Route = createFileRoute(
  '/_authenticated/admin-subscription-grant/'
)({
  beforeLoad: () => {
    const user = useAuthStore.getState().auth.user
    // Root-only surface: ordinary administrators must not reach it.
    if (!user || user.role < ROLE.SUPER_ADMIN) throw redirect({ to: '/403' })
  },
  component: AdminSubscriptionGrant,
})

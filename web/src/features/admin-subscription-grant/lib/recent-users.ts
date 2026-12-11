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
import type { User } from '@/features/users/types'

// Recently granted users are a convenience shortcut for repeat grants, so
// only the fields the grant page needs are persisted, capped and best-effort.
export type RecentUser = Pick<User, 'id' | 'username' | 'display_name'>

const STORAGE_KEY = 'admin-subscription-grant:recent-users'
const MAX_RECENT_USERS = 5

function isRecentUser(entry: unknown): entry is RecentUser {
  if (typeof entry !== 'object' || entry === null) return false
  const candidate = entry as Partial<RecentUser>
  return (
    typeof candidate.id === 'number' &&
    typeof candidate.username === 'string' &&
    typeof candidate.display_name === 'string'
  )
}

export function loadRecentUsers(): RecentUser[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw == null) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isRecentUser).slice(0, MAX_RECENT_USERS)
  } catch {
    return []
  }
}

export function pushRecentUser(user: RecentUser): RecentUser[] {
  const entry: RecentUser = {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
  }
  const next = [
    entry,
    ...loadRecentUsers().filter((recent) => recent.id !== entry.id),
  ].slice(0, MAX_RECENT_USERS)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Private mode or quota errors must not break the grant flow.
    }
  }
  return next
}
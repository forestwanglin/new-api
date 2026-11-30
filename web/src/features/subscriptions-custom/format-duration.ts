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
import { formatNumber } from '@/lib/format'

export function formatRemainingDuration(
  durationMs: string,
  locale: Parameters<typeof formatNumber>[1],
  t: (key: string) => string
) {
  const totalMinutes = BigInt(durationMs) / 60000n
  const days = totalMinutes / 1440n
  const hours = (totalMinutes % 1440n) / 60n
  const minutes = totalMinutes % 60n
  const parts = [
    days > 0n && `${formatNumber(days, locale)} ${t('days')}`,
    hours > 0n && `${formatNumber(hours, locale)} ${t('hours')}`,
    minutes > 0n && `${formatNumber(minutes, locale)} ${t('minutes')}`,
  ].filter(Boolean)

  return parts.length > 0 ? parts.join(' ') : `0 ${t('minutes')}`
}

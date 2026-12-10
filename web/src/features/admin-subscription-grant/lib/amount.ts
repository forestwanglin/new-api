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
// Money stays as decimal strings end to end (backend regex ^[0-9]+(\.[0-9]{1,2})?$);
// conversion to minor units uses BigInt so no float rounding can occur.
const MONEY_PATTERN = /^[0-9]+(\.[0-9]{1,2})?$/
// 1,000,000.00 yuan in minor units; the backend rejects anything above this.
const MAX_AMOUNT_MINOR = 100_000_000n

export type AmountValidation = { valid: true; minor: bigint } | { valid: false }

export function validateAmountYuan(value: string): AmountValidation {
  if (!MONEY_PATTERN.test(value)) return { valid: false }
  const [yuan, fraction = ''] = value.split('.')
  const minor = BigInt(yuan) * 100n + BigInt(fraction.padEnd(2, '0'))
  if (minor <= 0n || minor > MAX_AMOUNT_MINOR) return { valid: false }
  return { valid: true, minor }
}

// Render a minor-unit decimal string as yuan with exactly two fraction digits,
// e.g. '29' -> '0.29'. Used to prefill the amount input from the plan price.
export function minorToYuanString(minor: string): string {
  const value = BigInt(minor)
  return `${value / 100n}.${(value % 100n).toString().padStart(2, '0')}`
}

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
import { describe, expect, it } from 'vitest'

import { minorToYuanString, validateAmountYuan } from '../lib/amount'

describe('admin grant amount validation', () => {
  it('accepts one and two decimal yuan amounts', () => {
    expect(validateAmountYuan('0.01')).toEqual({ valid: true, minor: 1n })
    expect(validateAmountYuan('1')).toEqual({ valid: true, minor: 100n })
    expect(validateAmountYuan('12.5')).toEqual({ valid: true, minor: 1250n })
    expect(validateAmountYuan('1000000.00')).toEqual({
      valid: true,
      minor: 100_000_000n,
    })
  })

  it('rejects malformed, non-positive and overflowing amounts', () => {
    for (const value of [
      '',
      '-1',
      '0',
      '0.00',
      '1.005',
      '1.234',
      'abc',
      '1e3',
      '1000000.01',
      '99999999.99',
    ]) {
      expect(validateAmountYuan(value), value).toEqual({ valid: false })
    }
  })

  it('renders minor units as exact two-decimal yuan strings', () => {
    expect(minorToYuanString('29')).toBe('0.29')
    expect(minorToYuanString('100')).toBe('1.00')
    expect(minorToYuanString('100000000')).toBe('1000000.00')
    expect(minorToYuanString('9007199254740993')).toBe('90071992547409.93')
  })
})

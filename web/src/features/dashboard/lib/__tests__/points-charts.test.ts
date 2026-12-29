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
import { describe, expect, test } from 'vitest'

import type { PointsDistributionItem } from '@/features/dashboard/types'

import { processPointsDistributionData } from '../charts'

const ts = (s: string) => new Date(s).getTime() / 1000

describe('processPointsDistributionData', () => {
  test('hour granularity keeps hourly buckets in order and sums models', () => {
    const data: PointsDistributionItem[] = [
      { model_name: 'model-a', bucket: ts('2025-12-31T21:00:00'), points: 20 },
      { model_name: 'model-a', bucket: ts('2025-12-31T20:00:00'), points: 10 },
      { model_name: 'model-b', bucket: ts('2025-12-31T20:00:00'), points: 5 },
      { model_name: 'model-a', bucket: ts('2025-12-31T20:00:00'), points: 3 },
    ]
    const result = processPointsDistributionData(data, 'hour')

    const values = result.spec_line.data[0].values as Array<{
      Time: string
      Model: string
      rawPoints: number
      Usage: number
      TimeSum: number
    }>
    // Padded to 7 points ending at the last bucket (21:00); one row per model.
    expect([...new Set(values.map((row) => row.Time))]).toEqual([
      '12-31 15:00',
      '12-31 16:00',
      '12-31 17:00',
      '12-31 18:00',
      '12-31 19:00',
      '12-31 20:00',
      '12-31 21:00',
    ])
    const at20 = values.filter((row) => row.Time === '12-31 20:00')
    expect(at20).toEqual([
      { Time: '12-31 20:00', Model: 'model-a', rawPoints: 13, Usage: 13, TimeSum: 18 },
      { Time: '12-31 20:00', Model: 'model-b', rawPoints: 5, Usage: 5, TimeSum: 18 },
    ])
    expect(result.totalPointsDisplay).toBe('38')
  })

  test('day granularity aggregates hourly buckets into days', () => {
    const data: PointsDistributionItem[] = [
      { model_name: 'model-a', bucket: ts('2025-12-27T10:00:00'), points: 100 },
      { model_name: 'model-a', bucket: ts('2025-12-27T22:00:00'), points: 50 },
      { model_name: 'model-b', bucket: ts('2025-12-28T09:00:00'), points: 200 },
    ]
    const result = processPointsDistributionData(data, 'day')
    const values = result.spec_line.data[0].values as Array<{
      Time: string
      Model: string
      rawPoints: number
    }>
    const day27 = values.filter((row) => row.Time === '12-27')
    expect(day27).toEqual([
      { Time: '12-27', Model: 'model-a', rawPoints: 150, Usage: 150, TimeSum: 150 },
      { Time: '12-27', Model: 'model-b', rawPoints: 0, Usage: 0, TimeSum: 150 },
    ])
    expect(result.totalPointsDisplay).toBe('350')
  })

  test('week granularity aggregates into week ranges', () => {
    const data: PointsDistributionItem[] = [
      { model_name: 'model-a', bucket: ts('2025-11-29T12:00:00'), points: 10 },
      { model_name: 'model-a', bucket: ts('2025-11-29T13:00:00'), points: 20 },
      { model_name: 'model-a', bucket: ts('2025-12-06T12:00:00'), points: 30 },
    ]
    const result = processPointsDistributionData(data, 'week')
    const values = result.spec_line.data[0].values as Array<{
      Time: string
      Model: string
      rawPoints: number
    }>
    expect(
      values.find((row) => row.Time === '11-29 - 12-05' && row.Model === 'model-a')
    ).toMatchObject({ rawPoints: 30, Usage: 30 })
    expect(result.totalPointsDisplay).toBe('60')
  })

  test('area spec aggregates overflow models into Other', () => {
    const data: PointsDistributionItem[] = Array.from({ length: 16 }, (_, i) => ({
      model_name: `model-${String(i).padStart(2, '0')}`,
      bucket: ts('2025-12-31T20:00:00'),
      points: 100 - i,
    }))
    const result = processPointsDistributionData(data, 'hour')
    const values = result.spec_area.data[0].values as Array<{
      Time: string
      Model: string
      rawPoints: number
    }>
    const models = values.map((row) => row.Model)
    expect(models).toContain('Other')
    expect(models).not.toContain('model-15')
    expect(
      values.find(
        (row) => row.Model === 'Other' && row.Time === '12-31 20:00'
      )?.rawPoints
    ).toBe(85)
    expect(result.totalPointsDisplay).toBe('1,480')
  })

  test('tooltip mark content formats points as integers with suffix', () => {
    const data: PointsDistributionItem[] = [
      { model_name: 'model-a', bucket: ts('2025-12-31T20:00:00'), points: 1234 },
    ]
    const result = processPointsDistributionData(data, 'hour')
    const markContent = result.spec_line.tooltip.mark.content as Array<{
      value: (datum: Record<string, unknown>) => string
    }>
    expect(markContent[0].value({ Model: 'model-a', rawPoints: 1234 })).toBe(
      '1,234 points'
    )
  })

  test('empty data returns empty specs and zero total without currency', () => {
    const result = processPointsDistributionData([], 'day')
    expect(result.spec_line.data[0].values).toEqual([])
    expect(result.spec_area.data[0].values).toEqual([])
    expect(result.totalPointsDisplay).toBe('0')
  })
})

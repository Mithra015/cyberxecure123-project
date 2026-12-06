import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  formatCompact,
  formatConfidence,
  formatNumber,
  parseDate,
  titleCase,
  truncate,
} from '../lib/utils'

describe('date parsing', () => {
  it('treats naive backend timestamps as UTC', () => {
    const date = parseDate('2026-01-02T03:04:05')
    expect(date?.toISOString()).toBe('2026-01-02T03:04:05.000Z')
  })

  it('preserves explicit timezone offsets', () => {
    const date = parseDate('2026-01-02T03:04:05+02:00')
    expect(date?.toISOString()).toBe('2026-01-02T01:04:05.000Z')
  })

  it('returns null for missing values', () => {
    expect(parseDate(null)).toBeNull()
    expect(parseDate(undefined)).toBeNull()
  })
})

describe('number and byte formatting', () => {
  it('formats bytes across units', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB')
  })

  it('formats counts and compact values', () => {
    expect(formatNumber(1234567)).toMatch(/1,234,567/)
    expect(formatCompact(1500)).toMatch(/1\.5K/i)
    expect(formatNumber(null)).toBe('—')
  })

  it('formats confidence as a percentage', () => {
    expect(formatConfidence(0.87)).toBe('87%')
    expect(formatConfidence(null)).toBe('—')
  })
})

describe('text helpers', () => {
  it('converts snake case to title case', () => {
    expect(titleCase('port_scanning')).toBe('Port Scanning')
    expect(titleCase('dns anomaly')).toBe('Dns Anomaly')
  })

  it('truncates long values', () => {
    expect(truncate('abcdefghij', 4)).toBe('abcd…')
    expect(truncate('abc', 4)).toBe('abc')
  })
})

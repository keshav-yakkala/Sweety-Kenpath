import { isDate } from './calendar.js'

export const slots = [
  'Morning (fasting)',
  'After breakfast',
  'After lunch',
  'After dinner',
] as const
export type Slot = (typeof slots)[number]
export interface ReadingInput {
  date: string
  slot: Slot
  value: number
}
export interface Reading extends ReadingInput {
  id: string
}
export interface User {
  role: 'doctor' | 'patient'
  id: string
  name: string
  email: string
}
export interface Summary {
  from: string
  to: string
  count: number
  highest: number | null
  lowest: number | null
  average: number | null
}
export interface Reports {
  trend: ReadingInput[]
  daily: Summary & { readings: Reading[] }
  monthToDate: Summary
  previousMonth: Summary
}
export const messages = {
  missing: 'Please enter a glucose value.',
  range: 'Value must be between 40 and 600 mg/dl.',
  date: 'Please enter a valid date.',
  future: 'Date cannot be in the future.',
  full: 'You can add only 4 readings per day.',
  slot: 'Please select a valid time slot.',
  duplicate: (slot: Slot) =>
    `You already have ${slot.startsWith('After') ? 'an' : 'a'} ${slot} reading for this date.`,
}

export function isSlot(slot: unknown): slot is Slot {
  return slots.some((option) => option === slot)
}

type Result = { data: ReadingInput } | { field: keyof ReadingInput; error: string }

export function validateReading(input: unknown, today: string): Result {
  const { value, date, slot } = (input ?? {}) as Record<string, unknown>
  if (value == null || (typeof value === 'string' && !value.trim()))
    return { field: 'value', error: messages.missing }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 40 || value > 600)
    return { field: 'value', error: messages.range }
  if (!isDate(date)) return { field: 'date', error: messages.date }
  if (date > today) return { field: 'date', error: messages.future }
  if (!isSlot(slot)) return { field: 'slot', error: messages.slot }
  return { data: { date, slot, value } }
}

export interface ReadingPage {
  readings: Reading[]
  total: number
  page: number
  limit: number
}

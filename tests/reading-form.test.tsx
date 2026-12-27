// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { ReadingDialog, type Editor } from '../client/src/ReadingForm.js'
import { messages, slots } from '../shared/model.js'

const today = '2026-10-15'
const input = { slot: slots[2], date: today, value: 110 }

beforeAll(() => {
  // jsdom has no modal top layer. Native modal behaviour is covered in Playwright.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setup(editor: Editor = { action: 'add', date: today, slot: slots[0] }) {
  const onSaved = vi.fn()
  const close = vi.fn()
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const user = userEvent.setup()
  render(<ReadingDialog editor={editor} today={today} close={close} onSaved={onSaved} />)
  return {
    user,
    fetch,
    close,
    onSaved,
    value: screen.getByLabelText('Glucose value'),
    save: screen.getByRole('button', { name: /save/i }),
  }
}

describe('Reading form', () => {
  it.each([
    ['', messages.missing],
    ['39', messages.range],
    ['601', messages.range],
    ['123.2', messages.range],
    ['1e2', messages.range],
  ])('rejects "%s" before sending', async (raw, expected) => {
    const { value, user, fetch, save } = setup()
    expect(value).toHaveFocus()
    if (raw) await user.type(value, raw)
    await user.click(save)
    expect(screen.getByRole('alert')).toHaveTextContent(expected)
    expect(value).toHaveAttribute('aria-invalid', 'true')
    expect(fetch).not.toHaveBeenCalled()
  })
  it('blocks a future date and keeps the typed value for correction', async () => {
    const { user, fetch, value, save } = setup()
    await user.type(value, '98')
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-16' } })
    expect(screen.getByLabelText('Date')).toHaveValue('2026-10-16')
    await user.click(save)
    expect(screen.getByRole('alert')).toHaveTextContent(messages.future)
    expect(value).toHaveValue('98')
    expect(fetch).not.toHaveBeenCalled()
  })
  it('submits the selected slot as JSON and preserves a conflict for correction', async () => {
    const { user, fetch, value, save, onSaved } = setup()
    fetch
      .mockResolvedValueOnce(
        Response.json({ error: messages.duplicate(input.slot), field: 'slot' }, { status: 409 }),
      )
      .mockResolvedValueOnce(Response.json({ ...input, id: 'test', slot: slots[3] }))
    await user.type(value, '110')
    await user.click(screen.getByLabelText('After lunch'))
    await user.click(save)
    expect(fetch).toHaveBeenCalledWith(
      '/readings',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ date: today, slot: slots[2], value: 110 }),
      }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(messages.duplicate(slots[2]))
    expect(onSaved).not.toHaveBeenCalled()
    await user.click(screen.getByLabelText('After dinner'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(save)
    expect(onSaved).toHaveBeenCalledWith(today, 'Reading added.')
  })
  it('prefills a reading and updates its existing URL', async () => {
    const { user, fetch, value, save, onSaved } = setup({
      action: 'edit',
      reading: { ...input, id: 'demo' },
    })
    expect(value).toHaveValue('110')
    expect(screen.getByLabelText('After lunch')).toBeChecked()
    await user.clear(value)
    await user.type(value, '600')
    fetch.mockResolvedValue(Response.json({ ...input, id: 'demo', value: 600 }))
    await user.click(save)
    expect(fetch).toHaveBeenCalledWith('/readings/demo', expect.objectContaining({ method: 'PUT' }))
    expect(onSaved).toHaveBeenCalledWith(today, 'Reading updated.')
  })
})

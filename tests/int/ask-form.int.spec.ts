import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement, useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AskForm } from '@/components/site/AskForm'

vi.mock('@/components/site/Turnstile', () => ({
  Turnstile: ({ onToken }: { onToken: (token: string) => void }): null => {
    useEffect(() => onToken('test-token'), [onToken])
    return null
  },
}))

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ask form', () => {
  it('associates invalid email errors with the email field without submitting', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(createElement(AskForm, { locale: 'en', siteKey: 'test' }))
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'What is the ruling on this question?' } })
    const email = screen.getByLabelText('Email (optional)')
    fireEvent.change(email, { target: { value: 'not-an-email' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send question' }))
    expect(await screen.findByText('Enter a valid email address.')).toBeTruthy()
    expect(email.getAttribute('aria-invalid')).toBe('true')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('warns the asker to save the private link when the email was not sent', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ track: '/en/ask/track/abcdefghijklmnopqrstuvwx', emailed: false }),
    }))
    render(createElement(AskForm, { locale: 'en', siteKey: 'test' }))
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'What is the ruling on this question?' } })
    fireEvent.change(screen.getByLabelText('Email (optional)'), { target: { value: 'reader@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send question' }))
    expect(await screen.findByText('We could not email the link. Please save it to follow your question.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open' }).getAttribute('href')).toBe('/en/ask/track/abcdefghijklmnopqrstuvwx')
  })

  it('does not show suggestions for an earlier question after the text changes', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ fatwas: [{ number: 1, title: 'Earlier suggestion', question: 'An earlier question' }] }),
    }))
    render(createElement(AskForm, { locale: 'en', siteKey: 'test' }))
    const question = screen.getByLabelText('Your question')
    fireEvent.change(question, { target: { value: 'What is the ruling on this first question?' } })
    await act(async () => { await vi.advanceTimersByTimeAsync(700) })
    expect(screen.getByText('Earlier suggestion')).toBeTruthy()
    fireEvent.change(question, { target: { value: 'What is the ruling on a different question?' } })
    expect(screen.queryByText('Earlier suggestion')).toBeNull()
  })
})

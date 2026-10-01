import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAuthReturnUrl } from './auth-return'

afterEach(() => vi.unstubAllGlobals())

describe('auth return URL', () => {
  it.each([
    ['https://marketing-ai-certification.netlify.app/?next=https://evil.test#/register', 'https://marketing-ai-certification.netlify.app/'],
    ['http://localhost:5173/?code=old#/lesson/1.1', 'http://localhost:5173/'],
    ['http://127.0.0.1:5173/?redirectTo=https://evil.test#/help', 'http://127.0.0.1:5173/'],
    ['https://marketing-ai-certification.netlify.app/academy/index.html?next=//evil.test#https://evil.test', 'https://marketing-ai-certification.netlify.app/academy/index.html'],
    ['http://127.0.0.1:5173/mac/?error=denied#/register', 'http://127.0.0.1:5173/mac/'],
  ])('uses only the active origin/path for %s', (href, expected) => {
    vi.stubGlobal('window', { location: new URL(href), localStorage: { getItem: vi.fn(() => 'https://evil.test') } })
    expect(getAuthReturnUrl()).toBe(expected)
    expect(window.localStorage.getItem).not.toHaveBeenCalled()
  })

  it('takes no caller destination argument', () => {
    vi.stubGlobal('window', { location: new URL('https://app.example.test/mac/?next=//evil.test#/credits') })
    expect(getAuthReturnUrl.length).toBe(0)
    expect(getAuthReturnUrl()).toBe('https://app.example.test/mac/')
  })
})

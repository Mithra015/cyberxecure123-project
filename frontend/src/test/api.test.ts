import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const BACKEND = 'https://cyberxecure-api-mithra015.onrender.com'

function fakeResponse(
  body: string,
  { status = 200, type = 'application/json' } = {},
): {
  ok: boolean
  status: number
  headers: Headers
  json: () => Promise<unknown>
  text: () => Promise<string>
} {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'Content-Type': type }),
    json: async () => JSON.parse(body),
    text: async () => body,
  }
}

const authBody = JSON.stringify({
  access_token: 'token-123',
  token_type: 'bearer',
  expires_in: 3600,
  user: {
    id: 1,
    username: 'admin',
    email: 'admin@cyberxecure.local',
    full_name: 'System Administrator',
    role: 'admin',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    last_login: null,
  },
})

describe('api request routing', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('PROD', true)
    vi.stubEnv('VITE_API_BASE_URL', '')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('uses the site origin when the deployment proxies /api', async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse(authBody))
    vi.stubGlobal('fetch', fetchMock)

    const { api } = await import('../lib/api')
    const result = await api.login('admin', 'CyberGuard#2026')

    expect(result.access_token).toBe('token-123')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/auth/login')
  })

  it('falls back to the backend when the host answers with its SPA HTML', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(fakeResponse('<!doctype html><html></html>', { type: 'text/html' }))
      .mockResolvedValueOnce(fakeResponse(authBody))
    vi.stubGlobal('fetch', fetchMock)

    const { api } = await import('../lib/api')
    const result = await api.login('admin', 'CyberGuard#2026')

    expect(result.access_token).toBe('token-123')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[1][0])).toBe(`${BACKEND}/api/auth/login`)
  })

  it('falls back to the backend when the site origin fails at the network level', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(fakeResponse(authBody))
    vi.stubGlobal('fetch', fetchMock)

    const { api } = await import('../lib/api')
    const result = await api.login('admin', 'CyberGuard#2026')

    expect(result.access_token).toBe('token-123')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('never surfaces a static host HTML error page', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(fakeResponse('<!doctype html><h1>NOT_FOUND</h1>', { status: 404, type: 'text/html' }))
      .mockResolvedValueOnce(fakeResponse('<!doctype html><h1>NOT_FOUND</h1>', { status: 404, type: 'text/html' }))
    vi.stubGlobal('fetch', fetchMock)

    const { api } = await import('../lib/api')

    await expect(api.login('admin', 'nope')).rejects.toThrow(/HTML page instead of an API response/)
    await expect(api.login('admin', 'nope')).rejects.not.toThrow(/NOT_FOUND/)
  })

  it('ignores a configured *.vercel.app API origin', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://cyberxecure.vercel.app')
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse(authBody))
    vi.stubGlobal('fetch', fetchMock)

    const { api } = await import('../lib/api')
    await api.login('admin', 'CyberGuard#2026')

    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/auth/login')
  })
})

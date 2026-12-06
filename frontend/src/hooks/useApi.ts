import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '../lib/utils'

interface UseApiOptions {
  enabled?: boolean
  pollMs?: number
}

interface UseApiResult<T> {
  data: T | null
  error: string | null
  loading: boolean
  refreshing: boolean
  refresh: () => void
  setData: (data: T | null) => void
}

/**
 * Small fetch hook keyed by a serialisable key. Loader identity is not a
 * dependency, so callers can build filters inline while the key controls
 * when a request is re-issued.
 */
export function useApi<T>(
  key: string,
  loader: () => Promise<T>,
  options: UseApiOptions = {},
): UseApiResult<T> {
  const { enabled = true, pollMs } = options
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(enabled)
  const [refreshing, setRefreshing] = useState(false)
  const [nonce, setNonce] = useState(0)
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const hasDataRef = useRef(false)
  hasDataRef.current = data !== null

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }
    let cancelled = false
    const run = async () => {
      if (hasDataRef.current) setRefreshing(true)
      else setLoading(true)
      try {
        const result = await loaderRef.current()
        if (!cancelled) {
          setData(result)
          setError(null)
        }
      } catch (caught) {
        if (!cancelled) setError(errorMessage(caught))
      } finally {
        if (!cancelled) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }
    run()
    let interval: number | undefined
    if (pollMs && pollMs > 0) {
      interval = window.setInterval(run, pollMs)
    }
    return () => {
      cancelled = true
      if (interval) window.clearInterval(interval)
    }
  }, [key, enabled, pollMs, nonce])

  const refresh = useCallback(() => setNonce((value) => value + 1), [])

  return { data, error, loading, refreshing, refresh, setData }
}

export function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timeout)
  }, [value, delay])
  return debounced
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  )
  useEffect(() => {
    const media = window.matchMedia(query)
    const handler = () => setMatches(media.matches)
    handler()
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
  }, [query])
  return matches
}

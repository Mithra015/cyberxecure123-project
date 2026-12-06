import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { SourceFilter } from '../types/api'

export function useSourceFilter(defaultValue: SourceFilter = 'all') {
  const [params, setParams] = useSearchParams()
  const raw = params.get('source')
  const source: SourceFilter =
    raw === 'live' || raw === 'simulation' || raw === 'all' ? raw : defaultValue

  const setSource = useCallback(
    (next: SourceFilter) => {
      setParams(
        (current) => {
          const updated = new URLSearchParams(current)
          if (next === 'all') updated.delete('source')
          else updated.set('source', next)
          return updated
        },
        { replace: true },
      )
    },
    [setParams],
  )

  return { source, setSource }
}

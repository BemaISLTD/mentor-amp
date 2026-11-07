import { useCallback, useEffect, useState } from 'react'
import { useApi } from './ApiProvider'

export type ApiQueryState<T> = {
  data: T | null
  error: Error | null
  loading: boolean
  refetch: () => void
}

type PollInterval<T> = number | ((data: T | null) => number)

export function useApiQuery<T>(path: string | null, pollIntervalMs: PollInterval<T> = 0): ApiQueryState<T> {
  const { request } = useApi()
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [loading, setLoading] = useState(Boolean(path))
  const [revision, setRevision] = useState(0)
  const refetch = useCallback(() => setRevision(value => value + 1), [])

  useEffect(() => {
    if (!path) {
      setData(null)
      setError(null)
      setLoading(false)
      return
    }
    const controller = new AbortController()
    let pollTimer: number | undefined
    let disposed = false
    setLoading(current => current || data === null)
    setError(null)
    const scheduleNextPoll = () => {
      const interval = typeof pollIntervalMs === 'function' ? pollIntervalMs(data) : pollIntervalMs
      if (interval > 0) pollTimer = window.setTimeout(load, interval)
    }
    const load = async () => {
      try {
        const next = await request<T>(path, { signal: controller.signal })
        if (disposed) return
        setData(next)
        setError(null)
        const interval = typeof pollIntervalMs === 'function' ? pollIntervalMs(next) : pollIntervalMs
        if (interval > 0) pollTimer = window.setTimeout(load, interval)
      } catch (caught) {
        if (disposed || controller.signal.aborted) return
        setError(caught instanceof Error ? caught : new Error('Backend request failed.'))
        scheduleNextPoll()
      } finally {
        if (disposed) return
        setLoading(false)
      }
    }
    void load()
    return () => {
      disposed = true
      controller.abort()
      if (pollTimer !== undefined) window.clearTimeout(pollTimer)
    }
  }, [request, path, pollIntervalMs, revision])

  return { data, error, loading, refetch }
}

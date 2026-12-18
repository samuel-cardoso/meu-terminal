import { useEffect, useState } from 'react'
import { EMPTY_USAGE, type UsageSnapshot } from '@shared/usage'

/** The latest model and plan limits of Claude Code and Codex. */
export function useUsage(): UsageSnapshot {
  const [snapshot, setSnapshot] = useState<UsageSnapshot>(EMPTY_USAGE)
  useEffect(() => {
    let live = true
    const stop = window.meuTerminal.usage.onChanged((next) => {
      live = false
      setSnapshot(next)
    })
    void window.meuTerminal.usage
      .get()
      .then((first) => {
        // A pushed snapshot is newer than the answer to the first ask.
        if (live) setSnapshot(first)
      })
      .catch(() => undefined)
    return stop
  }, [])
  return snapshot
}

/** The current time, moving on every `everyMs`. */
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now())
    }, everyMs)
    return () => {
      clearInterval(timer)
    }
  }, [everyMs])
  return now
}

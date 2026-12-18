import { useEffect, useState } from 'react'
import { NO_UPDATE, type UpdateState } from '@shared/update'

/** Whether a new version is out, downloading or ready to go in place. */
export function useUpdate(): UpdateState {
  const [state, setState] = useState<UpdateState>(NO_UPDATE)
  useEffect(() => {
    let live = true
    const stop = window.meuTerminal.update.onChanged((next) => {
      live = false
      setState(next)
    })
    void window.meuTerminal.update
      .get()
      .then((first) => {
        // A pushed state is newer than the answer to the first ask.
        if (live) setState(first)
      })
      .catch(() => undefined)
    return stop
  }, [])
  return state
}

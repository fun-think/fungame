import { useEffect } from 'react'
import { PHASE, useGame } from './store'

export default function Boot() {
  useEffect(() => {
    if (useGame.getState().phase === PHASE.INIT) {
      useGame.getState().setPhase(PHASE.READY)
    }
  }, [])

  return null
}

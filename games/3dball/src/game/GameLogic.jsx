import { useFrame } from '@react-three/fiber'
import { FALL_Y, playerPosition } from './shared'
import { PHASE, useGame } from './store'

export default function GameLogic() {
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const game = useGame.getState()
    if (game.phase !== PHASE.PLAYING) return

    game.addElapsed(delta)

    if (playerPosition.y < FALL_Y) {
      game.gameOver()
    }
  })

  return null
}

import { useGame } from './store'

export const input = {
  forward: false,
  back: false,
  left: false,
  right: false,
  jumpQueued: false,
  boost: false,
  padX: 0,
  padY: 0,
  padBoost: false,
  padJumpQueued: false,
}

const DIRECTION_KEYS = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
}

export function releaseInput() {
  input.forward = false
  input.back = false
  input.left = false
  input.right = false
  input.jumpQueued = false
  input.boost = false
  input.padX = 0
  input.padY = 0
  input.padBoost = false
  input.padJumpQueued = false
}

function onKeyDown(event) {
  if (event.code === 'Space') {
    event.preventDefault()
    if (!event.repeat) input.jumpQueued = true
    return
  }
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
    input.boost = true
    return
  }
  const direction = DIRECTION_KEYS[event.code]
  if (!direction) return
  event.preventDefault()
  input[direction] = true
  useGame.getState().start()
}

function onKeyUp(event) {
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
    input.boost = false
    return
  }
  const direction = DIRECTION_KEYS[event.code]
  if (direction) input[direction] = false
}

let padJumpPrevious = false
let pollId = 0

function pollGamepad() {
  pollId = requestAnimationFrame(pollGamepad)
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return

  let pad = null
  for (const candidate of Array.from(navigator.getGamepads())) {
    if (candidate && candidate.connected) {
      pad = candidate
      break
    }
  }

  if (!pad) {
    input.padX = 0
    input.padY = 0
    input.padBoost = false
    padJumpPrevious = false
    return
  }

  const deadzone = 0.2
  const axisX = pad.axes[0] || 0
  const axisY = pad.axes[1] || 0
  input.padX = Math.abs(axisX) > deadzone ? axisX : 0
  input.padY = Math.abs(axisY) > deadzone ? axisY : 0

  const buttons = pad.buttons
  if (buttons[12] && buttons[12].pressed) input.padY = -1
  if (buttons[13] && buttons[13].pressed) input.padY = 1
  if (buttons[14] && buttons[14].pressed) input.padX = -1
  if (buttons[15] && buttons[15].pressed) input.padX = 1

  const jump = !!(buttons[0] && buttons[0].pressed)
  if (jump && !padJumpPrevious) input.padJumpQueued = true
  padJumpPrevious = jump

  const trigger = buttons[7]
  const bumper = buttons[5]
  input.padBoost =
    !!((trigger && (trigger.pressed || trigger.value > 0.2)) || (bumper && bumper.pressed))

  if (input.padX !== 0 || input.padY !== 0 || jump) useGame.getState().start()
}

export function bindInput() {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', releaseInput)
  pollId = requestAnimationFrame(pollGamepad)
  return () => {
    cancelAnimationFrame(pollId)
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', releaseInput)
  }
}

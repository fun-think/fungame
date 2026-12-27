import ReactDOM from 'react-dom/client'
import { installTouchControls } from '@fungame/game-sdk'
import App from './App'
import './styles.css'
import './fungame'

// 触屏设备：左侧摇杆滚动，右侧跳跃 / 加速
installTouchControls({
  joystick: { keys: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' } },
  buttons: [
    { label: '加速', key: 'ShiftLeft', primary: true },
    { label: '跳跃', key: 'Space', size: 'lg', primary: true },
  ],
  hint: '左侧摇杆滚动 · 右侧跳跃 / 加速',
})

ReactDOM.createRoot(document.getElementById('root')).render(<App />)

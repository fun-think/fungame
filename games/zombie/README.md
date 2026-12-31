# 植物守卫战 · 3D 草坪塔防（zombie）

一款用 **React Three Fiber** 写的 3D 草坪塔防：在院子里的 9×5 草坪上摆放盆栽植物生产阳光、架设炮塔射击，别让从天而降的僵尸越过草坪闯进房子。每行各有一台割草机兜底，共 4 个关卡、8 波僵尸、9 种敌人（爬行怪、游荡僵尸、蛮斗僵尸、巫师僵尸、疾行僵尸、工兵僵尸、巨力僵尸、铁甲僵尸、巨兽僵尸）与 9 种植物 / 6 种炮塔。

## 操作

| 操作 | 键鼠 | 触屏 |
| --- | --- | --- |
| 选择卡片 | 点击卡槽或 `1`-`9`（仅本关已解锁卡） | 点按卡槽 |
| 放置植物 / 炮塔 | 点击草坪格子 | 点按草坪格子 |
| 收集阳光 | 点击从天而降或植物产出的阳光 | 点按阳光 |
| 暂停 / 继续 | `Space` | 顶栏「暂停 / 继续」 |
| 取消选卡 | `Esc` | 再次点按已选卡片 |

## 画面与音频

- **场景**（`src/game/`）：`Lawn` / `Scenery` 草坪、房屋、栅栏与院落布景；`Plants` 与 `Model` 以 `normalizeModel` 归一化 GLB 盆栽、炮塔、割草机与子弹（含炮管朝 +X、模型正面的统一朝向修正）；`Effects` 负责爆炸、烟雾与阳光；`Zombies` 以 `SkeletonUtils.clone` 克隆带骨骼的僵尸 GLB 并驱动 `walk / attack` 动画。
- **僵尸模型**（`public/models/zombies/*.glb`，9 个）：由 `.comfy-work/zombie/build_zombies.py` 在 Blender 中程序化建模 —— 每个身体部件是独立刚性蒙皮（单骨骼权重 1.0）、顶点色上色，统一身高 1.0、脚底 y=0、正面朝 glTF +Z；导出 `walk / attack / idle / death` 四段动画，彻底避免旧模型的蒙皮错位与部件缺失。
- **背景音乐**：ComfyUI ACE-Step 1.5 生成 3 首循环 BGM（`bgm_menu` 菜单曲、`bgm_battle` 战斗曲、`bgm_boss` 最后一波首领曲），随游戏状态自动切换并淡入淡出，暂停时压低音量。
- **音效**：23 个离线合成 mp3（`gen_sfx.py` 合成 WAV → ComfyUI `SaveAudioMP3`）—— 选卡 / 放置 / 阳光 / 各类炮塔开火 / 命中与金属命中 / 爆炸 / 僵尸低吼 / 落地 / 啃咬 / 植物被毁 / 割草机 / 波次号角 / 胜利 / 失败；`src/game/audio.ts` 统一管理 WebAudio 解锁、同名音效节流、静音（响应宿主 `setMute`）与失败上报。

## 目录

```
src/
  App.tsx                 音频解锁、BGM 场景切换、键盘快捷键、Canvas 与 HUD
  fungame.ts              接入趣游盒子宿主（state / score / extra / 云存档进度 / setMute）
  game/
    config.ts             植物、炮塔、僵尸、波次与关卡数据
    Game.tsx              波次生成、植物开火、弹道、僵尸碰撞 / 啃咬、割草机、阳光；?debug=1 暴露 window.__zombie
    store.ts              zustand 游戏状态与操作（放置 / 收集 / 胜负等音效触发）
    audio.ts              AudioManager（SFX / BGM / 场景增益 / duck / 静音）
    Zombies.tsx Plants.tsx Effects.tsx Lawn.tsx Scenery.tsx Model.tsx preload.ts
  ui/Hud.tsx              HUD、卡槽、菜单与结算面板
public/
  models/zombies/         9 个僵尸 GLB（带骨骼动画）
  models/turrets|bullets|props/  炮塔、子弹与道具 GLB
  plants/ houses/         盆栽与房屋 GLTF 素材
  audio/                  bgm_menu / bgm_battle / bgm_boss + 23 个音效 mp3
```

## 资产重新生成

脚本位于 `.comfy-work/zombie/`（本地开发目录，不入库）：

```bash
# Blender 重新生成 9 个僵尸模型（Rig + 顶点色 + 4 段动画 → public/models/zombies/*.glb）
"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --python .comfy-work/zombie/build_zombies.py -- walker crawler titan

node .comfy-work/zombie/gen_audio.mjs      # ACE-Step 1.5：菜单 / 战斗 / 首领 3 首 BGM
python .comfy-work/zombie/gen_sfx.py       # 离线合成 23 个音效 WAV
node .comfy-work/zombie/convert_sfx.mjs    # WAV → MP3 写入 public/audio/
```

## 调试与构建

- `?debug=1` 时控制台可用 `window.__zombie`（`start(level)` / `spawn(type, row, x, state)` / `state()`）与 `window.__zombieAudio()`（音频管理器状态），正常游玩不挂载。
- `pnpm --filter @fungame/game-zombie typecheck`、`pnpm build:game zombie`。

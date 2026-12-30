# 楚河汉界 · 3D 中国象棋（xiangqi）

> 一款用 **React Three Fiber** 写的月夜棋轩 3D 中国象棋：紫檀棋案、黄花梨棋盘与 7 种精雕木子，人机三档棋力（初出茅庐 / 棋逢对手 / 国手弈者）或同屏双人，完整象棋规则（蹩马腿、塞象眼、炮架、将帅照面、将死 / 困毙、三次重复与 60 回合无进展判和）。

棋子模型、木纹贴图、月夜山水挂画与音频都由本地 ComfyUI / Python 离线生成（脚本在仓库根目录的 `.comfy-work/`，见下方「资产重新生成」）；棋盘刻线、楚河汉界书法、星位、朱印与棋子正面刻字圆章全部由运行时代码用 Canvas 绘制（文字保持代码原生，不交给图像模型）。

## 操作

| 动作 | 键鼠 | 触屏 |
| --- | --- | --- |
| 选子 / 落子 | 左键点己方棋子，再点金色落点（吃子位为朱红准星） | 轻触棋子与落点 |
| 旋转视角 | 右键拖动（受限轨道） | 单指拖动（受限轨道） |
| 缩放 | 滚轮 | 双指捏合 |
| 悔棋 | `U` 或 `Ctrl+Z` | HUD「悔棋」 |
| 锦囊提示 | `H`（每局 3 次） | HUD「锦囊」 |
| 重置视角 | `C` | HUD 视角按钮 |
| 静音 | `M` | HUD 音量按钮 |
| 暂停 | `Esc` | HUD 暂停按钮 |

## 玩法规则

- **规则引擎**（`game/engine.ts`）：9 列 × 10 行，红方在 y=0（下方）。马走日带蹩马腿、相/象走田带塞象眼且不过河、仕/士与帅/将限九宫、炮吃子必须隔一个炮架、兵/卒过河后可横走且永不后退、将帅不能照面；`getStatus()` 给出当前行动方的合法着法与将军状态，**无合法着法时无论被将（将死）还是未被将（困毙）均判负**（中国象棋规则，与国际象棋逼和不同）。
- **和棋**：同一局面（棋盘排布 + 行动方）出现第 3 次（三次重复），或连续 120 个半回合（60 回合）无吃子且无兵卒移动。
- **中文记谱**：`moveToChinese()` 生成「炮二平五」「马8进7」等记谱，同方同兵种在同一纵线有两枚及以上时用「前 / 中 / 后」区分；桌面端棋谱显示在右侧面板，移动端收进抽屉，逐步记录着法、将军标记与用时。
- **AI**（`game/ai.ts` + `game/ai.worker.ts`）：迭代加深 Alpha-Beta + 静态搜索（吃子延伸）+ 子力位置价值表（`evaluate.ts`），在 Web Worker 中运行，不阻塞渲染。三档难度：
  - **初出茅庐**：一层静态评估 + 随机扰动，约 16% 概率随手；
  - **棋逢对手**：3 层搜索，0.65 s 时间上限；
  - **国手弈者**：最多 5 层迭代加深，1.6 s 时间上限。
  - 玩家执黑时棋盘自动翻转视角，由 AI 先行；思考中（`aiThinking`）禁止操作，暂停 / 悔棋 / 重开会取消当前搜索。
- **锦囊**：每局 3 次，用「棋逢对手」档即时算出一着，棋盘上以金箭 + 光圈标出起止点。
- **悔棋**：双人各退一手；人机模式退回到玩家上一次落子前（连同 AI 应手一起撤销）。
- **战绩**：人机对局的胜 / 负 / 和累计在 `localStorage` 并经宿主存档桥同步；不计分（`scoring.type = "none"`），因此没有结算弹窗与排行榜提交。

## 目录

```
src/
  fungame.ts                接入趣游盒子宿主（menu / playing / paused / over，支持 pause / resume / restart / setMute 指令）
  App.tsx                   Canvas + HUD + 菜单 / 暂停 / 终局 / 确认框 / 棋谱抽屉，全局快捷键
  debug.tsx                 仅 ?debug=1 安装 window.__xiangqi（投影、摆局、渲染统计、音频状态）
  game/
    types.ts                棋盘常量、棋子编码（红正黑负）、价值表、繁体棋子刻字
    engine.ts               走子规则、将军 / 合法性、胜负、中文记谱、局面键
    evaluate.ts             子力位置价值表（黑方纵向镜像）
    ai.ts / ai.worker.ts / aiClient.ts   迭代加深 Alpha-Beta + 静态搜索；Worker 优先，失败退回主线程
    store.ts                zustand 状态机：选子、落子、AI 调度、悔棋、锦囊、暂停、战绩持久化
    audio.ts                音效与 BGM 管理（本地 mp3，场景切换 / 静音 / 宿主同步）
    labels.ts / quality.ts  中文文案与画质分档
  three/
    Scene.tsx               灯光、相机、陈设 / 棋盘 / 棋子 / 提示 / 特效、ACES 色调映射与轻量 Bloom
    CameraRig.tsx           受限轨道相机：默认约 41° 俯视（横屏）/ 60° 俯视（竖屏），右键 / 单指旋转、滚轮 / 双指缩放、C 复位
    Room.tsx                紫檀棋案、朱红织锦桌旗、月夜山水挂轴、纸灯笼、铜香炉、茶盏与浮尘
    Board.tsx               黄花梨棋盘面（木纹贴图 + 代码刻线 / 楚河汉界 / 星位 / 朱印）、紫檀木框、黄铜嵌线与包角
    PieceLayer.tsx          按 store.board 渲染 32 枚棋子：落子抛物线飞行、选中 / 悬停抬起、开局错峰落座
    Markers.tsx             选中光环、合法落点金白圆点、吃子位朱红警示环 + 悬浮准星、上一步起止点标记
    Effects.tsx             锦囊提示箭头、被将警示环、吃子残影与金红火星
    textures.ts             程序化 Canvas 贴图：棋盘刻线 / 书法 / 朱印、棋子刻字圆章、粒子柔光点
    pieceModels.tsx / layout.ts / pieceManifest.json   GLB 加载与棋盘世界坐标（格距 = 1.0）
  components/               StartMenu、GameHud、Overlays（暂停 / 终局 / 确认 / 棋谱）、Icons
  test/                     engine.test.ts（规则 / 记谱 / 局面键）、ai.test.ts（合法性 / 战术 / 自对弈 / 性能预算）、store.test.ts（状态机）
public/
  models/pieces/*.glb       7 种棋子模型 + manifest.json（直径 / 高度 / 刻字圆章半径 / 三角面数）
  tex/                      board_wood.jpg（黄花梨）、rosewood.jpg（紫檀）、silk.jpg（织锦）
  art/backdrop.jpg          月夜山水挂画（挂轴 + 开始菜单背景）
  audio/*.mp3               10 个音效 + 48 秒循环 BGM
```

## 资产重新生成

所有脚本都在 `.comfy-work/`，按顺序执行：

```bash
python xiangqi_concepts.py              # ComfyUI z_image_turbo：7 种棋子的无字概念图、木纹 / 织锦 / 挂画底图
python xiangqi_3d.py                    # ComfyUI Trellis2 图生 3D -> models3d_xiangqi/*.glb
blender -b --python xiangqi_models_post.py   # 归一化尺寸 / 底面中心落点 / 压缩贴图 -> public/models/pieces/ + manifest.json
python xiangqi_assets_post.py           # 木纹 / 织锦镜像无缝化、挂画调色修补 -> public/tex、public/art
python xiangqi_audio.py                 # numpy / scipy 离线合成音效与 BGM，ffmpeg 转 MP3 -> public/audio
```

## 运行与验证

```bash
pnpm --dir games/xiangqi test        # vitest：规则 / AI / 状态机共 33 项测试
pnpm --dir games/xiangqi typecheck   # tsc --noEmit
node scripts/dev-game.mjs xiangqi --port 5189
pnpm build:game xiangqi              # 构建到 apps/client/public/games/xiangqi/
```

调试 / 截图脚本（Playwright + 本机 Edge）在 `.comfy-work/shots/xiangqi-*.mjs`；页面在 `?debug=1` 时暴露 `window.__xiangqi`：`info()`、`getState()`、`store`、`projectSquare(sq, lift)`、`loadPosition(pieces, turn, opts)`、`audioInfo()`。**注意**：在已经运行宿主 `pnpm dev` 时不要再并行启动游戏开发服务器，Vite 8 的命令锁会拒绝第二个同项目 dev 进程（`vite:command-lock`）；此时改用 `pnpm build:game xiangqi` + 宿主静态预览验证。

## 性能与画质

- **画质分档**（`quality.ts`）：桌面 GPU 为 HIGH（HDR Bloom + Vignette、2048 阴影、DPR ≤ 1.75、4× MSAA）；触屏 / 低核数设备为 MID（关闭后处理、1024 阴影、DPR ≤ 1.5，可用 `?post=1` 强制开后处理）；SwiftShader 等软件渲染为 SOFTWARE（0.8 DPR、无阴影、无后处理）。也可用 `?quality=high|mid|software` 强制。
- **实测**（生产构建 `?debug=1`，1280×720 无头 Edge，ANGLE D3D11，AMD RX 6600 XT）：桌面档 **194 draw calls、32.9 万三角面、111 个几何体、52 张贴图，稳定 60 fps**；MID 档 **135 draw calls、31.9 万三角面、110 个几何体、35 张贴图，60 fps**；两种档位均无控制台报错。

## 已知限制

- 32 枚棋子各自独立渲染（未实例化，因 7 种 GLB 的网格与材质不同）加上棋轩陈设，draw call 接近 200、三角面约 33 万，高于 mid 档移动端建议预算（约 150 calls / 30 万面），但在测试机上仍锁定 60 fps。
- 棋子模型贴图来自图生 3D 烘焙，不支持更换棋子皮肤。
- 缺少 60 回合自然限着的「进攻方判定」细则，统一按无吃子、无兵卒移动 120 个半回合判和。

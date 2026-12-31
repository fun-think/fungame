# 归位小屋 · 3D 收纳三消（match3）

3D 房间整理三消：卧室 → 厨房 → 客厅，每间房里的物品按真实高度**分层堆叠**——被压住的物品会变暗且不可拿取，必须先收纳上面的，才能继续收纳下面的。点击可拿取的物品，它会飞进房间前方的 **7 格木质收纳盒**；同类物品相邻归组，凑齐 3 件自动归位消除并得分。

## 操作

| 动作 | 键鼠 | 触屏 |
| --- | --- | --- |
| 收纳物品 | 点击未被压住的物品 | 轻触物品 |
| 暂停 / 继续 | `Esc` 或 `P` | 右上角暂停按钮 |
| 静音 | `M` 或右上角按钮 | 右上角按钮 |

## 玩法规则

- **遮挡**：同一叠中位于上方的物品未拿走前，下面的物品不可拿取（模型变暗）。点到被压住的物品会抖动并提示「先收纳压在上面的物品」，同时短暂高亮压在上面的物品。
- **收纳盒**：容量 7 格。拾取后按同类相邻插入；凑满 3 件立即消除（+100 × 连击倍率），剩余物品自动左移补位。
- **连击**：5 秒内连续消除，倍率 +1，最高 ×5（100 / 200 / 300 / 400 / 500 分）。
- **胜利**：清空本间全部物品 +300 整理奖励；非最后一间进入 `roomClear`（下一间），最后一间进入 `won`。
- **失败**：一次拾取未触发消除且收纳盒达到 7 格 → `lost`，可「重开本间」或「从头开始」。
- **关卡推进**：卧室（24 件 / 4 种）→ 厨房（30 件 / 5 种）→ 客厅（36 件 / 6 种）。重开本间回退到进入本间前的分数。
- **可解性保证**：关卡由 `buildLevel()` 生成——先把物品排成「每组 3 件同类连续」的通关序列 S，再从 S 末尾向前逆向发牌压入各锚点。于是同一叠里越靠上的物品在 S 中越靠前，按 S 拾取必然可行，且托盘同时最多占 3 格（≤ 7）。`src/test/rooms.test.ts` 会真实模拟通关顺序验证三间房均可打通。

## 目录

```
src/
  fungame.ts                 接入趣游盒子宿主（menu / playing / paused / over，一局 = 三间房）
  App.tsx                    Canvas + HUD
  game/
    items.ts                 14 种物品的尺寸 / 主色元数据
    rooms.ts                 三间房的锚点配置 + 确定性关卡生成（逆向发牌，mulberry32 种子）
    engine.ts                纯规则引擎：遮挡判定、托盘归组、三消、连击计分、胜负与房间流转
    layout.ts                世界与收纳盒槽位布局常量
    store.ts                 zustand 状态、飘字 / 消除动画残留 / 震动 / 音效触发
    feel.ts                  trauma 镜头震动、减少动态效果偏好
    sound.ts                 Web Audio 实时合成音效与循环背景音乐（无音频资源文件）
    vfxBus.ts                特效事件总线
  components/
    Scene.tsx                灯光、镜头（含移动端拉远与震动）、QA 钩子 window.__match3
    room/                    卧室 / 厨房 / 客厅家具与 Canvas 程序化贴图（地板、地毯、窗外风景、装饰画）
    items/ItemModels.tsx     14 种物品的程序化 3D 模型（原点位于底部中心，正面 +Z）
    ItemView.tsx             逐物品动画：飞行入盒、槽位滑动、消除膨胀消散、悬停抬起、被压变暗、抖动
    ItemsLayer.tsx           按 store 状态派生每个物品的展示模式
    Tray.tsx                 房间前方的 7 槽木质收纳盒
    Vfx.tsx                  实例化星屑粒子（消除 / 过关 / 通关）
    Hud.tsx                  HUD、开始 / 暂停 / 过关 / 通关 / 失败覆盖层
  test/
    engine.test.ts           引擎规则、遮挡、归组、连击、胜负、房间流转
    rooms.test.ts            关卡不变量、确定性、可通关性
```

## 运行与验证

```bash
pnpm --dir games/match3 test        # vitest：引擎 + 关卡共 21 项测试
pnpm --dir games/match3 typecheck   # tsc --noEmit
node scripts/dev-game.mjs match3 --port 5181
```

调试 / 截图脚本（Playwright + 本机 Edge）：`.comfy-work/shots/match3-*.mjs`，页面暴露 `window.__match3`（`state()`、`accessible()`、`pick(id)`、`itemScreenPos(id)`、`trayScreenPos(i)`）。

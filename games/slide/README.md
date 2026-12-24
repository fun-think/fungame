# SKYSLIDE · 云端滑梯

> 一款用 **React Three Fiber** 写的 3D 空中滑道竞速游戏：坐在玻璃球里，从云端之上沿着糖果色滑道一路俯冲。滑道在尽头断开——起跳、在空中转向、把落点压进下一段滑道的凹槽里。

天空使用 [Poly Haven](https://polyhaven.com) 的 CC0 全景 `kloofendal_48d_partly_cloudy_puresky`（`public/hdri/sky_2048.png`），既作为背景也作为 IBL 环境光。云层之下是一整片程序化雪山：森林山谷、裸岩山脊、雪线和烘托远山的空气透视，全部烘进单张网格的顶点色里，一次 draw call。

![menu](docs/screenshot-menu.png)

| 滑行 | 起跳 · 瞄准落点 |
| --- | --- |
| ![ride](docs/screenshot-ride.png) | ![jump](docs/screenshot-jump.png) |
| **第三人称玻璃球** | **越过山脊** |
| ![third](docs/screenshot-third.png) | ![landing](docs/screenshot-landing.png) |

## 玩法

- **滑行**：玻璃球沿滑道向下冲，重力沿坡度加速，速度越快越难修正。
- **起跳**：`SPACE` 随时可跳，在出口边缘起跳会额外获得上扬（BOOST）。滑道尽头会自动飞出。
- **落点控制**：起跳后进入自由飞行，`A` / `D` 转动航向，`W` / `S` 俯冲或拉平。地面上的圆环会实时预测落点，绿环表示能接住。
- **判定**：落点越靠近滑道中线越准。`PERFECT` 加速并叠连击倍率（最高 ×2.2），`SLOPPY` 掉速。掉进云海即结束。
- **通关**：接住全部 12 段滑道并冲过最后一段的出口。

| 操作 | 按键 |
| --- | --- |
| 转向 / 控制落点 | `A` `D` 或 `←` `→` |
| 起跳 | `SPACE` |
| 俯冲 / 拉平 | `W` `S` |
| 收身加速 | `Shift` |
| 第一/第三人称 | `C` |
| 暂停 / 静音 / 重开 | `P` `M` `R` |

移动端会显示触摸按钮（左右 + JUMP）。

## 技术要点

- **程序化滑道**：`buildCourse()` 用固定种子生成 12 段悬空滑道。每一段都用真实的物理模型推演"从上一段出口飞出"的弹道，把下一段的入口放在落点上，再用**寻的自动驾驶**验证可达性——所以每一道断口都保证能过去。`src/test/run.test.ts` 会完整跑通一局。
- **同一套物理**：滑行、飞行、落点预测、关卡生成共用 `src/game/physics.ts` 里的积分器，预览标记与真实落点永远一致。
- **玻璃球**：第三人称是环境反射 + 菲涅尔边缘 + 内部辉光的玻璃球；第一人称是包住相机的半透明球壳（`BubbleShell`），用自定义 shader 做边缘折射感。
- **真实山地**：`src/render/mountains.ts` 用域扭曲（domain warp）+ 脊状多重分形（ridged multifractal）生成 24 km 见方的山体，带冰川谷、次生山脊与岩壁细节；按海拔/坡度/凹陷度上色（草甸 → 针叶林 → 裸岩 → 雪），并把远山的空气透视直接烘进顶点色。整片山脉 1 个 draw call、约 42 万三角面，跑满 60fps。
- **纯代码美术**：滑道条纹、糖果栏杆、云朵、编号牌、横幅全部由 Canvas 程序化生成。没有外部贴图或模型资源（天空除外）。
- **性能**：单场景约 60fps（1600×900 / DPR 1.75）。云朵按实例分组共享材质，桁架用 InstancedMesh，纹理一次生成。

## 运行

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 类型检查 + 生产构建
npm test           # 物理 / 关卡 / 整局通关测试
```

调试参数：

- `?auto` 自动驾驶跑完整条赛道（回归验证 / 截图）。
- `?seek=6` 载入后直接把模拟快进 6 秒（配合 `?auto`）。
- `?cam=third` 以第三人称开场；`?noboot` 跳过启动遮罩。

### 关于 AMD + ANGLE/D3D11 的花屏

在某些 AMD 显卡的 Chrome/Edge（ANGLE 的 D3D11 后端）上，这类「大面积贴图 + 明亮天空」的场景会出现细密的抖动噪点（同一份代码用 OpenGL 后端渲染完全正常）。游戏启动时会检测渲染器名称，命中 D3D11 时给 canvas 加 `blur(0.55px)` 的亚像素软化，噪点即消失，DOM 里的 HUD 依然锐利；其他后端不受影响。也可以直接用 OpenGL 后端启动：

```bat
chrome --use-angle=gl http://localhost:5173
```

## 目录

```
src/
  game/       物理、关卡生成、自动驾驶、状态机、音效（WebAudio 合成）
  render/     程序化贴图、滑道几何、材质
  components/ 场景、滑道、云、玻璃球、镜头、HUD、界面
  test/       物理与整局通关测试
public/hdri/  Poly Haven 全景天空（CC0）
```

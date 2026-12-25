import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import "./styles.css";
import "./fungame";

const el = document.getElementById("root");
if (!el) throw new Error("#root not found");

createRoot(el).render(
  // 边界在 `App` **外面**，不在 `<Canvas>` 外面 —— 两个方向的理由都写在 `ui/ErrorBoundary.tsx` 文件头：
  // R3F 会把子树里的渲染异常重新抛回 DOM 这一侧，而 `App` 自己的渲染与那两条 effect 也得有人接。
  // 顺序是「StrictMode 在外、边界在内」：边界接的是**应用**的异常，与 dev 模式的 effect 双跑无关。
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

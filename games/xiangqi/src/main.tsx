import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { installDebug } from "./debug.tsx";
import "./styles.css";
import "./fungame";

// 仅 ?debug=1 时挂载 QA 探针（投影坐标 / 摆局 / 渲染统计），生产环境不暴露
if (new URLSearchParams(window.location.search).has("debug")) installDebug();

createRoot(document.getElementById("root")!).render(<App />);

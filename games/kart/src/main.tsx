import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { installDebug } from "./debug.tsx";
import { i18n } from "./game/i18n";
import "./styles.css";
import "./fungame";

/** 同步文档标题与语言属性（中英双语标题，随语言切换更新） */
function syncDocument() {
  document.title = i18n.t("doc.title");
  document.documentElement.lang = i18n.getLocale() === "zh" ? "zh-CN" : "en";
}
syncDocument();
i18n.subscribe(syncDocument);

// 仅 ?debug=1 时挂载 QA 探针，生产环境不暴露
if (new URLSearchParams(window.location.search).has("debug")) installDebug();

createRoot(document.getElementById("root")!).render(<App />);

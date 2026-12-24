import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./styles.css";
import "./fungame";

// 不套 StrictMode：开发期的双挂载会让 rapier 刚体重复登记到 registry
createRoot(document.getElementById("root")!).render(<App />);

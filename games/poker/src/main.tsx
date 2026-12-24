import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import "./fungame";

const container = document.getElementById("root");
if (!container) throw new Error("页面缺少 #root");

createRoot(container).render(<App />);

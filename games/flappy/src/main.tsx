import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import "./fungame";

const host = document.getElementById("root");
if (!host) throw new Error("#root not found");

createRoot(host).render(<App />);

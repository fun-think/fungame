import { createRoot } from "react-dom/client";
import App from "./App";
import { preloadAll } from "./game/assets";
import { initInput } from "./game/runtime";
import "./index.css";
import "./fungame";

preloadAll();
initInput();

createRoot(document.getElementById("root")!).render(<App />);

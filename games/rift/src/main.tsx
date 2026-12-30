import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { installRiftTouch } from "./game/touch";
import { preloadAll } from "./scene/assets";
import "./styles.css";
import "./fungame";

preloadAll();
installRiftTouch();

createRoot(document.getElementById("root")!).render(<App />);

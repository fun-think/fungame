import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { preloadAll } from "./scene/assets";
import "./styles.css";
import "./fungame";

preloadAll();

createRoot(document.getElementById("root")!).render(<App />);

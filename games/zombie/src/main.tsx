import { createRoot } from "react-dom/client";
import App from "./App";
import "./game/preload";
import "./index.css";
import "./fungame";

createRoot(document.getElementById("root")!).render(<App />);

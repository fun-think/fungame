import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import "./fungame";

const root = document.getElementById("root");

if (root) {
  createRoot(root).render(<App />);
}

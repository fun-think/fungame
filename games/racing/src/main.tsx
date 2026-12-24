import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./fungame";

const container = document.getElementById("root");

if (container) {
  createRoot(container).render(<App />);
}

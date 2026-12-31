import { createRoot } from "react-dom/client";
import "./fungame";
import App from "./App";
import "./styles.css";

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);

import { createRoot } from "react-dom/client";
import "./styles.css";
import "./fungame";
import App from "./App";
import { loadAllAssets } from "./scene/assets";
import { loadActors } from "./scene/actors";
import { useGame } from "./game/store";
import { world } from "./game/instance";

// QA handle: lets the console / e2e driver read and steer a run.
(window as unknown as Record<string, unknown>).__horde = {
  store: useGame,
  get world() {
    return world;
  },
};

const boot = document.getElementById("boot");
const status = document.getElementById("boot-status");

async function main(): Promise<void> {
  const root = createRoot(document.getElementById("root")!);

  try {
    const [statics, actors] = await Promise.all([
      loadAllAssets((done, total, name) => {
        if (status) status.textContent = `载入贴图 ${done}/${total} · ${name}`;
      }),
      loadActors((done, total, key) => {
        if (status) status.textContent = `载入角色模型 ${done}/${total} · ${key}`;
      }),
    ]);
    const assets = { statics, actors };
    if (status) status.textContent = "进入战场";
    boot?.classList.add("done");
    window.setTimeout(() => boot?.remove(), 500);

    root.render(<App assets={assets} />);
  } catch (error) {
    if (status) {
      status.textContent = `资源加载失败 — ${(error as Error).message}`;
      status.style.color = "#ff6b8a";
    }
  }
}

void main();

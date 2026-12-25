import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("cube3d", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

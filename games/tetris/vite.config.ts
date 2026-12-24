import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("tetris", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

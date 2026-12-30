import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("xiangqi", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

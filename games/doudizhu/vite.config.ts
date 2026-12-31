import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("doudizhu", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

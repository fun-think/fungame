import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("snake", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

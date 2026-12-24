import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("platformer", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

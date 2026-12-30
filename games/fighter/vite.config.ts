import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("fighter", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("fruit", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

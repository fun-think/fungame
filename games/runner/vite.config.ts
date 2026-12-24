import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("runner", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

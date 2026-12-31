import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("island", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

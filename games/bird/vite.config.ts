import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("bird", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

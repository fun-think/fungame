import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("snooker", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

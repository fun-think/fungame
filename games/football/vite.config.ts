import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("football", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

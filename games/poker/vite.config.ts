import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("poker", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

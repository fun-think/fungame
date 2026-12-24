import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("zombie", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

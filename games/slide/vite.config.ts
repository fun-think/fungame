import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("slide", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

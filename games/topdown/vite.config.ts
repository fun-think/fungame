import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("topdown", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

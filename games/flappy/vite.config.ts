import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("flappy", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

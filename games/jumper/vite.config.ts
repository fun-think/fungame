import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("jumper", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("mole", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

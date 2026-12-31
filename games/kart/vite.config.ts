import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("kart", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("3dball", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});

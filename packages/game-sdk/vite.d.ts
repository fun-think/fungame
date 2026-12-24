export interface GameConfigOptions {
  /** 默认输出到 apps/client/public/games/<gameId> */
  outDir?: string;
  base?: string;
  chunkSizeWarningLimit?: number;
  testInclude?: string[];
}

export declare function defineGameConfig(
  gameId: string,
  options?: GameConfigOptions,
): Record<string, unknown>;

export declare const repoRoot: string;

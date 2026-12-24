/** 比赛进度：圈数 + 赛道进度（0..1），用于实时名次 */
export const progress = {
  player: 0,
  ai: [0, 0],
};

export function resetProgress(): void {
  progress.player = 0;
  progress.ai[0] = 0;
  progress.ai[1] = 0;
}

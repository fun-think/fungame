import { formatScoreValue, getGame, localizeGame } from "@fungame/game-registry";
import type { Locale } from "@fungame/shared-types";

/** 生成分享文案（按语言本地化游戏名、分数单位与邀请码提示） */
export function buildShareText(input: {
  gameId?: string;
  score?: number;
  inviteCode: string;
  locale?: Locale;
}): string {
  const locale = input.locale ?? "zh";
  const rawMeta = getGame(input.gameId);
  const meta = rawMeta ? localizeGame(rawMeta, locale) : undefined;
  const { score, inviteCode } = input;
  if (locale === "en") {
    const base = meta
      ? score !== undefined
        ? `I played ${meta.title} on FunGame and scored ${formatScoreValue(meta, score, "en")}. Think you can beat me?`
        : `I played ${meta.title} on FunGame. Think you can beat me?`
      : "Come play 3D mini games on FunGame!";
    return `${base} Invite code: ${inviteCode}`;
  }
  const scoreText = meta && score !== undefined ? `，拿下 ${formatScoreValue(meta, score, "zh")}` : "";
  const base = meta ? `我在趣游盒子玩了《${meta.title}》${scoreText}，快来挑战我！` : "一起来趣游盒子玩 3D 小游戏！";
  return `${base} 邀请码：${inviteCode}`;
}

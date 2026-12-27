import { useGame } from "../game/store";
import { OFFER_TIME } from "../game/config";

/**
 * 升级装配坞：不再用全屏弹窗打断战斗，参考 zombie 的种子栏挂到底部居中。
 * 整坞有倒计时进度条，卡片底部的冷却遮罩随时间向上退去（同 zombie 的 seed-cool），
 * 倒计时归零自动装配第 1 项；也可以点击卡片或按 1 / 2 / 3 选择。
 */
export function UpgradeDock() {
  const offers = useGame((s) => s.offers);
  const offerRound = useGame((s) => s.offerRound);
  const offerLeft = useGame((s) => s.offerLeft);
  const phase = useGame((s) => s.phase);
  const level = useGame((s) => s.level);
  const choose = useGame((s) => s.choose);

  if (offers.length === 0) return null;
  const hasEvolve = offers.some((o) => o.tag === "超载进化");

  return (
    <div
      key={offerRound}
      className={`upgrade-dock${phase === "paused" ? " is-paused" : ""}`}
      style={{ ["--offer-time" as string]: `${OFFER_TIME}s` }}
    >
      <div className="upg-head">
        <span className="upg-kicker">
          {hasEvolve ? `LEVEL ${level} · 超载进化可用` : `LEVEL ${level} · 装配升级`}
        </span>
        <span className="upg-count">{offerLeft.toFixed(1)}s</span>
      </div>

      <div className="upg-cards">
        {offers.map((offer, i) => {
          const evolved = offer.tag === "超载进化";
          return (
            <button
              key={offer.id}
              className={`upg-card rarity-${offer.rarity}${evolved ? " evolved" : ""}`}
              style={{ ["--accent" as string]: offer.color }}
              onClick={() => choose(i)}
            >
              <span className="upg-main">
                <span className="upg-icon">{offer.icon}</span>
                <span className="upg-name">{offer.name}</span>
              </span>
              <span className="upg-tag">{offer.tag}</span>
              <span className="upg-desc">{offer.desc}</span>
              <span className="upg-foot">
                <span className="upg-level">
                  {offer.kind === "bonus"
                    ? "补给"
                    : evolved
                      ? "超载形态 · MAX"
                      : `Lv.${offer.level} / ${offer.maxLevel}`}
                </span>
                <span className="upg-key">{i + 1}</span>
              </span>
              <span className="upg-cool" aria-hidden />
            </button>
          );
        })}
      </div>

      <div className="upg-bar">
        <div className="upg-bar-fill" />
      </div>
      <div className="upg-hint">按 1 / 2 / 3 或点击卡片选择 · 超时自动装配第 1 项</div>
    </div>
  );
}

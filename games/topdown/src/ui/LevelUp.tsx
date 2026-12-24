import { useGame } from "../game/store";
import type { UpgradeOffer } from "../game/upgrades";

export function LevelUp({ offers }: { offers: UpgradeOffer[] }) {
  const level = useGame((s) => s.level);
  const choose = useGame((s) => s.choose);

  return (
    <div className="overlay">
      <div className="overlay-inner">
        <div className="kicker">LEVEL {level}</div>
        <h2 className="overlay-title">装配升级</h2>
        <p className="overlay-sub">按 1 / 2 / 3 选择，或点击卡片</p>
        <div className="cards">
          {offers.map((offer, i) => (
            <button
              key={offer.id}
              className={`card rarity-${offer.rarity}`}
              style={{ ["--accent" as string]: offer.color }}
              onClick={() => choose(i)}
            >
              <span className="card-key">{i + 1}</span>
              <span className="card-icon">{offer.icon}</span>
              <span className="card-tag">{offer.tag}</span>
              <span className="card-name">{offer.name}</span>
              <span className="card-desc">{offer.desc}</span>
              <span className="card-level">
                {offer.kind === "bonus" ? "补给" : `Lv.${offer.level} / ${offer.maxLevel}`}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

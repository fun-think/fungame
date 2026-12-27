import { Canvas } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import * as THREE from "three";
import { chooseBid, chooseMove } from "./game/ai";
import type { Card } from "./game/cards";
import { checkPlay, COMBO_NAMES, type Combo } from "./game/combos";
import { remainingCounts } from "./game/counter";
import { DdzGame, type GameEvent } from "./game/engine";
import { bridge, syncPoker } from "./fungame";
import { CAMERA_DISTANCE, CAMERA_FOV, CARD_Y } from "./scene/layout";
import { Scene } from "./scene/Scene";
import * as sfx from "./sfx";
import { Hud, type SeatNote } from "./ui/Hud";

type OverEvent = Extract<GameEvent, { type: "over" }>;
const NAMES = ["你", "阿右", "阿左"];

const STORAGE = {
  totals: "fungame.poker.totals.v1",
  counter: "fungame.poker.counter.v1",
  muted: "fungame.poker.muted.v1",
  stats: "fungame.poker.stats.v1",
};

interface PlayerStats {
  games: number;
  wins: number;
}

function loadTotals(): number[] {
  try {
    const raw = window.localStorage.getItem(STORAGE.totals);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length === 3 && parsed.every((n) => typeof n === "number" && Number.isFinite(n))) {
      return parsed as number[];
    }
  } catch {
    // 忽略损坏的本地存档
  }
  return [0, 0, 0];
}

function loadStats(): PlayerStats {
  try {
    const raw = window.localStorage.getItem(STORAGE.stats);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") {
      const { games, wins } = parsed as Partial<PlayerStats>;
      if (typeof games === "number" && typeof wins === "number" && Number.isFinite(games) && Number.isFinite(wins)) {
        return { games: Math.max(0, games), wins: Math.max(0, wins) };
      }
    }
  } catch {
    // ignore
  }
  return { games: 0, wins: 0 };
}

function loadBool(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === "true" || raw === "false") return raw === "true";
  } catch {
    // ignore
  }
  return fallback;
}

function save(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export function App() {
  const game = useMemo(() => new DdzGame(), []);
  const [version, bump] = useReducer((x: number) => x + 1, 0);
  const [played, setPlayed] = useState<(Combo | null)[]>([null, null, null]);
  const [playedCards, setPlayedCards] = useState<Card[]>([]);
  const [bottomRevealed, setBottomRevealed] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [round, setRound] = useState(1);
  const [status, setStatus] = useState("准备中…");
  const [toast, setToast] = useState<{ text: string; tone: "info" | "warn" } | null>(null);
  const [bubble, setBubble] = useState<{ seat: number; text: string } | null>(null);
  const [seatNotes, setSeatNotes] = useState<(SeatNote | null)[]>([null, null, null]);
  const [result, setResult] = useState<OverEvent | null>(null);
  const [totals, setTotals] = useState<number[]>(loadTotals);
  const [stats, setStats] = useState<PlayerStats>(loadStats);
  const [counterOpen, setCounterOpen] = useState(() => loadBool(STORAGE.counter, false));
  const [muted, setMuted] = useState(() => bridge.isMuted() || loadBool(STORAGE.muted, false));
  const [ready, setReady] = useState(false);
  const roundRef = useRef(1);
  const toastTimer = useRef(0);
  const bubbleTimer = useRef(0);

  const notify = useCallback((text: string, tone: "info" | "warn" = "info") => {
    setToast({ text, tone });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1900);
  }, []);

  const showBubble = useCallback((seat: number, text: string) => {
    setBubble({ seat, text });
    window.clearTimeout(bubbleTimer.current);
    bubbleTimer.current = window.setTimeout(() => setBubble(null), 1500);
  }, []);

  const describeTurn = useCallback(() => {
    if (game.phase === "bidding") {
      return game.turn === 0 ? "轮到你叫地主" : `${NAMES[game.turn]} 正在考虑…`;
    }
    if (game.phase === "playing") {
      if (game.turn !== 0) return `${NAMES[game.turn]} 出牌中…`;
      return game.lastCombo
        ? `轮到你出牌 · 需要压过${COMBO_NAMES[game.lastCombo.type]}`
        : "轮到你出牌 · 你先出";
    }
    return "本局结束";
  }, [game]);

  useEffect(() => {
    const updateNote = (seat: number, note: SeatNote | null): void => {
      setSeatNotes((previous) => {
        const next = previous.slice();
        next[seat] = note;
        return next;
      });
    };

    const unsubscribe = game.subscribe((event) => {
      switch (event.type) {
        case "deal":
          setPlayed([null, null, null]);
          setPlayedCards([]);
          setSeatNotes([null, null, null]);
          setBottomRevealed(false);
          setSelected(new Set());
          setResult(null);
          setStatus(`${NAMES[event.firstBidder]} 先叫分`);
          notify(`第 ${roundRef.current} 局开始`);
          sfx.playDeal();
          break;
        case "bid":
          if (event.seat !== 0) showBubble(event.seat, event.score === 0 ? "不叫" : `${event.score} 分`);
          updateNote(event.seat, { text: event.score === 0 ? "不叫" : `${event.score} 分`, kind: "bid" });
          sfx.playBid();
          if (event.seat === 0) setStatus("等待其他人叫分…");
          break;
        case "landlord":
          setBottomRevealed(true);
          setStatus(`${NAMES[event.seat]} 成为地主`);
          break;
        case "turn":
          if (game.lastCombo === null) {
            setPlayed([null, null, null]);
            if (game.phase === "playing") setSeatNotes([null, null, null]);
          }
          setStatus(describeTurn());
          break;
        case "play":
          setPlayed((previous) => {
            const next = previous.slice() as (Combo | null)[];
            next[event.seat] = event.combo;
            return next;
          });
          setPlayedCards((previous) => [...previous, ...event.combo.cards]);
          updateNote(event.seat, {
            text: COMBO_NAMES[event.combo.type],
            kind: event.combo.type === "bomb" || event.combo.type === "rocket" ? "bomb" : "play",
          });
          if (event.seat === 0) setSelected(new Set());
          if (event.combo.type === "rocket") sfx.playRocket();
          else if (event.combo.type === "bomb") sfx.playBomb();
          else sfx.playCard();
          break;
        case "pass":
          if (event.seat !== 0) showBubble(event.seat, "不要");
          updateNote(event.seat, { text: "不要", kind: "pass" });
          sfx.playPass();
          break;
        case "redeal":
          roundRef.current += 1;
          setRound(roundRef.current);
          break;
        case "over":
          setResult(event);
          setStatus(event.landlordWin ? "地主获胜" : "农民获胜");
          setTotals((previous) => previous.map((value, seat) => value + event.scores[seat]));
          setStats((previous) => ({ games: previous.games + 1, wins: previous.wins + (event.scores[0] > 0 ? 1 : 0) }));
          if (event.scores[0] > 0) sfx.playWin();
          else if (event.scores[0] < 0) sfx.playLose();
          break;
      }
      bump();
    });
    return unsubscribe;
  }, [game, notify, showBubble, describeTurn]);

  useEffect(() => {
    game.newRound();
  }, [game]);

  useEffect(() => {
    save(STORAGE.totals, totals);
  }, [totals]);

  useEffect(() => {
    save(STORAGE.stats, stats);
  }, [stats]);

  useEffect(() => {
    save(STORAGE.counter, counterOpen);
  }, [counterOpen]);

  useEffect(() => {
    sfx.setMuted(muted);
    save(STORAGE.muted, muted);
  }, [muted]);

  // 向趣游盒子宿主同步对局状态（每次引擎事件 bump 后检查）
  useEffect(() => {
    syncPoker(game.phase, { round: roundRef.current, multiplier: game.multiplier });
  }, [game, version]);

  // 机器人出牌：谁轮到就排一个定时器，事件回来后会自动续上
  useEffect(() => {
    if (game.phase === "over" || game.turn === 0) return;
    const seat = game.turn;
    const delay = game.phase === "bidding" ? 620 : 760;
    const timer = window.setTimeout(() => {
      if (game.turn !== seat) return;
      if (game.phase === "bidding") {
        game.bid(seat, chooseBid(game.players[seat].hand, Math.random, game.highestBid));
        return;
      }
      if (game.phase === "playing") {
        const others = game.players.filter((player) => player.seat !== seat).map((player) => player.hand.length);
        const move = chooseMove({
          seat,
          hand: game.players[seat].hand,
          landlordSeat: game.landlord ?? 0,
          opponentSizes: others,
          lastPlayer: game.lastPlayer,
          lastCombo: game.lastCombo,
        });
        if (move) game.play(seat, move.cards);
        else game.pass(seat);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [game, version]);

  const handleSelect = useCallback(
    (card: Card) => {
      if (game.phase !== "playing" || game.turn !== 0) return;
      setSelected((previous) => {
        const next = new Set(previous);
        if (next.has(card.id)) next.delete(card.id);
        else next.add(card.id);
        return next;
      });
      sfx.playSelect();
    },
    [game],
  );

  const clearSelection = useCallback(() => {
    setSelected((previous) => (previous.size === 0 ? previous : new Set()));
  }, []);

  const playSelected = useCallback(() => {
    if (game.phase !== "playing" || game.turn !== 0) return;
    const cards = game.players[0].hand.filter((card) => selected.has(card.id));
    const error = game.play(0, cards);
    if (error) notify(error, "warn");
  }, [game, selected, notify]);

  const passTurn = useCallback(() => {
    if (game.phase !== "playing" || game.turn !== 0) return;
    const error = game.pass(0);
    if (error) notify(error, "warn");
  }, [game, notify]);

  const hint = useCallback(() => {
    if (game.phase !== "playing" || game.turn !== 0) return;
    const combos = game.hints(0);
    if (combos.length === 0) {
      notify(game.lastCombo ? "没有能压过的牌" : "没有可出的牌", "warn");
      return;
    }
    const hand = game.players[0].hand;
    const keyOf = (cards: Card[]): string => cards.map((card) => card.id).sort().join(",");
    const currentKey = keyOf(hand.filter((card) => selected.has(card.id)));
    const index = combos.findIndex((combo) => keyOf(combo.cards) === currentKey);
    const next = combos[(index + 1) % combos.length];
    setSelected(new Set(next.cards.map((card) => card.id)));
    sfx.playSelect();
    const position = combos.length > 1 ? ` (${((index + 1) % combos.length) + 1}/${combos.length})` : "";
    notify(`提示：${COMBO_NAMES[next.type]}${position}`);
  }, [game, notify, selected]);

  const restart = useCallback(() => {
    roundRef.current += 1;
    setRound(roundRef.current);
    setResult(null);
    game.newRound();
  }, [game]);

  const handleBid = useCallback(
    (score: number) => {
      if (game.phase !== "bidding" || game.turn !== 0) return;
      const ok = game.bid(0, score);
      if (!ok) notify(score > 0 && score <= game.highestBid ? "叫分必须高于当前最高分" : "现在不能这么叫", "warn");
    },
    [game, notify],
  );

  const toggleCounter = useCallback(() => setCounterOpen((open) => !open), []);
  const toggleMute = useCallback(() => setMuted((value) => !value), []);

  useEffect(() => {
    const unlock = (): void => sfx.unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    return bridge.onCommand((command) => {
      if (command.type === "init") setMuted(command.settings.muted);
      else if (command.type === "setMute") setMuted(command.muted);
      else if (command.type === "restart") restart();
    });
  }, [restart]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      switch (event.code) {
        case "Space":
        case "Enter":
          event.preventDefault();
          if (result) restart();
          else playSelected();
          break;
        case "KeyP":
        case "Escape":
          event.preventDefault();
          if (!result) passTurn();
          break;
        case "KeyH":
          if (!result) hint();
          break;
        case "KeyR":
          restart();
          break;
        case "KeyB":
          toggleCounter();
          break;
        case "Digit0":
        case "Numpad0":
          handleBid(0);
          break;
        case "Digit1":
        case "Numpad1":
          handleBid(1);
          break;
        case "Digit2":
        case "Numpad2":
          handleBid(2);
          break;
        case "Digit3":
        case "Numpad3":
          handleBid(3);
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playSelected, passTurn, hint, restart, result, handleBid, toggleCounter]);

  const onReady = useCallback(() => setReady(true), []);

  const remaining = useMemo(
    () =>
      remainingCounts({
        myHand: game.players[0]?.hand ?? [],
        played: playedCards,
        bottom: game.bottom,
        bottomRevealed,
        landlord: game.landlord,
      }),
    [game, version, playedCards, bottomRevealed],
  );

  // 选牌实时校验：合法时显示牌型名，不合法/压不过时显示原因并禁用「出牌」
  const selection = useMemo(() => {
    if (game.phase !== "playing" || game.turn !== 0 || selected.size === 0) return null;
    const cards = game.players[0].hand.filter((card) => selected.has(card.id));
    if (cards.length === 0) return null;
    const check = checkPlay(cards, game.lastCombo);
    return check.error
      ? { ok: false, label: check.error }
      : { ok: true, label: COMBO_NAMES[check.combo!.type] };
  }, [game, version, selected]);

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, CARD_Y + CAMERA_DISTANCE, 0.07], fov: CAMERA_FOV, near: 0.05, far: 40 }}
        gl={{ antialias: true }}
        onPointerMissed={clearSelection}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
        }}
      >
        <Suspense fallback={null}>
          <Scene
            game={game}
            played={played}
            bottomRevealed={bottomRevealed}
            selected={selected}
            version={version}
            onSelect={handleSelect}
            onReady={onReady}
          />
        </Suspense>
      </Canvas>

      <Hud
        players={game.players}
        landlord={game.landlord}
        turn={game.turn}
        multiplier={game.multiplier}
        round={round}
        status={status}
        phase={game.phase}
        maxBid={game.highestBid}
        selectedCount={selected.size}
        selection={selection}
        canPass={game.lastCombo !== null}
        bubble={bubble}
        toast={toast}
        seatNotes={seatNotes}
        result={result}
        totals={totals}
        stats={stats}
        remaining={remaining}
        counterOpen={counterOpen}
        muted={muted}
        onPlay={playSelected}
        onPass={passTurn}
        onHint={hint}
        onBid={handleBid}
        onRestart={restart}
        onToggleCounter={toggleCounter}
        onToggleMute={toggleMute}
      />

      {!ready && (
        <div className="loading">
          <div className="spinner" />
          <span>正在加载牌桌与 54 张牌面…</span>
        </div>
      )}
    </div>
  );
}

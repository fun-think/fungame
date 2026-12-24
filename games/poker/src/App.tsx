import { Canvas } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import * as THREE from "three";
import { chooseBid, chooseMove } from "./game/ai";
import { syncPoker } from "./fungame";
import type { Card } from "./game/cards";
import { COMBO_NAMES, type Combo } from "./game/combos";
import { DdzGame, type GameEvent } from "./game/engine";
import { CAMERA_DISTANCE, CAMERA_FOV, CARD_Y } from "./scene/layout";
import { Scene } from "./scene/Scene";
import { Hud } from "./ui/Hud";

type OverEvent = Extract<GameEvent, { type: "over" }>;
const NAMES = ["你", "阿右", "阿左"];

export function App() {
  const game = useMemo(() => new DdzGame(), []);
  const [version, bump] = useReducer((x: number) => x + 1, 0);
  const [played, setPlayed] = useState<(Combo | null)[]>([null, null, null]);
  const [bottomRevealed, setBottomRevealed] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [round, setRound] = useState(1);
  const [status, setStatus] = useState("准备中…");
  const [toast, setToast] = useState<{ text: string; tone: "info" | "warn" } | null>(null);
  const [bubble, setBubble] = useState<{ seat: number; text: string } | null>(null);
  const [result, setResult] = useState<OverEvent | null>(null);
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
    const unsubscribe = game.subscribe((event) => {
      switch (event.type) {
        case "deal":
          setPlayed([null, null, null]);
          setBottomRevealed(false);
          setSelected(new Set());
          setResult(null);
          setStatus(`${NAMES[event.firstBidder]} 先叫分`);
          notify(`第 ${roundRef.current} 局开始`);
          break;
        case "bid":
          showBubble(event.seat, event.score === 0 ? "不叫" : `${event.score} 分`);
          if (event.seat === 0) setStatus("等待其他人叫分…");
          break;
        case "landlord":
          setBottomRevealed(true);
          setStatus(`${NAMES[event.seat]} 成为地主`);
          break;
        case "turn":
          if (game.lastCombo === null) setPlayed([null, null, null]);
          setStatus(describeTurn());
          break;
        case "play":
          setPlayed((previous) => {
            const next = previous.slice() as (Combo | null)[];
            next[event.seat] = event.combo;
            return next;
          });
          if (event.seat === 0) setSelected(new Set());
          break;
        case "pass":
          showBubble(event.seat, "不要");
          break;
        case "redeal":
          roundRef.current += 1;
          setRound(roundRef.current);
          notify("三家都不叫，重新发牌", "warn");
          break;
        case "over":
          setResult(event);
          setStatus(event.landlordWin ? "地主获胜" : "农民获胜");
          break;
      }
      bump();
    });
    return unsubscribe;
  }, [game, notify, showBubble, describeTurn]);

  useEffect(() => {
    game.newRound();
  }, [game]);

  // 向趣游盒子宿主同步对局状态（每次引擎事件 bump 后检查）
  useEffect(() => {
    syncPoker(game.phase, { round: roundRef.current, multiplier: game.multiplier });
  }, [game, version]);

  // 机器人出牌：谁轮到就排一个定时器，事件回来后会自动续上
  useEffect(() => {
    if (game.phase === "over" || game.turn === 0) return;
    const seat = game.turn;
    const delay = game.phase === "bidding" ? 620 : 780;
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
    },
    [game],
  );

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
    const combo = game.hint(0);
    if (!combo) {
      notify(game.lastCombo ? "没有能压过的牌" : "没有可出的牌", "warn");
      return;
    }
    setSelected(new Set(combo.cards.map((card) => card.id)));
    notify(`提示：${COMBO_NAMES[combo.type]}`);
  }, [game, notify]);

  const restart = useCallback(() => {
    roundRef.current += 1;
    setRound(roundRef.current);
    setResult(null);
    game.newRound();
  }, [game]);

  const handleBid = useCallback(
    (score: number) => {
      if (game.phase !== "bidding" || game.turn !== 0) return;
      game.bid(0, score);
    },
    [game],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        event.preventDefault();
        playSelected();
      } else if (event.code === "KeyP" || event.code === "Escape") {
        passTurn();
      } else if (event.code === "KeyH") {
        hint();
      } else if (event.code === "KeyR") {
        restart();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playSelected, passTurn, hint, restart]);

  const onReady = useCallback(() => setReady(true), []);

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, CARD_Y + CAMERA_DISTANCE, 0.07], fov: CAMERA_FOV, near: 0.05, far: 40 }}
        gl={{ antialias: true }}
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
        canPass={game.lastCombo !== null}
        bubble={bubble}
        toast={toast}
        result={result}
        onPlay={playSelected}
        onPass={passTurn}
        onHint={hint}
        onBid={handleBid}
        onRestart={restart}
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

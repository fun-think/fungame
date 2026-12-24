import { useEffect, useMemo, useState } from "react";
import {
  Avatar,
  Badge,
  Box,
  Button,
  Container,
  Group,
  Loader,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Text,
  ThemeIcon,
} from "@mantine/core";
import { IconCrown, IconMedal, IconTrophy } from "@tabler/icons-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { GAMES, formatScoreValue, getGame } from "@fungame/game-registry";
import type { LeaderboardEntry, LeaderboardPeriod } from "@fungame/shared-types";
import { services } from "../lib/services";
import { timeAgo } from "../lib/format";
import { useAppStore } from "../store/appStore";
import { GRADIENT_TEXT, PANEL_BG, SURFACE, SURFACE_BORDER } from "../theme";

const PERIOD_OPTIONS: { value: LeaderboardPeriod; label: string }[] = [
  { value: "daily", label: "今日榜" },
  { value: "weekly", label: "本周榜" },
  { value: "all", label: "总榜" },
];

const RANK_COLOR: Record<number, string> = { 1: "#facc15", 2: "#cbd5e1", 3: "#fb923c" };

export function RankingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const bests = useAppStore((s) => s.bests);
  const identity = useAppStore((s) => s.identity);

  const rankedGames = useMemo(() => GAMES.filter((g) => g.scoring.type !== "none"), []);
  const paramGame = searchParams.get("game");
  const gameId = rankedGames.some((g) => g.id === paramGame)
    ? (paramGame as string)
    : (rankedGames.find((g) => g.featured)?.id ?? rankedGames[0].id);
  const rawPeriod = searchParams.get("period");
  const period: LeaderboardPeriod = PERIOD_OPTIONS.some((p) => p.value === rawPeriod)
    ? (rawPeriod as LeaderboardPeriod)
    : "all";
  const game = getGame(gameId) ?? rankedGames[0];

  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [mine, setMine] = useState<LeaderboardEntry | null>(null);
  const [loading, setLoading] = useState(true);

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (!value) next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const load = async () => {
      try {
        const [top, myRank] = await Promise.all([
          services.leaderboard.top(gameId, period, 10),
          services.leaderboard.myRank(gameId, period),
        ]);
        if (!cancelled) {
          setEntries(top);
          setMine(myRank);
        }
      } catch (err) {
        console.error("[fungame] 排行榜加载失败", err);
        if (!cancelled) {
          setEntries([]);
          setMine(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [gameId, period, bests]);

  const periodLabel = PERIOD_OPTIONS.find((p) => p.value === period)?.label ?? "总榜";
  const showMineOutside = mine && !entries.some((e) => e.isMe);

  const renderRow = (entry: LeaderboardEntry, big = false) => (
    <Group
      key={entry.userId}
      justify="space-between"
      wrap="nowrap"
      p={big ? "md" : "sm"}
      style={{
        borderRadius: 12,
        background: entry.isMe ? "rgba(139,92,246,0.16)" : PANEL_BG,
        border: `1px solid ${entry.isMe ? "rgba(139,92,246,0.4)" : "transparent"}`,
      }}
    >
      <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
        <ThemeIcon
          size={big ? 40 : 34}
          radius="xl"
          variant={entry.rank <= 3 ? "filled" : "light"}
          color={entry.rank <= 3 ? "yellow" : "gray"}
          style={entry.rank <= 3 ? { background: RANK_COLOR[entry.rank], color: "#1a1300" } : undefined}
        >
          {entry.rank === 1 ? <IconCrown size={big ? 22 : 18} /> : entry.rank <= 3 ? <IconMedal size={big ? 20 : 16} /> : <Text fw={800} fz="xs">{entry.rank}</Text>}
        </ThemeIcon>
        <Avatar size={big ? 42 : 36} radius="xl" color={entry.avatarColor ?? "violet"}>
          {entry.nickname.slice(0, 1)}
        </Avatar>
        <Box style={{ minWidth: 0 }}>
          <Group gap={6} wrap="nowrap">
            <Text fw={700} size={big ? "md" : "sm"} truncate>
              {entry.nickname}
            </Text>
            {entry.isMe && (
              <Badge size="xs" variant="filled" color="violet">
                我
              </Badge>
            )}
          </Group>
          <Text size="xs" c="dimmed">
            {timeAgo(entry.updatedAt)}
          </Text>
        </Box>
      </Group>
      <Text fw={900} fz={big ? "xl" : "md"} c={entry.rank <= 3 ? "yellow.4" : "violet.3"} style={{ flexShrink: 0 }}>
        {formatScoreValue(game, entry.score)}
      </Text>
    </Group>
  );

  return (
    <Container size="lg" px={{ base: "md", md: "xl" }} py={{ base: "md", md: "xl" }}>
      <Stack gap="lg">
        <Box>
          <Text fz={{ base: 26, md: 34 }} fw={900} lh={1.15} style={GRADIENT_TEXT("#c4b5fd", "#67e8f9")}>
            排行榜
          </Text>
          <Text size="sm" c="dimmed" mt={6}>
            看看谁才是真正的游戏高手 · 当前榜单：{game.title} · {periodLabel}
          </Text>
        </Box>

        <Paper radius="lg" p="md" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Group gap="sm" align="flex-end" wrap="wrap">
            <Select
              label="选择游戏"
              value={gameId}
              onChange={(value) => value && update({ game: value })}
              data={rankedGames.map((g) => ({ value: g.id, label: g.title }))}
              searchable
              allowDeselect={false}
              style={{ flex: 1, minWidth: 220 }}
            />
            <Box>
              <Text size="xs" c="dimmed" mb={6}>
                榜单周期
              </Text>
              <SegmentedControl
                value={period}
                onChange={(value) => update({ period: value })}
                data={PERIOD_OPTIONS}
                style={{ background: "rgba(255,255,255,0.05)" }}
              />
            </Box>
          </Group>
        </Paper>

        {/* 我的排名 */}
        <Paper
          radius="lg"
          p="lg"
          withBorder
          style={{
            background: "linear-gradient(135deg, rgba(139,92,246,0.18), rgba(6,182,212,0.1))",
            borderColor: "rgba(139,92,246,0.3)",
          }}
        >
          <Group justify="space-between" wrap="wrap" gap="md">
            <Group gap="md" wrap="nowrap">
              <Avatar size={54} radius="xl" color="violet">
                {(mine?.nickname ?? identity?.nickname ?? "玩").slice(0, 1)}
              </Avatar>
              <Box>
                <Text size="xs" c="dimmed">
                  我的{mine ? `${periodLabel}成绩` : "排名"}
                </Text>
                <Text fw={900} fz="xl">
                  {mine ? `第 ${mine.rank} 名` : "未上榜"}
                </Text>
                <Text size="xs" c="dimmed">
                  {mine
                    ? `成绩 ${formatScoreValue(game, mine.score)} · ${timeAgo(mine.updatedAt)}`
                    : `还没有《${game.title}》的${periodLabel}成绩，快去挑战吧`}
                </Text>
              </Box>
            </Group>
            <Group gap="sm">
              {mine && (
                <Badge size="lg" variant="light" color="violet" leftSection={<IconTrophy size={14} />}>
                  {formatScoreValue(game, mine.score)}
                </Badge>
              )}
              <Button
                variant="light"
                color="violet"
                radius="xl"
                onClick={() => navigate(`/play/${gameId}`)}
              >
                去挑战
              </Button>
            </Group>
          </Group>
        </Paper>

        {/* Top10 */}
        <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Group justify="space-between" mb="md">
            <Group gap="xs">
              <IconTrophy size={20} color="#fbbf24" />
              <Text fw={800} fz="lg">
                {game.title} · {periodLabel} TOP10
              </Text>
            </Group>
            <Badge variant="light" color="gray">
              {game.scoring.type === "low" ? "数值越低越好" : game.scoring.type === "progress" ? "进度越高越好" : "分数越高越好"}
            </Badge>
          </Group>

          {loading ? (
            <Stack align="center" py={48} gap="sm">
              <Loader color="violet" />
              <Text size="sm" c="dimmed">
                正在加载排行榜…
              </Text>
            </Stack>
          ) : entries.length === 0 ? (
            <Stack align="center" py={40} gap="xs">
              <IconTrophy size={44} color="#4b5563" />
              <Text fw={700}>榜单暂无数据</Text>
              <Text size="sm" c="dimmed">
                成为第一个上榜的玩家吧！
              </Text>
              <Button variant="light" onClick={() => navigate(`/play/${gameId}`)}>
                立即挑战
              </Button>
            </Stack>
          ) : (
            <Stack gap={8}>
              {entries.map((entry) => renderRow(entry, entry.rank <= 3))}
              {showMineOutside && mine && (
                <>
                  <Text size="xs" c="dimmed" ta="center" my={4}>
                    ··· 我的排名 ···
                  </Text>
                  {renderRow(mine)}
                </>
              )}
            </Stack>
          )}
        </Paper>
      </Stack>
    </Container>
  );
}
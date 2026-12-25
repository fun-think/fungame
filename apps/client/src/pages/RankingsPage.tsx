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
import { formatScoreValue } from "@fungame/game-registry";
import type { LeaderboardEntry, LeaderboardPeriod } from "@fungame/shared-types";
import { useGames, useT } from "../i18n";
import { services } from "../lib/services";
import { timeAgo } from "../lib/format";
import { useAppStore } from "../store/appStore";
import { GRADIENT_TEXT, PANEL_BG, SURFACE, SURFACE_BORDER } from "../theme";

const PERIOD_VALUES: LeaderboardPeriod[] = ["daily", "weekly", "all"];

const PERIOD_LABEL_KEY: Record<LeaderboardPeriod, "period.daily" | "period.weekly" | "period.all"> = {
  daily: "period.daily",
  weekly: "period.weekly",
  all: "period.all",
};

const RANK_COLOR: Record<number, string> = { 1: "#facc15", 2: "#cbd5e1", 3: "#fb923c" };

export function RankingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t, locale } = useT();
  const allGames = useGames();
  const bests = useAppStore((s) => s.bests);
  const identity = useAppStore((s) => s.identity);

  const rankedGames = useMemo(() => allGames.filter((g) => g.scoring.type !== "none"), [allGames]);
  const paramGame = searchParams.get("game");
  const gameId = rankedGames.some((g) => g.id === paramGame)
    ? (paramGame as string)
    : (rankedGames.find((g) => g.featured)?.id ?? rankedGames[0].id);
  const rawPeriod = searchParams.get("period");
  const period: LeaderboardPeriod = PERIOD_VALUES.includes(rawPeriod as LeaderboardPeriod)
    ? (rawPeriod as LeaderboardPeriod)
    : "all";
  const game = rankedGames.find((g) => g.id === gameId) ?? rankedGames[0];

  const periodOptions = useMemo(
    () => PERIOD_VALUES.map((value) => ({ value, label: t(PERIOD_LABEL_KEY[value]) })),
    [t],
  );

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

  const periodLabel = t(PERIOD_LABEL_KEY[period]);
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
                {t("rankings.mine")}
              </Badge>
            )}
          </Group>
          <Text size="xs" c="dimmed">
            {timeAgo(entry.updatedAt)}
          </Text>
        </Box>
      </Group>
      <Text fw={900} fz={big ? "xl" : "md"} c={entry.rank <= 3 ? "yellow.4" : "violet.3"} style={{ flexShrink: 0 }}>
        {formatScoreValue(game, entry.score, locale)}
      </Text>
    </Group>
  );

  return (
    <Container size="lg" px={{ base: "md", md: "xl" }} py={{ base: "md", md: "xl" }}>
      <Stack gap="lg">
        <Box>
          <Text fz={{ base: 26, md: 34 }} fw={900} lh={1.15} style={GRADIENT_TEXT("#c4b5fd", "#67e8f9")}>
            {t("rankings.title")}
          </Text>
          <Text size="sm" c="dimmed" mt={6}>
            {t("rankings.subtitle", { game: game.title, period: periodLabel })}
          </Text>
        </Box>

        <Paper radius="lg" p="md" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Group gap="sm" align="flex-end" wrap="wrap">
            <Select
              label={t("rankings.selectGame")}
              value={gameId}
              onChange={(value) => value && update({ game: value })}
              data={rankedGames.map((g) => ({ value: g.id, label: g.title }))}
              searchable
              allowDeselect={false}
              style={{ flex: 1, minWidth: 220 }}
            />
            <Box>
              <Text size="xs" c="dimmed" mb={6}>
                {t("rankings.period")}
              </Text>
              <SegmentedControl
                value={period}
                onChange={(value) => update({ period: value })}
                data={periodOptions}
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
                {(mine?.nickname ?? identity?.nickname ?? t("common.player")).slice(0, 1)}
              </Avatar>
              <Box>
                <Text size="xs" c="dimmed">
                  {mine ? t("rankings.myLabel", { period: periodLabel }) : t("rankings.myLabelFallback")}
                </Text>
                <Text fw={900} fz="xl">
                  {mine ? t("rankings.rankN", { rank: mine.rank }) : t("rankings.unranked")}
                </Text>
                <Text size="xs" c="dimmed">
                  {mine
                    ? t("rankings.scoreLine", {
                        score: formatScoreValue(game, mine.score, locale),
                        time: timeAgo(mine.updatedAt),
                      })
                    : t("rankings.noScoreLine", { game: game.title, period: periodLabel })}
                </Text>
              </Box>
            </Group>
            <Group gap="sm">
              {mine && (
                <Badge size="lg" variant="light" color="violet" leftSection={<IconTrophy size={14} />}>
                  {formatScoreValue(game, mine.score, locale)}
                </Badge>
              )}
              <Button
                variant="light"
                color="violet"
                radius="xl"
                onClick={() => navigate(`/play/${gameId}`)}
              >
                {t("rankings.challenge")}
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
                {t("rankings.boardTitle", { game: game.title, period: periodLabel })}
              </Text>
            </Group>
            <Badge variant="light" color="gray">
              {game.scoring.type === "low"
                ? t("rankings.ruleLow")
                : game.scoring.type === "progress"
                  ? t("rankings.ruleProgress")
                  : t("rankings.ruleHigh")}
            </Badge>
          </Group>

          {loading ? (
            <Stack align="center" py={48} gap="sm">
              <Loader color="violet" />
              <Text size="sm" c="dimmed">
                {t("rankings.loading")}
              </Text>
            </Stack>
          ) : entries.length === 0 ? (
            <Stack align="center" py={40} gap="xs">
              <IconTrophy size={44} color="#4b5563" />
              <Text fw={700}>{t("rankings.empty")}</Text>
              <Text size="sm" c="dimmed">
                {t("rankings.emptyHint")}
              </Text>
              <Button variant="light" onClick={() => navigate(`/play/${gameId}`)}>
                {t("rankings.challengeNow")}
              </Button>
            </Stack>
          ) : (
            <Stack gap={8}>
              {entries.map((entry) => renderRow(entry, entry.rank <= 3))}
              {showMineOutside && mine && (
                <>
                  <Text size="xs" c="dimmed" ta="center" my={4}>
                    {t("rankings.mineDivider")}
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

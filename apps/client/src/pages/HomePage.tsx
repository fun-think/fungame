import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Badge,
  Box,
  Button,
  Card,
  Container,
  Group,
  Paper,
  Progress,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  UnstyledButton,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconArrowRight,
  IconBallFootball,
  IconBulb,
  IconChess,
  IconClock,
  IconCoins,
  IconCrosshair,
  IconDeviceGamepad2,
  IconFlame,
  IconGhost,
  IconPhoto,
  IconPlayerPlay,
  IconRun,
  IconShare3,
  IconStarFilled,
} from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import { formatScoreValue, getCategoryName, getGame } from "@fungame/game-registry";
import { GAME_CATEGORIES } from "@fungame/shared-types";
import type { GameCategoryId, PosterData } from "@fungame/shared-types";
import { CoverImage } from "../components/CoverImage";
import { GameCard } from "../components/GameCard";
import { PosterModal } from "../components/PosterModal";
import { useGames, useT } from "../i18n";
import { assetUrl, heroUrl, platform, services } from "../lib/services";
import { timeAgo } from "../lib/format";
import { useAppStore } from "../store/appStore";
import { useShareStore } from "../store/dialogStore";
import { GRADIENT_TEXT, PANEL_BG, SURFACE, SURFACE_BORDER } from "../theme";

const CATEGORY_ICON: Record<GameCategoryId, ReactNode> = {
  arcade: <IconDeviceGamepad2 size={20} />,
  action: <IconRun size={20} />,
  shooter: <IconCrosshair size={20} />,
  sports: <IconBallFootball size={20} />,
  puzzle: <IconBulb size={20} />,
  board: <IconChess size={20} />,
  horror: <IconGhost size={20} />,
};

function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Group justify="space-between" align="flex-end" mb="md">
      <Box>
        <Text fz={{ base: 20, md: 24 }} fw={800} lh={1.2}>
          {title}
        </Text>
        {subtitle && (
          <Text size="sm" c="dimmed" mt={4}>
            {subtitle}
          </Text>
        )}
      </Box>
      {actionLabel && onAction && (
        <Button
          variant="subtle"
          color="violet"
          size="compact-md"
          rightSection={<IconArrowRight size={16} />}
          onClick={onAction}
        >
          {actionLabel}
        </Button>
      )}
    </Group>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const { t, locale } = useT();
  const games = useGames();
  const booted = useAppStore((s) => s.booted);
  const config = useAppStore((s) => s.config);
  const wallet = useAppStore((s) => s.wallet);
  const recent = useAppStore((s) => s.recent);
  const bests = useAppStore((s) => s.bests);
  const identity = useAppStore((s) => s.identity);
  const refreshWallet = useAppStore((s) => s.refreshWallet);

  const gameById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);

  const featured = useMemo(() => {
    const ids = config?.featuredGameIds?.length
      ? config.featuredGameIds
      : games.filter((g) => g.featured).map((g) => g.id);
    return ids.map((id) => gameById.get(id)).filter((g): g is NonNullable<typeof g> => Boolean(g));
  }, [config, games, gameById]);

  const [heroIndex, setHeroIndex] = useState(0);
  const hero = featured[heroIndex] ?? featured[0] ?? games[0];

  const recommended = useMemo(() => {
    const ids = new Set(featured.map((g) => g.id));
    const rest = [...games].sort((a, b) => b.sortWeight - a.sortWeight).filter((g) => !ids.has(g.id));
    return [...featured, ...rest].slice(0, 8);
  }, [featured, games]);

  const hot = useMemo(() => [...games].sort((a, b) => b.heat - a.heat).slice(0, 5), [games]);
  const maxHeat = hot[0]?.heat ?? 1;

  const [posterOpen, setPosterOpen] = useState(false);
  const [posterData, setPosterData] = useState<PosterData | null>(null);
  const [adLoading, setAdLoading] = useState(false);

  const handleWatchAd = async () => {
    setAdLoading(true);
    try {
      const ad = await services.ads.showRewarded("coins");
      if (!ad.completed) {
        notifications.show({ message: t("home.ad.incomplete"), color: "orange" });
        return;
      }
      const before = useAppStore.getState().wallet.coins;
      const account = await services.wallet.claimAdReward("coins");
      await refreshWallet();
      notifications.show({
        message: t("home.ad.success", { coins: Math.max(0, account.coins - before) }),
        color: "teal",
      });
    } catch (err) {
      notifications.show({ message: t("home.ad.failed", { error: String(err) }), color: "red" });
    } finally {
      setAdLoading(false);
    }
  };

  const openSamplePoster = async () => {
    const state = useAppStore.getState();
    const playedId = state.recent[0]?.gameId;
    const rawGame = (playedId ? getGame(playedId) : undefined) ?? games.find((g) => g.featured) ?? games[0];
    const game = gameById.get(rawGame.id) ?? rawGame;
    const score = state.bests[game.id] ?? 0;
    const inviteCode = state.identity?.inviteCode ?? "FUNGAME";
    const share = await services.share.createShare({ gameId: game.id, score, locale }).catch(() => null);
    setPosterData({
      gameId: game.id,
      gameTitle: game.title,
      gameSubtitle: game.subtitle,
      coverUrl: new URL(assetUrl(game.cover), window.location.href).href,
      accent: game.accent,
      accent2: game.accent2,
      score,
      scoreUnit: game.scoring.unit ?? t("poster.defaultUnit"),
      isRecord: score > 0,
      best: score,
      rank: 0,
      nickname: identity?.nickname ?? t("common.player"),
      inviteCode,
      inviteUrl: share?.url ?? "",
      date: new Date().toLocaleDateString(locale === "en" ? "en-US" : "zh-CN"),
      platform: platform.name,
      locale,
    });
    setPosterOpen(true);
  };

  const rewardCoins = config?.adRewardCoins ?? 60;
  const shareCoins = config?.shareRewardCoins ?? 50;

  return (
    <Container size="xl" px={{ base: "md", md: "xl" }} py={{ base: "md", md: "xl" }}>
      <Stack gap="xl">
        {/* Hero 主打游戏 */}
        <Paper
          radius={24}
          style={{
            position: "relative",
            overflow: "hidden",
            border: `1px solid ${SURFACE_BORDER}`,
            minHeight: 380,
            background: SURFACE,
          }}
        >
          <Box pos="absolute" inset={0}>
            <CoverImage
              src={heroUrl(hero.cover)}
              alt={hero.title}
              title={hero.title}
              accent={hero.accent}
              accent2={hero.accent2}
              height="100%"
            />
          </Box>
          <Box
            pos="absolute"
            inset={0}
            style={{
              background:
                "linear-gradient(90deg, rgba(6,10,20,0.96) 0%, rgba(6,10,20,0.82) 38%, rgba(6,10,20,0.18) 78%, rgba(6,10,20,0.35) 100%)",
            }}
          />
          <Stack
            pos="relative"
            gap="sm"
            p={{ base: "lg", md: 40 }}
            maw={{ base: "100%", md: 620 }}
            justify="center"
            style={{ minHeight: 380 }}
          >
            <Group gap="xs">
              <Badge variant="gradient" gradient={{ from: "violet", to: "cyan", deg: 90 }} size="md">
                {t("home.featured")}
              </Badge>
              <Badge variant="light" color="violet" size="md">
                {hero.categories.map((c) => getCategoryName(c, locale)).join(" · ")}
              </Badge>
            </Group>
            <Text fz={{ base: 32, md: 46 }} fw={900} lh={1.08} style={GRADIENT_TEXT("#c4b5fd", "#67e8f9")}>
              {hero.title}
            </Text>
            <Text size="md" fw={600} c="gray.3">
              {hero.subtitle} · {hero.tags.slice(0, 3).join(" / ")}
            </Text>
            <Text size="sm" c="dimmed" lineClamp={3}>
              {hero.description}
            </Text>
            <Group gap="sm" mt="sm">
              <Button
                size="md"
                radius="xl"
                leftSection={<IconPlayerPlay size={18} />}
                onClick={() => navigate(`/play/${hero.id}`)}
              >
                {t("home.playNow")}
              </Button>
              <Button
                size="md"
                radius="xl"
                variant="light"
                color="gray"
                onClick={() => navigate(`/games/${hero.id}`)}
              >
                {t("home.details")}
              </Button>
            </Group>
            {featured.length > 1 && (
              <Group gap={8} mt="xs">
                {featured.map((g, idx) => (
                  <UnstyledButton key={g.id} onClick={() => setHeroIndex(idx)}>
                    <Badge
                      variant={idx === heroIndex ? "filled" : "outline"}
                      color={idx === heroIndex ? "violet" : "gray"}
                      size="sm"
                      style={{ cursor: "pointer" }}
                    >
                      {g.title}
                    </Badge>
                  </UnstyledButton>
                ))}
              </Group>
            )}
          </Stack>
        </Paper>

        {/* 继续玩 */}
        {recent.length > 0 && (
          <Box>
            <SectionHeader title={t("home.recent")} subtitle={t("home.recentSubtitle")} />
            <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="md">
              {recent.slice(0, 4).map((item) => {
                const game = gameById.get(item.gameId);
                if (!game) return null;
                const best = bests[game.id];
                return (
                  <Card
                    key={item.gameId}
                    padding="sm"
                    radius="lg"
                    withBorder
                    style={{ background: SURFACE, borderColor: SURFACE_BORDER, cursor: "pointer" }}
                    onClick={() => navigate(`/play/${game.id}`)}
                  >
                    <Group gap="sm" wrap="nowrap">
                      <Box w={76} style={{ borderRadius: 10, overflow: "hidden", flexShrink: 0 }}>
                        <CoverImage
                          src={heroUrl(game.cover)}
                          alt={game.title}
                          title={game.title}
                          accent={game.accent}
                          accent2={game.accent2}
                          ratio={1}
                        />
                      </Box>
                      <Stack gap={2} style={{ minWidth: 0, flex: 1 }}>
                        <Text fw={700} size="sm" truncate>
                          {game.title}
                        </Text>
                        <Group gap={4} c="dimmed">
                          <IconClock size={12} />
                          <Text size="xs" c="dimmed">
                            {t("home.recentMeta", { time: timeAgo(item.playedAt), count: item.playCount })}
                          </Text>
                        </Group>
                        <Text size="xs" c="yellow.5" fw={600}>
                          {best !== undefined
                            ? t("home.best", { score: formatScoreValue(game, best, locale) })
                            : t("home.noScore")}
                        </Text>
                      </Stack>
                      <ThemeIcon variant="light" color="violet" radius="xl" size="md">
                        <IconPlayerPlay size={14} />
                      </ThemeIcon>
                    </Group>
                  </Card>
                );
              })}
            </SimpleGrid>
          </Box>
        )}

        {/* 分类入口 */}
        <Box>
          <SectionHeader title={t("home.categories")} subtitle={t("home.categoriesSubtitle")} />
          <SimpleGrid cols={{ base: 2, sm: 4, md: 7 }} spacing="sm">
            {GAME_CATEGORIES.map((category) => {
              const count = games.filter((g) => g.categories.includes(category.id)).length;
              if (count === 0) return null;
              return (
                <UnstyledButton
                  key={category.id}
                  onClick={() => navigate(`/games?category=${category.id}`)}
                  style={{
                    background: PANEL_BG,
                    border: `1px solid ${SURFACE_BORDER}`,
                    borderRadius: 14,
                    padding: "14px 12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <ThemeIcon variant="light" color="violet" radius="md" size="lg">
                    {CATEGORY_ICON[category.id]}
                  </ThemeIcon>
                  <Text fw={700} size="sm">
                    {getCategoryName(category.id, locale)}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {t("common.games", { n: count })}
                  </Text>
                </UnstyledButton>
              );
            })}
          </SimpleGrid>
        </Box>

        {/* 今日推荐 */}
        <Box>
          <SectionHeader
            title={t("home.recommended")}
            subtitle={t("home.recommendedSubtitle")}
            actionLabel={t("home.allGames")}
            onAction={() => navigate("/games")}
          />
          <SimpleGrid cols={{ base: 2, sm: 2, md: 3, lg: 4 }} spacing="md">
            {recommended.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </SimpleGrid>
        </Box>

        {/* 热门榜 + 活动中心 */}
        <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="lg">
          <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
            <SectionHeader
              title={t("home.hot")}
              subtitle={t("home.hotSubtitle")}
              actionLabel={t("home.fullRanking")}
              onAction={() => navigate("/rankings")}
            />
            <Stack gap="sm">
              {hot.map((game, idx) => (
                <Group
                  key={game.id}
                  gap="sm"
                  wrap="nowrap"
                  style={{ cursor: "pointer" }}
                  onClick={() => navigate(`/games/${game.id}`)}
                >
                  <Text
                    w={26}
                    ta="center"
                    fw={900}
                    fz="lg"
                    c={idx === 0 ? "yellow.4" : idx === 1 ? "gray.3" : idx === 2 ? "orange.4" : "dimmed"}
                  >
                    {idx + 1}
                  </Text>
                  <Box w={72} style={{ borderRadius: 10, overflow: "hidden", flexShrink: 0 }}>
                    <CoverImage
                      src={heroUrl(game.cover)}
                      alt={game.title}
                      title={game.title}
                      accent={game.accent}
                      accent2={game.accent2}
                      ratio={16 / 10}
                    />
                  </Box>
                  <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
                    <Group justify="space-between" gap="xs" wrap="nowrap">
                      <Text fw={700} size="sm" truncate>
                        {game.title}
                      </Text>
                      <Group gap={3} wrap="nowrap">
                        <IconFlame size={14} color="#fb923c" />
                        <Text size="xs" c="orange.4" fw={600}>
                          {game.heat}
                        </Text>
                      </Group>
                    </Group>
                    <Progress value={(game.heat / maxHeat) * 100} size="xs" color="violet" radius="xl" />
                  </Stack>
                  <Group gap={3} wrap="nowrap">
                    <IconStarFilled size={13} color="#fbbf24" />
                    <Text size="xs" fw={600}>
                      {game.rating.toFixed(1)}
                    </Text>
                  </Group>
                </Group>
              ))}
            </Stack>
          </Paper>

          <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
            <SectionHeader title={t("home.events")} subtitle={t("home.eventsSubtitle")} />
            <Stack gap="sm">
              <Paper
                radius="md"
                p="md"
                style={{ background: "linear-gradient(135deg, rgba(250,204,21,0.14), rgba(249,115,22,0.08))", border: "1px solid rgba(250,204,21,0.2)" }}
              >
                <Group justify="space-between" wrap="nowrap" gap="sm">
                  <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                    <ThemeIcon size={42} radius="md" variant="light" color="yellow">
                      <IconCoins size={22} />
                    </ThemeIcon>
                    <Box style={{ minWidth: 0 }}>
                      <Text fw={700} size="sm">
                        {t("home.ad.title")}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {t("home.ad.desc", { coins: rewardCoins })}
                      </Text>
                    </Box>
                  </Group>
                  <Button size="xs" radius="xl" color="yellow" variant="filled" loading={adLoading} onClick={handleWatchAd}>
                    {t("home.ad.cta")}
                  </Button>
                </Group>
              </Paper>

              <Paper
                radius="md"
                p="md"
                style={{ background: "linear-gradient(135deg, rgba(20,184,166,0.14), rgba(6,182,212,0.08))", border: "1px solid rgba(20,184,166,0.2)" }}
              >
                <Group justify="space-between" wrap="nowrap" gap="sm">
                  <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                    <ThemeIcon size={42} radius="md" variant="light" color="teal">
                      <IconShare3 size={22} />
                    </ThemeIcon>
                    <Box style={{ minWidth: 0 }}>
                      <Text fw={700} size="sm">
                        {t("home.share.title")}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {t("home.share.desc", { coins: shareCoins })}
                      </Text>
                    </Box>
                  </Group>
                  <Button
                    size="xs"
                    radius="xl"
                    color="teal"
                    variant="light"
                    onClick={() => useShareStore.getState().open()}
                  >
                    {t("home.share.cta")}
                  </Button>
                </Group>
              </Paper>

              <Paper
                radius="md"
                p="md"
                style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.16), rgba(236,72,153,0.08))", border: "1px solid rgba(139,92,246,0.22)" }}
              >
                <Group justify="space-between" wrap="nowrap" gap="sm">
                  <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                    <ThemeIcon size={42} radius="md" variant="light" color="violet">
                      <IconPhoto size={22} />
                    </ThemeIcon>
                    <Box style={{ minWidth: 0 }}>
                      <Text fw={700} size="sm">
                        {t("home.poster.title")}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {t("home.poster.desc")}
                      </Text>
                    </Box>
                  </Group>
                  <Button size="xs" radius="xl" variant="light" color="violet" onClick={() => void openSamplePoster()}>
                    {t("home.poster.cta")}
                  </Button>
                </Group>
              </Paper>
            </Stack>
            {identity && (
              <Text size="xs" c="dimmed" mt="sm">
                {t("home.identity", {
                  nickname: identity.nickname,
                  code: identity.inviteCode,
                  coins: wallet.coins,
                  status: booted ? t("home.statusSynced") : t("home.statusBooting"),
                })}
              </Text>
            )}
          </Paper>
        </SimpleGrid>
      </Stack>

      <PosterModal opened={posterOpen} data={posterData} onClose={() => setPosterOpen(false)} />
    </Container>
  );
}

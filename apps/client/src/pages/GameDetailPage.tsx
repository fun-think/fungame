import { useEffect, useState } from "react";
import {
  Alert,
  Avatar,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconAlertCircle,
  IconArrowLeft,
  IconDeviceDesktop,
  IconEye,
  IconFlame,
  IconHeart,
  IconHeartFilled,
  IconKeyboard,
  IconPhoto,
  IconPlayerPlay,
  IconShare3,
  IconStarFilled,
  IconTrophy,
} from "@tabler/icons-react";
import { useNavigate, useParams } from "react-router-dom";
import {
  GAMES,
  formatScoreValue,
  getCategoryName,
  getGame,
} from "@fungame/game-registry";
import type { GameInput, LeaderboardEntry } from "@fungame/shared-types";
import { CoverImage } from "../components/CoverImage";
import { assetUrl, services } from "../lib/services";
import { timeAgo } from "../lib/format";
import { useAppStore } from "../store/appStore";
import { useShareStore } from "../store/dialogStore";
import { GRADIENT_TEXT, PANEL_BG, SURFACE, SURFACE_BORDER } from "../theme";
import { NotFoundPage } from "./NotFoundPage";

const INPUT_LABEL: Record<GameInput, string> = {
  keyboard: "键盘",
  mouse: "鼠标",
  touch: "触屏",
  gamepad: "手柄",
};

export function GameDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const game = getGame(id);

  const bests = useAppStore((s) => s.bests);
  const favorites = useAppStore((s) => s.favorites);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);

  const [playCount, setPlayCount] = useState(0);
  const [myRank, setMyRank] = useState<LeaderboardEntry | null>(null);
  const [top, setTop] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    if (!game) return;
    let cancelled = false;
    const load = async () => {
      try {
        setPlayCount(await services.progress.getPlayCount(game.id));
        if (game.scoring.type !== "none") {
          const [rank, entries] = await Promise.all([
            services.leaderboard.myRank(game.id, "all"),
            services.leaderboard.top(game.id, "all", 5),
          ]);
          if (!cancelled) {
            setMyRank(rank);
            setTop(entries);
          }
        } else {
          setMyRank(null);
          setTop([]);
        }
      } catch (err) {
        console.error("[fungame] 详情数据加载失败", err);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [game]);

  if (!game) return <NotFoundPage />;

  const best = bests[game.id];
  const isFavorite = favorites.includes(game.id);
  const hasScore = game.scoring.type !== "none";
  const related = GAMES.filter(
    (g) => g.id !== game.id && g.categories.some((c) => game.categories.includes(c)),
  )
    .sort((a, b) => b.sortWeight - a.sortWeight)
    .slice(0, 4);

  const handleFavorite = async () => {
    const next = await toggleFavorite(game.id);
    notifications.show({
      message: next.includes(game.id) ? `已收藏《${game.title}》` : `已取消收藏《${game.title}》`,
      color: next.includes(game.id) ? "pink" : "gray",
    });
  };

  const steps = game.howToPlay
    .split(/[；;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <Container size="xl" px={{ base: "md", md: "xl" }} py={{ base: "md", md: "xl" }}>
      <Stack gap="lg">
        <Button
          variant="subtle"
          color="gray"
          size="compact-md"
          leftSection={<IconArrowLeft size={16} />}
          onClick={() => navigate("/games")}
          style={{ alignSelf: "flex-start" }}
        >
          返回游戏库
        </Button>

        {/* 封面 Hero */}
        <Paper
          radius={24}
          style={{ position: "relative", overflow: "hidden", border: `1px solid ${SURFACE_BORDER}`, minHeight: 360, background: SURFACE }}
        >
          <Box pos="absolute" inset={0}>
            <CoverImage
              src={assetUrl(game.cover)}
              alt={game.title}
              title={game.title}
              accent={game.accent}
              accent2={game.accent2}
              height="100%"
            />
          </Box>
          <Box
            pos="absolute"
            inset={0}
            style={{
              background:
                "linear-gradient(90deg, rgba(6,10,20,0.96) 0%, rgba(6,10,20,0.84) 42%, rgba(6,10,20,0.25) 82%, rgba(6,10,20,0.4) 100%)",
            }}
          />
          <Stack pos="relative" gap="sm" p={{ base: "lg", md: 36 }} maw={{ base: "100%", md: 640 }} justify="center" style={{ minHeight: 360 }}>
            <Group gap="xs">
              {game.categories.map((c) => (
                <Badge key={c} variant="light" color="violet" size="md">
                  {getCategoryName(c)}
                </Badge>
              ))}
              {game.featured && (
                <Badge variant="gradient" gradient={{ from: "violet", to: "cyan", deg: 90 }} size="md">
                  编辑推荐
                </Badge>
              )}
            </Group>
            <Text fz={{ base: 30, md: 42 }} fw={900} lh={1.1} style={GRADIENT_TEXT("#c4b5fd", "#67e8f9")}>
              {game.title}
            </Text>
            <Text fw={600} c="gray.3">
              {game.subtitle}
            </Text>
            <Group gap="md" c="dimmed">
              <Group gap={4}>
                <IconStarFilled size={15} color="#fbbf24" />
                <Text size="sm" fw={600} c="gray.2">
                  {game.rating.toFixed(1)}
                </Text>
              </Group>
              <Group gap={4}>
                <IconFlame size={15} color="#fb923c" />
                <Text size="sm" c="dimmed">
                  热度 {game.heat}
                </Text>
              </Group>
              <Text size="sm" c="dimmed">
                v{game.version}
              </Text>
            </Group>
            <Text size="sm" c="dimmed" lineClamp={3}>
              {game.description}
            </Text>
            <Group gap="sm" mt="sm" wrap="wrap">
              <Button
                size="lg"
                radius="xl"
                leftSection={<IconPlayerPlay size={20} />}
                onClick={() => navigate(`/play/${game.id}`)}
              >
                开始游戏
              </Button>
              <Button
                size="lg"
                radius="xl"
                variant={isFavorite ? "filled" : "light"}
                color="pink"
                leftSection={isFavorite ? <IconHeartFilled size={18} /> : <IconHeart size={18} />}
                onClick={() => void handleFavorite()}
              >
                {isFavorite ? "已收藏" : "收藏"}
              </Button>
              <Button
                size="lg"
                radius="xl"
                variant="light"
                color="teal"
                leftSection={<IconShare3 size={18} />}
                onClick={() => useShareStore.getState().open({ gameId: game.id, score: best })}
              >
                分享有礼
              </Button>
            </Group>
          </Stack>
        </Paper>

        {game.desktopRecommended && (
          <Alert
            icon={<IconAlertCircle size={18} />}
            color="yellow"
            variant="light"
            radius="lg"
            title="桌面端体验更佳"
          >
            《{game.title}》为重型 3D 键鼠游戏，推荐在 Windows 桌面端或 Web 大屏下使用键盘鼠标游玩，移动端可能帧率较低。
          </Alert>
        )}

        {/* 数据概览 */}
        <SimpleGrid cols={{ base: 2, md: 4 }} spacing="md">
          <Paper radius="lg" p="md" withBorder style={{ background: PANEL_BG, borderColor: SURFACE_BORDER }}>
            <Text size="xs" c="dimmed">
              我的最高分
            </Text>
            <Text fz="xl" fw={900} mt={4} c="violet.3">
              {hasScore ? (best !== undefined ? formatScoreValue(game, best) : "暂无成绩") : "不计分"}
            </Text>
          </Paper>
          <Paper radius="lg" p="md" withBorder style={{ background: PANEL_BG, borderColor: SURFACE_BORDER }}>
            <Text size="xs" c="dimmed">
              我玩过次数
            </Text>
            <Text fz="xl" fw={900} mt={4}>
              {playCount} 次
            </Text>
          </Paper>
          <Paper radius="lg" p="md" withBorder style={{ background: PANEL_BG, borderColor: SURFACE_BORDER }}>
            <Text size="xs" c="dimmed">
              全服排名
            </Text>
            <Text fz="xl" fw={900} mt={4} c="cyan.3">
              {hasScore ? (myRank ? `第 ${myRank.rank} 名` : "未上榜") : "—"}
            </Text>
          </Paper>
          <Paper radius="lg" p="md" withBorder style={{ background: PANEL_BG, borderColor: SURFACE_BORDER }}>
            <Text size="xs" c="dimmed">
              玩家评分
            </Text>
            <Text fz="xl" fw={900} mt={4} c="yellow.4">
              {game.rating.toFixed(1)}
            </Text>
          </Paper>
        </SimpleGrid>

        <SimpleGrid cols={{ base: 1, lg: 3 }} spacing="lg">
          {/* 左：介绍、操作、截图 */}
          <Stack gap="lg" style={{ gridColumn: "span 2" }}>
            <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
              <Text fw={800} fz="lg" mb="sm">
                游戏介绍
              </Text>
              <Text size="sm" c="gray.3" style={{ lineHeight: 1.8 }}>
                {game.description}
              </Text>
              <Group gap="xs" mt="md">
                {game.tags.map((tag) => (
                  <Badge key={tag} variant="light" color="gray" size="sm">
                    #{tag}
                  </Badge>
                ))}
              </Group>
            </Paper>

            <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
              <Group justify="space-between" mb="sm" wrap="wrap" gap="xs">
                <Text fw={800} fz="lg">
                  操作说明
                </Text>
                <Group gap="xs">
                  {game.input.map((inp) => (
                    <Badge
                      key={inp}
                      variant="light"
                      color="cyan"
                      size="sm"
                      leftSection={inp === "keyboard" ? <IconKeyboard size={12} /> : undefined}
                    >
                      {INPUT_LABEL[inp]}
                    </Badge>
                  ))}
                  <Badge variant="light" color="violet" size="sm">
                    {game.orientation === "landscape" ? "横屏" : game.orientation === "portrait" ? "竖屏" : "任意方向"}
                  </Badge>
                </Group>
              </Group>
              <Stack gap="xs">
                {steps.map((step, idx) => (
                  <Group key={idx} gap="sm" wrap="nowrap" align="flex-start">
                    <ThemeIcon size={22} radius="xl" variant="light" color="violet" style={{ flexShrink: 0, marginTop: 2 }}>
                      <Text fz={11} fw={800}>
                        {idx + 1}
                      </Text>
                    </ThemeIcon>
                    <Text size="sm" c="gray.3" style={{ lineHeight: 1.7 }}>
                      {step}
                    </Text>
                  </Group>
                ))}
              </Stack>
              <Box mt="md" p="sm" style={{ background: PANEL_BG, borderRadius: 10 }}>
                <Group gap="xs" c="dimmed">
                  <IconTrophy size={14} />
                  <Text size="xs" c="dimmed">
                    计分规则：
                    {game.scoring.type === "none"
                      ? "对弈类游戏，不计入分数排行榜"
                      : game.scoring.type === "low"
                        ? `用时/数值越低越好${game.scoring.unit ? `（单位：${game.scoring.unit}）` : ""}`
                        : game.scoring.type === "progress"
                          ? `按进度/关卡计数，越高越好${game.scoring.unit ? `（单位：${game.scoring.unit}）` : ""}`
                          : `分数越高越好${game.scoring.unit ? `（单位：${game.scoring.unit}）` : ""}`}
                  </Text>
                </Group>
              </Box>
            </Paper>

            <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
              <Group gap="xs" mb="sm">
                <IconPhoto size={18} color="#a78bfa" />
                <Text fw={800} fz="lg">
                  游戏截图
                </Text>
              </Group>
              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                {game.screenshots.map((shot, idx) => (
                  <Box key={shot} style={{ borderRadius: 12, overflow: "hidden", border: `1px solid ${SURFACE_BORDER}` }}>
                    <CoverImage
                      src={assetUrl(shot)}
                      alt={`${game.title} 截图 ${idx + 1}`}
                      title={`${game.title} ${idx + 1}`}
                      accent={game.accent}
                      accent2={game.accent2}
                      ratio={16 / 9}
                    />
                  </Box>
                ))}
              </SimpleGrid>
            </Paper>
          </Stack>

          {/* 右：排行榜 + 同类推荐 */}
          <Stack gap="lg">
            <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
              <Group justify="space-between" mb="sm" wrap="nowrap">
                <Group gap="xs">
                  <IconTrophy size={18} color="#fbbf24" />
                  <Text fw={800} fz="lg">
                    排行榜 TOP5
                  </Text>
                </Group>
                {hasScore && (
                  <Button
                    variant="subtle"
                    color="violet"
                    size="compact-xs"
                    leftSection={<IconEye size={14} />}
                    onClick={() => navigate(`/rankings?game=${game.id}`)}
                  >
                    查看全部
                  </Button>
                )}
              </Group>
              {!hasScore ? (
                <Text size="sm" c="dimmed">
                  该游戏为对弈玩法，不参与分数排行。
                </Text>
              ) : top.length === 0 ? (
                <Text size="sm" c="dimmed">
                  暂无排行数据，快来抢占榜首！
                </Text>
              ) : (
                <Stack gap={8}>
                  {top.map((entry) => (
                    <Group
                      key={entry.userId}
                      justify="space-between"
                      wrap="nowrap"
                      p={8}
                      style={{
                        borderRadius: 10,
                        background: entry.isMe ? "rgba(139,92,246,0.16)" : PANEL_BG,
                      }}
                    >
                      <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
                        <Text
                          w={22}
                          ta="center"
                          fw={900}
                          c={entry.rank === 1 ? "yellow.4" : entry.rank === 2 ? "gray.3" : entry.rank === 3 ? "orange.4" : "dimmed"}
                        >
                          {entry.rank}
                        </Text>
                        <Avatar size={28} radius="xl" color={entry.avatarColor ?? "violet"}>
                          {entry.nickname.slice(0, 1)}
                        </Avatar>
                        <Box style={{ minWidth: 0 }}>
                          <Text size="sm" fw={600} truncate>
                            {entry.nickname}
                            {entry.isMe ? "（我）" : ""}
                          </Text>
                          <Text size="xs" c="dimmed">
                            {timeAgo(entry.updatedAt)}
                          </Text>
                        </Box>
                      </Group>
                      <Text size="sm" fw={800} c="violet.3" style={{ flexShrink: 0 }}>
                        {formatScoreValue(game, entry.score)}
                      </Text>
                    </Group>
                  ))}
                </Stack>
              )}
            </Paper>

            <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
              <Text fw={800} fz="lg" mb="sm">
                同类推荐
              </Text>
              {related.length === 0 ? (
                <Text size="sm" c="dimmed">
                  暂无同类游戏
                </Text>
              ) : (
                <Stack gap="sm">
                  {related.map((item) => (
                    <Card
                      key={item.id}
                      padding="xs"
                      radius="md"
                      withBorder
                      style={{ background: PANEL_BG, borderColor: SURFACE_BORDER, cursor: "pointer" }}
                      onClick={() => navigate(`/games/${item.id}`)}
                    >
                      <Group gap="sm" wrap="nowrap">
                        <Box w={72} style={{ borderRadius: 8, overflow: "hidden", flexShrink: 0 }}>
                          <CoverImage
                            src={assetUrl(item.cover)}
                            alt={item.title}
                            title={item.title}
                            accent={item.accent}
                            accent2={item.accent2}
                            ratio={16 / 10}
                          />
                        </Box>
                        <Box style={{ flex: 1, minWidth: 0 }}>
                          <Text size="sm" fw={700} truncate>
                            {item.title}
                          </Text>
                          <Group gap={4}>
                            <IconStarFilled size={11} color="#fbbf24" />
                            <Text size="xs" c="dimmed">
                              {item.rating.toFixed(1)} · {getCategoryName(item.categories[0])}
                            </Text>
                          </Group>
                        </Box>
                        <IconDeviceDesktop size={16} color="#6b7280" style={{ display: item.desktopRecommended ? "block" : "none" }} />
                      </Group>
                    </Card>
                  ))}
                </Stack>
              )}
            </Paper>
          </Stack>
        </SimpleGrid>
      </Stack>
    </Container>
  );
}
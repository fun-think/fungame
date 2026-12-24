import { useCallback, useEffect, useState } from "react";
import {
  Avatar,
  Badge,
  Box,
  Button,
  Container,
  Group,
  Modal,
  Paper,
  SimpleGrid,
  Stack,
  Tabs,
  Text,
  TextInput,
  ThemeIcon,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconCheck,
  IconCloud,
  IconCloudUpload,
  IconCoins,
  IconCopy,
  IconEdit,
  IconGift,
  IconHeart,
  IconLink,
  IconRefresh,
  IconShare3,
  IconUser,
  IconUsers,
  IconVideo,
} from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import { getGame } from "@fungame/game-registry";
import type { InviteRecord, SaveRecord, WalletTransaction } from "@fungame/shared-types";
import { GameCard } from "../components/GameCard";
import { services } from "../lib/services";
import { formatDateTime, timeAgo } from "../lib/format";
import { useAppStore } from "../store/appStore";
import { useShareStore } from "../store/dialogStore";
import { GRADIENT_TEXT, PANEL_BG, SURFACE, SURFACE_BORDER } from "../theme";

export function ProfilePage() {
  const navigate = useNavigate();
  const identity = useAppStore((s) => s.identity);
  const wallet = useAppStore((s) => s.wallet);
  const totalPlays = useAppStore((s) => s.totalPlays);
  const bests = useAppStore((s) => s.bests);
  const favorites = useAppStore((s) => s.favorites);
  const setIdentity = useAppStore((s) => s.setIdentity);
  const refreshWallet = useAppStore((s) => s.refreshWallet);
  const refreshProgress = useAppStore((s) => s.refreshProgress);

  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [saves, setSaves] = useState<SaveRecord[]>([]);
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [adLoading, setAdLoading] = useState(false);
  const [nicknameOpen, setNicknameOpen] = useState(false);
  const [nicknameInput, setNicknameInput] = useState("");
  const [savingNickname, setSavingNickname] = useState(false);
  const [binding, setBinding] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const reload = useCallback(async () => {
    try {
      const [tx, saveList, inviteList] = await Promise.all([
        services.wallet.transactions(12),
        services.saves.list(),
        services.share.myInvites(),
      ]);
      setTransactions(tx);
      setSaves(saveList);
      setInvites(inviteList);
    } catch (err) {
      console.error("[fungame] 个人中心数据加载失败", err);
    }
  }, []);

  useEffect(() => {
    void reload();
    void refreshProgress();
  }, [reload, refreshProgress]);

  const handleCopyCode = async () => {
    if (!identity) return;
    const ok = await services.platform.copyText(identity.inviteCode);
    if (ok) {
      setCopiedCode(true);
      notifications.show({ message: "邀请码已复制", color: "teal" });
      window.setTimeout(() => setCopiedCode(false), 1600);
    }
  };

  const openNicknameModal = () => {
    setNicknameInput(identity?.nickname ?? "");
    setNicknameOpen(true);
  };

  const saveNickname = async () => {
    const trimmed = nicknameInput.trim();
    if (trimmed.length < 2 || trimmed.length > 12) {
      notifications.show({ message: "昵称长度需为 2~12 个字符", color: "yellow" });
      return;
    }
    setSavingNickname(true);
    try {
      const next = await services.auth.updateNickname(trimmed);
      setIdentity(next);
      notifications.show({ message: "昵称已更新", color: "teal" });
      setNicknameOpen(false);
    } catch (err) {
      notifications.show({ message: `修改失败：${String(err)}`, color: "red" });
    } finally {
      setSavingNickname(false);
    }
  };

  const handleBind = async () => {
    setBinding(true);
    try {
      const next = await services.auth.bindAccount();
      setIdentity(next);
      notifications.show({
        message: "账号绑定成功，进度可在多端同步（模拟）",
        color: "teal",
      });
    } catch (err) {
      notifications.show({ message: `绑定失败：${String(err)}`, color: "red" });
    } finally {
      setBinding(false);
    }
  };

  const handleWatchAd = async () => {
    setAdLoading(true);
    try {
      const ad = await services.ads.showRewarded("coins");
      if (!ad.completed) {
        notifications.show({ message: "未完成观看，未获得金币", color: "orange" });
        return;
      }
      const before = useAppStore.getState().wallet.coins;
      const account = await services.wallet.claimAdReward("coins");
      await refreshWallet();
      await reload();
      notifications.show({ message: `奖励 +${Math.max(0, account.coins - before)} 金币已到账`, color: "teal" });
    } catch (err) {
      notifications.show({ message: `领取失败：${String(err)}`, color: "red" });
    } finally {
      setAdLoading(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await services.saves.sync();
      await reload();
      notifications.show({
        message: res.synced > 0 ? `已同步 ${res.synced} 个存档到云端（模拟）` : "暂无可同步的存档",
        color: res.synced > 0 ? "teal" : "gray",
      });
    } catch (err) {
      notifications.show({ message: `同步失败：${String(err)}`, color: "red" });
    } finally {
      setSyncing(false);
    }
  };

  const favoriteGames = favorites.map((id) => getGame(id)).filter((g): g is NonNullable<typeof g> => Boolean(g));
  const bestCount = Object.keys(bests).length;

  return (
    <Container size="lg" px={{ base: "md", md: "xl" }} py={{ base: "md", md: "xl" }}>
      <Stack gap="lg">
        <Box>
          <Text fz={{ base: 26, md: 34 }} fw={900} lh={1.15} style={GRADIENT_TEXT("#c4b5fd", "#67e8f9")}>
            个人中心
          </Text>
          <Text size="sm" c="dimmed" mt={6}>
            身份、金币、云存档与邀请记录都在这里
          </Text>
        </Box>

        {/* 身份卡 */}
        <Paper
          radius="lg"
          p="lg"
          withBorder
          style={{
            background: "linear-gradient(135deg, rgba(139,92,246,0.2), rgba(6,182,212,0.12)), #0d1322",
            borderColor: "rgba(139,92,246,0.3)",
          }}
        >
          <Group justify="space-between" wrap="wrap" gap="lg">
            <Group gap="md" wrap="nowrap">
              <Avatar size={68} radius="xl" variant="gradient" gradient={{ from: "violet", to: "cyan", deg: 135 }}>
                <IconUser size={34} />
              </Avatar>
              <Box>
                <Group gap="xs" wrap="wrap">
                  <Text fw={900} fz="xl">
                    {identity?.nickname ?? "玩家"}
                  </Text>
                  {identity?.bound ? (
                    <Badge size="sm" variant="light" color="teal" leftSection={<IconLink size={12} />}>
                      已绑定
                    </Badge>
                  ) : (
                    <Badge size="sm" variant="light" color="gray">
                      游客身份
                    </Badge>
                  )}
                </Group>
                <Text size="xs" c="dimmed" mt={2}>
                  ID：{identity?.userId ?? "-"} · 注册于 {identity ? formatDateTime(identity.createdAt) : "-"}
                </Text>
                <Group gap="xs" mt="xs">
                  <Badge variant="light" color="violet" leftSection={<IconGift size={12} />} ff="monospace" size="md">
                    邀请码 {identity?.inviteCode ?? "······"}
                  </Badge>
                  <Button
                    size="compact-xs"
                    variant="subtle"
                    color="gray"
                    leftSection={copiedCode ? <IconCheck size={12} /> : <IconCopy size={12} />}
                    onClick={() => void handleCopyCode()}
                  >
                    复制
                  </Button>
                </Group>
              </Box>
            </Group>
            <Group gap="sm">
              <Button variant="light" color="violet" leftSection={<IconEdit size={16} />} onClick={openNicknameModal}>
                修改昵称
              </Button>
              {!identity?.bound && (
                <Button variant="light" color="teal" leftSection={<IconLink size={16} />} loading={binding} onClick={() => void handleBind()}>
                  绑定账号
                </Button>
              )}
              <Button
                variant="light"
                color="gray"
                leftSection={<IconShare3 size={16} />}
                onClick={() => useShareStore.getState().open()}
              >
                分享有礼
              </Button>
            </Group>
          </Group>
        </Paper>

        {/* 钱包统计 */}
        <SimpleGrid cols={{ base: 2, md: 4 }} spacing="md">
          <Paper radius="lg" p="md" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
            <Group justify="space-between">
              <Box>
                <Text size="xs" c="dimmed">
                  金币余额
                </Text>
                <Text fz="2xl" fw={900} c="yellow.4">
                  {wallet.coins}
                </Text>
              </Box>
              <ThemeIcon size={42} radius="md" variant="light" color="yellow">
                <IconCoins size={22} />
              </ThemeIcon>
            </Group>
          </Paper>
          <Paper radius="lg" p="md" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
            <Group justify="space-between">
              <Box>
                <Text size="xs" c="dimmed">
                  观看激励广告
                </Text>
                <Text fz="2xl" fw={900}>
                  {wallet.adsWatched} 次
                </Text>
              </Box>
              <ThemeIcon size={42} radius="md" variant="light" color="violet">
                <IconVideo size={22} />
              </ThemeIcon>
            </Group>
          </Paper>
          <Paper radius="lg" p="md" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
            <Group justify="space-between">
              <Box>
                <Text size="xs" c="dimmed">
                  成功邀请
                </Text>
                <Text fz="2xl" fw={900}>
                  {wallet.invites} 人
                </Text>
              </Box>
              <ThemeIcon size={42} radius="md" variant="light" color="teal">
                <IconUsers size={22} />
              </ThemeIcon>
            </Group>
          </Paper>
          <Paper radius="lg" p="md" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
            <Group justify="space-between">
              <Box>
                <Text size="xs" c="dimmed">
                  游玩 / 成绩游戏
                </Text>
                <Text fz="2xl" fw={900}>
                  {totalPlays} / {bestCount}
                </Text>
              </Box>
              <ThemeIcon size={42} radius="md" variant="light" color="cyan">
                <IconRefresh size={22} />
              </ThemeIcon>
            </Group>
          </Paper>
        </SimpleGrid>

        <Group justify="space-between" wrap="wrap" gap="sm">
          <Button
            variant="gradient"
            gradient={{ from: "yellow", to: "orange", deg: 90 }}
            leftSection={<IconCoins size={18} />}
            loading={adLoading}
            onClick={() => void handleWatchAd()}
          >
            看广告领金币
          </Button>
          <Button variant="light" color="cyan" leftSection={<IconCloudUpload size={18} />} loading={syncing} onClick={() => void handleSync()}>
            立即同步云端存档
          </Button>
        </Group>

        {/* 明细 Tabs */}
        <Paper radius="lg" p="md" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Tabs defaultValue="transactions" color="violet">
            <Tabs.List>
              <Tabs.Tab value="transactions" leftSection={<IconCoins size={15} />}>
                金币明细
              </Tabs.Tab>
              <Tabs.Tab value="saves" leftSection={<IconCloud size={15} />}>
                云端存档 ({saves.length})
              </Tabs.Tab>
              <Tabs.Tab value="invites" leftSection={<IconUsers size={15} />}>
                邀请记录 ({invites.length})
              </Tabs.Tab>
            </Tabs.List>

            <Tabs.Panel value="transactions" pt="md">
              {transactions.length === 0 ? (
                <Text size="sm" c="dimmed" py="md">
                  暂无金币记录，玩一局游戏或看广告即可获得金币。
                </Text>
              ) : (
                <Stack gap={6}>
                  {transactions.map((tx) => (
                    <Group key={tx.id} justify="space-between" wrap="nowrap" p={8} style={{ borderRadius: 10, background: PANEL_BG }}>
                      <Box style={{ minWidth: 0 }}>
                        <Text size="sm" fw={600} truncate>
                          {tx.reason}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {formatDateTime(tx.at)}
                        </Text>
                      </Box>
                      <Text fw={800} c={tx.amount >= 0 ? "yellow.4" : "red.4"} style={{ flexShrink: 0 }}>
                        {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                      </Text>
                    </Group>
                  ))}
                </Stack>
              )}
            </Tabs.Panel>

            <Tabs.Panel value="saves" pt="md">
              {saves.length === 0 ? (
                <Text size="sm" c="dimmed" py="md">
                  还没有云存档。支持存档的游戏（如 FPS 生存、恐怖洋馆等）会在游玩过程中自动保存。
                </Text>
              ) : (
                <Stack gap={8}>
                  {saves.map((save) => {
                    const game = getGame(save.gameId);
                    return (
                      <Group key={save.gameId} justify="space-between" wrap="nowrap" p="sm" style={{ borderRadius: 10, background: PANEL_BG }}>
                        <Box style={{ minWidth: 0 }}>
                          <Text size="sm" fw={700} truncate>
                            {game?.title ?? save.gameId}
                          </Text>
                          <Text size="xs" c="dimmed">
                            版本 v{save.revision} · 更新于 {timeAgo(save.updatedAt)}
                            {save.syncedAt ? ` · 上次同步 ${timeAgo(save.syncedAt)}` : ""}
                          </Text>
                        </Box>
                        {save.syncedAt ? (
                          <Badge variant="light" color="teal" leftSection={<IconCheck size={12} />}>
                            已同步
                          </Badge>
                        ) : (
                          <Badge variant="light" color="orange">
                            待同步
                          </Badge>
                        )}
                      </Group>
                    );
                  })}
                </Stack>
              )}
            </Tabs.Panel>

            <Tabs.Panel value="invites" pt="md">
              {invites.length === 0 ? (
                <Stack gap="sm" py="md" align="flex-start">
                  <Text size="sm" c="dimmed">
                    还没有邀请记录。把邀请码或链接分享给好友，好友填写后双方都能获得金币奖励。
                  </Text>
                  <Button
                    size="xs"
                    variant="light"
                    color="teal"
                    leftSection={<IconShare3 size={14} />}
                    onClick={() => useShareStore.getState().open()}
                  >
                    去邀请好友
                  </Button>
                </Stack>
              ) : (
                <Stack gap={6}>
                  {invites.map((invite) => (
                    <Group key={`${invite.code}-${invite.at}`} justify="space-between" wrap="nowrap" p={8} style={{ borderRadius: 10, background: PANEL_BG }}>
                      <Group gap="xs" wrap="nowrap">
                        <ThemeIcon size={32} radius="xl" variant="light" color="teal">
                          <IconUsers size={16} />
                        </ThemeIcon>
                        <Box>
                          <Text size="sm" fw={600}>
                            {invite.invitedNickname}
                          </Text>
                          <Text size="xs" c="dimmed">
                            使用邀请码 {invite.code} · {formatDateTime(invite.at)}
                          </Text>
                        </Box>
                      </Group>
                      <Badge variant="light" color="yellow">
                        +{invite.reward} 金币
                      </Badge>
                    </Group>
                  ))}
                </Stack>
              )}
            </Tabs.Panel>
          </Tabs>
        </Paper>

        {/* 我的收藏 */}
        <Box>
          <Group gap="xs" mb="sm">
            <IconHeart size={18} color="#f472b6" />
            <Text fw={800} fz="lg">
              我的收藏
            </Text>
            <Badge variant="light" color="pink" size="sm">
              {favoriteGames.length}
            </Badge>
          </Group>
          {favoriteGames.length === 0 ? (
            <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
              <Text size="sm" c="dimmed">
                还没有收藏任何游戏，去游戏库看看吧。
              </Text>
              <Button mt="sm" variant="light" size="sm" onClick={() => navigate("/games")}>
                浏览游戏库
              </Button>
            </Paper>
          ) : (
            <SimpleGrid cols={{ base: 2, sm: 2, md: 3, lg: 4 }} spacing="md">
              {favoriteGames.map((game) => (
                <GameCard key={game.id} game={game} />
              ))}
            </SimpleGrid>
          )}
        </Box>
      </Stack>

      <Modal opened={nicknameOpen} onClose={() => setNicknameOpen(false)} title="修改昵称" centered size="sm">
        <Stack gap="md">
          <TextInput
            label="新昵称"
            placeholder="2~12 个字符"
            value={nicknameInput}
            onChange={(e) => setNicknameInput(e.currentTarget.value)}
            maxLength={12}
            autoFocus
          />
          <Group justify="flex-end" gap="sm">
            <Button variant="subtle" color="gray" onClick={() => setNicknameOpen(false)}>
              取消
            </Button>
            <Button loading={savingNickname} onClick={() => void saveNickname()}>
              保存
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Container>
  );
}
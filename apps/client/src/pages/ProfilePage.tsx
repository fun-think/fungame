import { useCallback, useEffect, useMemo, useState } from "react";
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
import type { InviteRecord, SaveRecord, WalletTransaction } from "@fungame/shared-types";
import { GameCard } from "../components/GameCard";
import { useGames, useT } from "../i18n";
import { services } from "../lib/services";
import { formatDateTime, timeAgo } from "../lib/format";
import { useAppStore } from "../store/appStore";
import { useShareStore } from "../store/dialogStore";
import { GRADIENT_TEXT, PANEL_BG, SURFACE, SURFACE_BORDER } from "../theme";

export function ProfilePage() {
  const navigate = useNavigate();
  const { t } = useT();
  const games = useGames();
  const gameById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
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
      notifications.show({ message: t("profile.msg.codeCopied"), color: "teal" });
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
      notifications.show({ message: t("profile.msg.nickLen"), color: "yellow" });
      return;
    }
    setSavingNickname(true);
    try {
      const next = await services.auth.updateNickname(trimmed);
      setIdentity(next);
      notifications.show({ message: t("profile.msg.nickUpdated"), color: "teal" });
      setNicknameOpen(false);
    } catch (err) {
      notifications.show({ message: t("profile.msg.nickFailed", { error: String(err) }), color: "red" });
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
        message: t("profile.msg.bindSuccess"),
        color: "teal",
      });
    } catch (err) {
      notifications.show({ message: t("profile.msg.bindFailed", { error: String(err) }), color: "red" });
    } finally {
      setBinding(false);
    }
  };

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
      await reload();
      notifications.show({ message: t("profile.msg.adReward", { coins: Math.max(0, account.coins - before) }), color: "teal" });
    } catch (err) {
      notifications.show({ message: t("home.ad.failed", { error: String(err) }), color: "red" });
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
        message: res.synced > 0 ? t("profile.msg.synced", { n: res.synced }) : t("profile.msg.noSaves"),
        color: res.synced > 0 ? "teal" : "gray",
      });
    } catch (err) {
      notifications.show({ message: t("profile.msg.syncFailed", { error: String(err) }), color: "red" });
    } finally {
      setSyncing(false);
    }
  };

  const favoriteGames = favorites
    .map((id) => gameById.get(id))
    .filter((g): g is NonNullable<typeof g> => Boolean(g));
  const bestCount = Object.keys(bests).length;

  return (
    <Container size="lg" px={{ base: "md", md: "xl" }} py={{ base: "md", md: "xl" }}>
      <Stack gap="lg">
        <Box>
          <Text fz={{ base: 26, md: 34 }} fw={900} lh={1.15} style={GRADIENT_TEXT("#c4b5fd", "#67e8f9")}>
            {t("profile.title")}
          </Text>
          <Text size="sm" c="dimmed" mt={6}>
            {t("profile.subtitle")}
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
                    {identity?.nickname ?? t("common.player")}
                  </Text>
                  {identity?.bound ? (
                    <Badge size="sm" variant="light" color="teal" leftSection={<IconLink size={12} />}>
                      {t("profile.bound")}
                    </Badge>
                  ) : (
                    <Badge size="sm" variant="light" color="gray">
                      {t("profile.guest")}
                    </Badge>
                  )}
                </Group>
                <Text size="xs" c="dimmed" mt={2}>
                  {t("profile.idLine", {
                    id: identity?.userId ?? "-",
                    date: identity ? formatDateTime(identity.createdAt) : "-",
                  })}
                </Text>
                <Group gap="xs" mt="xs">
                  <Badge variant="light" color="violet" leftSection={<IconGift size={12} />} ff="monospace" size="md">
                    {t("profile.inviteCode", { code: identity?.inviteCode ?? "······" })}
                  </Badge>
                  <Button
                    size="compact-xs"
                    variant="subtle"
                    color="gray"
                    leftSection={copiedCode ? <IconCheck size={12} /> : <IconCopy size={12} />}
                    onClick={() => void handleCopyCode()}
                  >
                    {t("common.copy")}
                  </Button>
                </Group>
              </Box>
            </Group>
            <Group gap="sm">
              <Button variant="light" color="violet" leftSection={<IconEdit size={16} />} onClick={openNicknameModal}>
                {t("profile.editNickname")}
              </Button>
              {!identity?.bound && (
                <Button variant="light" color="teal" leftSection={<IconLink size={16} />} loading={binding} onClick={() => void handleBind()}>
                  {t("profile.bind")}
                </Button>
              )}
              <Button
                variant="light"
                color="gray"
                leftSection={<IconShare3 size={16} />}
                onClick={() => useShareStore.getState().open()}
              >
                {t("profile.share")}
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
                  {t("profile.coins")}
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
                  {t("profile.ads")}
                </Text>
                <Text fz="2xl" fw={900}>
                  {t("common.times", { n: wallet.adsWatched })}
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
                  {t("profile.invites")}
                </Text>
                <Text fz="2xl" fw={900}>
                  {t("common.people", { n: wallet.invites })}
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
                  {t("profile.playsScores")}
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
            {t("profile.watchAd")}
          </Button>
          <Button variant="light" color="cyan" leftSection={<IconCloudUpload size={18} />} loading={syncing} onClick={() => void handleSync()}>
            {t("profile.sync")}
          </Button>
        </Group>

        {/* 明细 Tabs */}
        <Paper radius="lg" p="md" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Tabs defaultValue="transactions" color="violet">
            <Tabs.List>
              <Tabs.Tab value="transactions" leftSection={<IconCoins size={15} />}>
                {t("profile.tab.tx")}
              </Tabs.Tab>
              <Tabs.Tab value="saves" leftSection={<IconCloud size={15} />}>
                {t("profile.tab.saves", { n: saves.length })}
              </Tabs.Tab>
              <Tabs.Tab value="invites" leftSection={<IconUsers size={15} />}>
                {t("profile.tab.invites", { n: invites.length })}
              </Tabs.Tab>
            </Tabs.List>

            <Tabs.Panel value="transactions" pt="md">
              {transactions.length === 0 ? (
                <Text size="sm" c="dimmed" py="md">
                  {t("profile.tx.empty")}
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
                  {t("profile.saves.empty")}
                </Text>
              ) : (
                <Stack gap={8}>
                  {saves.map((save) => {
                    const game = gameById.get(save.gameId);
                    return (
                      <Group key={save.gameId} justify="space-between" wrap="nowrap" p="sm" style={{ borderRadius: 10, background: PANEL_BG }}>
                        <Box style={{ minWidth: 0 }}>
                          <Text size="sm" fw={700} truncate>
                            {game?.title ?? save.gameId}
                          </Text>
                          <Text size="xs" c="dimmed">
                            {t("profile.save.meta", {
                              rev: save.revision,
                              updated: timeAgo(save.updatedAt),
                              synced: save.syncedAt ? t("profile.save.synced", { time: timeAgo(save.syncedAt) }) : "",
                            })}
                          </Text>
                        </Box>
                        {save.syncedAt ? (
                          <Badge variant="light" color="teal" leftSection={<IconCheck size={12} />}>
                            {t("profile.save.syncedBadge")}
                          </Badge>
                        ) : (
                          <Badge variant="light" color="orange">
                            {t("profile.save.pending")}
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
                    {t("profile.invites.empty")}
                  </Text>
                  <Button
                    size="xs"
                    variant="light"
                    color="teal"
                    leftSection={<IconShare3 size={14} />}
                    onClick={() => useShareStore.getState().open()}
                  >
                    {t("profile.invites.cta")}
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
                            {t("profile.invites.meta", { code: invite.code, time: formatDateTime(invite.at) })}
                          </Text>
                        </Box>
                      </Group>
                      <Badge variant="light" color="yellow">
                        {t("profile.invites.reward", { n: invite.reward })}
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
              {t("profile.favorites")}
            </Text>
            <Badge variant="light" color="pink" size="sm">
              {favoriteGames.length}
            </Badge>
          </Group>
          {favoriteGames.length === 0 ? (
            <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
              <Text size="sm" c="dimmed">
                {t("profile.favorites.empty")}
              </Text>
              <Button mt="sm" variant="light" size="sm" onClick={() => navigate("/games")}>
                {t("profile.browse")}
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

      <Modal opened={nicknameOpen} onClose={() => setNicknameOpen(false)} title={t("profile.modal.title")} centered size="sm">
        <Stack gap="md">
          <TextInput
            label={t("profile.modal.label")}
            placeholder={t("profile.modal.placeholder")}
            value={nicknameInput}
            onChange={(e) => setNicknameInput(e.currentTarget.value)}
            maxLength={12}
            autoFocus
          />
          <Group justify="flex-end" gap="sm">
            <Button variant="subtle" color="gray" onClick={() => setNicknameOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button loading={savingNickname} onClick={() => void saveNickname()}>
              {t("common.save")}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Container>
  );
}

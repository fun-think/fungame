import { useCallback, useEffect, useState } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Divider,
  Group,
  Modal,
  Paper,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconCheck, IconCopy, IconGift, IconShare3, IconUsers } from "@tabler/icons-react";
import { formatScoreValue } from "@fungame/game-registry";
import type { ShareResult } from "@fungame/shared-types";
import { useGame, useT } from "../i18n";
import { services } from "../lib/services";
import { useAppStore } from "../store/appStore";
import { useShareStore } from "../store/dialogStore";

/** 分享有礼弹窗：邀请码 / 链接分享 / 填写好友邀请码领奖励 */
export function ShareModal() {
  const opened = useShareStore((s) => s.opened);
  const options = useShareStore((s) => s.options);
  const close = useShareStore((s) => s.close);
  const identity = useAppStore((s) => s.identity);
  const config = useAppStore((s) => s.config);
  const refreshWallet = useAppStore((s) => s.refreshWallet);
  const { t, locale } = useT();
  const game = useGame(options.gameId);

  const [result, setResult] = useState<ShareResult | null>(null);
  const [inviteInput, setInviteInput] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (!opened) return;
    setCopiedField(null);
    setInviteInput(options.initialInvite?.trim().toUpperCase() ?? "");
    setResult(null);
    let cancelled = false;
    services.share
      .createShare({ gameId: options.gameId, score: options.score, locale })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch((err) => {
        console.error(err);
        notifications.show({ title: t("share.createFailed"), message: String(err), color: "red" });
      });
    return () => {
      cancelled = true;
    };
    // t 仅在错误提示中使用，语言切换由 locale 触发重新生成分享文案
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, options.gameId, options.score, options.initialInvite, locale]);

  const copy = useCallback(
    async (text: string, field: string, okMessage: string) => {
      const ok = await services.platform.copyText(text);
      if (ok) {
        setCopiedField(field);
        notifications.show({ message: okMessage, color: "teal" });
        window.setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 1800);
      } else {
        notifications.show({ message: t("share.copyFailed"), color: "red" });
      }
    },
    [t],
  );

  const handleNativeShare = async () => {
    if (!result) return;
    const ok = await services.platform.share({
      title: t("share.nativeTitle"),
      text: result.text,
      url: result.url,
    });
    if (ok) {
      notifications.show({ message: t("share.shareDone"), color: "teal" });
      services.analytics.track("share_click", { channel: "system" });
    }
  };

  const handleClaim = async () => {
    if (!inviteInput.trim()) {
      notifications.show({ message: t("share.pleaseEnter"), color: "yellow" });
      return;
    }
    setClaiming(true);
    try {
      const res = await services.share.claimInvite(inviteInput);
      if (res.ok) {
        notifications.show({ title: t("share.bindSuccess"), message: res.message, color: "teal" });
        setInviteInput("");
        await refreshWallet();
      } else {
        notifications.show({ title: t("share.bindFailTitle"), message: res.message, color: "orange" });
      }
    } catch (err) {
      notifications.show({ title: t("share.bindFail"), message: String(err), color: "red" });
    } finally {
      setClaiming(false);
    }
  };

  const shareScoreText =
    game && options.score !== undefined
      ? t("share.willShareScore", { game: game.title, score: formatScoreValue(game, options.score, locale) })
      : "";
  const rewardCoins = config?.shareRewardCoins ?? 50;

  return (
    <Modal
      opened={opened}
      onClose={close}
      title={t("share.title")}
      centered
      size="md"
      zIndex={1000}
      styles={{ content: { maxHeight: "92dvh", overflowY: "auto" } }}
    >
      <Stack gap="md">
        <Group gap="sm" wrap="nowrap">
          <ThemeIcon size={44} radius="xl" variant="gradient" gradient={{ from: "violet", to: "pink" }}>
            <IconUsers size={24} />
          </ThemeIcon>
          <Text size="sm" c="dimmed">
            {t("share.desc")}
            {shareScoreText}
          </Text>
        </Group>

        <Paper withBorder p="md" radius="md" style={{ background: "rgba(255,255,255,0.03)" }}>
          <Text size="xs" c="dimmed" mb={4}>
            {t("share.myCode")}
          </Text>
          <Group justify="space-between" wrap="nowrap">
            <Text fw={900} fz={30} ff="monospace" style={{ letterSpacing: 4 }}>
              {identity?.inviteCode ?? result?.code ?? "······"}
            </Text>
            <Group gap="xs">
              <Badge variant="light" color="yellow" leftSection={<IconGift size={12} />}>
                {t("share.reward", { coins: rewardCoins })}
              </Badge>
              <ActionIcon
                variant="light"
                color={copiedField === "code" ? "teal" : "violet"}
                size="lg"
                radius="md"
                aria-label={t("share.copyCode")}
                onClick={() =>
                  copy(identity?.inviteCode ?? result?.code ?? "", "code", t("share.codeCopied"))
                }
              >
                {copiedField === "code" ? <IconCheck size={18} /> : <IconCopy size={18} />}
              </ActionIcon>
            </Group>
          </Group>
        </Paper>

        <Stack gap={6}>
          <Text size="xs" c="dimmed">
            {t("share.inviteLink")}
          </Text>
          <Group gap="xs" wrap="nowrap">
            <TextInput
              value={result?.url ?? t("share.generating")}
              readOnly
              style={{ flex: 1 }}
              size="sm"
              aria-label={t("share.inviteLink")}
            />
            <Button
              variant="light"
              leftSection={copiedField === "link" ? <IconCheck size={16} /> : <IconCopy size={16} />}
              onClick={() => result && copy(`${result.text} ${result.url}`, "link", t("share.linkCopied"))}
              disabled={!result}
            >
              {t("common.copy")}
            </Button>
          </Group>
        </Stack>

        <Button
          variant="gradient"
          gradient={{ from: "violet", to: "cyan", deg: 90 }}
          leftSection={<IconShare3 size={18} />}
          onClick={handleNativeShare}
          disabled={!result}
          fullWidth
        >
          {t("share.shareNow")}
        </Button>

        <Divider label={t("share.enterFriend")} labelPosition="center" />

        <Group gap="xs" wrap="nowrap" align="flex-end">
          <TextInput
            placeholder={t("share.placeholder")}
            value={inviteInput}
            onChange={(e) => setInviteInput(e.currentTarget.value.toUpperCase())}
            maxLength={6}
            style={{ flex: 1 }}
            leftSection={<IconUsers size={16} />}
          />
          <Button onClick={handleClaim} loading={claiming} disabled={!inviteInput.trim()}>
            {t("share.bind")}
          </Button>
        </Group>
        <Text size="xs" c="dimmed">
          {t("share.bindNote", { coins: rewardCoins })}
        </Text>
      </Stack>
    </Modal>
  );
}

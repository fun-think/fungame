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
import { getGame } from "@fungame/game-registry";
import { formatScoreValue } from "@fungame/game-registry";
import type { ShareResult } from "@fungame/shared-types";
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
      .createShare({ gameId: options.gameId, score: options.score })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch((err) => {
        console.error(err);
        notifications.show({ title: "生成分享信息失败", message: String(err), color: "red" });
      });
    return () => {
      cancelled = true;
    };
  }, [opened, options.gameId, options.score, options.initialInvite]);

  const copy = useCallback(async (text: string, field: string, okMessage: string) => {
    const ok = await services.platform.copyText(text);
    if (ok) {
      setCopiedField(field);
      notifications.show({ message: okMessage, color: "teal" });
      window.setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 1800);
    } else {
      notifications.show({ message: "复制失败，请手动选择复制", color: "red" });
    }
  }, []);

  const handleNativeShare = async () => {
    if (!result) return;
    const ok = await services.platform.share({
      title: "趣游盒子 FunGame",
      text: result.text,
      url: result.url,
    });
    if (ok) {
      notifications.show({ message: "分享链接已复制 / 已调起系统分享", color: "teal" });
      services.analytics.track("share_click", { channel: "system" });
    }
  };

  const handleClaim = async () => {
    if (!inviteInput.trim()) {
      notifications.show({ message: "请输入好友的邀请码", color: "yellow" });
      return;
    }
    setClaiming(true);
    try {
      const res = await services.share.claimInvite(inviteInput);
      if (res.ok) {
        notifications.show({ title: "邀请码绑定成功", message: res.message, color: "teal" });
        setInviteInput("");
        await refreshWallet();
      } else {
        notifications.show({ title: "无法绑定", message: res.message, color: "orange" });
      }
    } catch (err) {
      notifications.show({ title: "绑定失败", message: String(err), color: "red" });
    } finally {
      setClaiming(false);
    }
  };

  const game = getGame(options.gameId);
  const shareScoreText =
    game && options.score !== undefined ? `我在《${game.title}》拿下 ${formatScoreValue(game, options.score)}，快来挑战我！` : null;
  const rewardCoins = config?.shareRewardCoins ?? 50;

  return (
    <Modal opened={opened} onClose={close} title="分享有礼" centered size="md" zIndex={1000}>
      <Stack gap="md">
        <Group gap="sm" wrap="nowrap">
          <ThemeIcon size={44} radius="xl" variant="gradient" gradient={{ from: "violet", to: "pink" }}>
            <IconUsers size={24} />
          </ThemeIcon>
          <Text size="sm" c="dimmed">
            把你的邀请码分享给好友，好友首次填写后双方都可获得金币奖励。
            {shareScoreText ? ` 将分享：${shareScoreText}` : ""}
          </Text>
        </Group>

        <Paper withBorder p="md" radius="md" style={{ background: "rgba(255,255,255,0.03)" }}>
          <Text size="xs" c="dimmed" mb={4}>
            我的邀请码
          </Text>
          <Group justify="space-between" wrap="nowrap">
            <Text fw={900} fz={30} ff="monospace" style={{ letterSpacing: 4 }}>
              {identity?.inviteCode ?? result?.code ?? "······"}
            </Text>
            <Group gap="xs">
              <Badge variant="light" color="yellow" leftSection={<IconGift size={12} />}>
                奖励 +{rewardCoins} 金币
              </Badge>
              <ActionIcon
                variant="light"
                color={copiedField === "code" ? "teal" : "violet"}
                size="lg"
                radius="md"
                aria-label="复制邀请码"
                onClick={() => copy(identity?.inviteCode ?? result?.code ?? "", "code", "邀请码已复制")}
              >
                {copiedField === "code" ? <IconCheck size={18} /> : <IconCopy size={18} />}
              </ActionIcon>
            </Group>
          </Group>
        </Paper>

        <Stack gap={6}>
          <Text size="xs" c="dimmed">
            邀请链接
          </Text>
          <Group gap="xs" wrap="nowrap">
            <TextInput
              value={result?.url ?? "生成中…"}
              readOnly
              style={{ flex: 1 }}
              size="sm"
              aria-label="邀请链接"
            />
            <Button
              variant="light"
              leftSection={copiedField === "link" ? <IconCheck size={16} /> : <IconCopy size={16} />}
              onClick={() => result && copy(`${result.text} ${result.url}`, "link", "邀请文案与链接已复制")}
              disabled={!result}
            >
              复制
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
          立即分享给好友
        </Button>

        <Divider label="填写好友的邀请码" labelPosition="center" />

        <Group gap="xs" wrap="nowrap" align="flex-end">
          <TextInput
            placeholder="输入 6 位邀请码"
            value={inviteInput}
            onChange={(e) => setInviteInput(e.currentTarget.value.toUpperCase())}
            maxLength={6}
            style={{ flex: 1 }}
            leftSection={<IconUsers size={16} />}
          />
          <Button onClick={handleClaim} loading={claiming} disabled={!inviteInput.trim()}>
            绑定领取
          </Button>
        </Group>
        <Text size="xs" c="dimmed">
          每位玩家只能绑定一次好友邀请码，绑定成功立即到账 {rewardCoins} 金币。
        </Text>
      </Stack>
    </Modal>
  );
}
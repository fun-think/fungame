import { useCallback, useEffect, useState } from "react";
import { Button, Center, Group, Loader, Modal, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconDownload, IconRefresh, IconShare3 } from "@tabler/icons-react";
import type { PosterData } from "@fungame/shared-types";
import { formatScoreValue } from "@fungame/game-registry";
import { getGame } from "@fungame/game-registry";
import { platform, posterFileName, services } from "../lib/services";

interface PosterModalProps {
  opened: boolean;
  onClose: () => void;
  data: PosterData | null;
}

/** 成绩海报预览弹窗：Canvas 生成 → 预览 → 保存 / 分享 */
export function PosterModal({ opened, onClose, data }: PosterModalProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const generate = useCallback(async (payload: PosterData) => {
    setLoading(true);
    setError(null);
    setUrl(null);
    setBlob(null);
    try {
      const result = await services.poster.render(payload);
      const objectUrl = URL.createObjectURL(result);
      setBlob(result);
      setUrl(objectUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (opened && data) {
      void generate(data);
    }
  }, [opened, data, generate]);

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  const handleSave = async () => {
    if (!blob || !data) return;
    setSaving(true);
    try {
      const result = await platform.saveImage(blob, posterFileName(data));
      if (result.ok) {
        notifications.show({
          title: "海报已保存",
          message: result.via === "tauri" && result.path ? `已保存到：${result.path}` : "已开始下载海报图片",
          color: "teal",
        });
      } else {
        notifications.show({ title: "保存失败", message: result.message ?? "请重试", color: "red" });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    if (!blob || !data) return;
    const game = getGame(data.gameId);
    const scoreText = game ? formatScoreValue(game, data.score) : String(data.score);
    const ok = await platform.share({
      title: "趣游盒子 · 成绩海报",
      text: `我在《${data.gameTitle}》拿下 ${scoreText}${data.isRecord ? "（新纪录）" : ""}，快来挑战我！邀请码：${data.inviteCode}`,
      blob,
      filename: posterFileName(data),
    });
    if (ok) {
      notifications.show({ message: "海报已分享 / 文案已复制", color: "teal" });
      services.analytics.track("poster_share", { gameId: data.gameId });
    }
  };

  return (
    <Modal opened={opened} onClose={onClose} title="成绩海报" centered size="lg">
      <Stack gap="md" align="center">
        {loading && (
          <Center h={420}>
            <Stack align="center" gap="sm">
              <Loader color="violet" />
              <Text size="sm" c="dimmed">
                正在绘制 1080×1440 成绩海报…
              </Text>
            </Stack>
          </Center>
        )}
        {!loading && error && (
          <Stack align="center" gap="sm" py="xl">
            <Text c="red" size="sm">
              海报生成失败：{error}
            </Text>
            {data && (
              <Button variant="light" leftSection={<IconRefresh size={16} />} onClick={() => void generate(data)}>
                重新生成
              </Button>
            )}
          </Stack>
        )}
        {!loading && !error && url && (
          <img
            src={url}
            alt="成绩海报预览"
            style={{
              width: "100%",
              maxWidth: 420,
              borderRadius: 16,
              display: "block",
              boxShadow: "0 18px 50px rgba(0,0,0,0.45)",
            }}
          />
        )}
        {!loading && !error && url && (
          <Group grow w="100%">
            <Button leftSection={<IconDownload size={18} />} onClick={handleSave} loading={saving}>
              保存海报
            </Button>
            <Button variant="light" leftSection={<IconShare3 size={18} />} onClick={handleShare}>
              分享海报
            </Button>
          </Group>
        )}
        <Text size="xs" c="dimmed">
          海报为 1080×1440 竖版；桌面端将保存到图片目录的 FunGame 文件夹，Web 端直接下载。
        </Text>
      </Stack>
    </Modal>
  );
}
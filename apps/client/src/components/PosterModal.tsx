import { useCallback, useEffect, useState } from "react";
import { Button, Center, Group, Loader, Modal, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconDownload, IconRefresh, IconShare3 } from "@tabler/icons-react";
import type { PosterData } from "@fungame/shared-types";
import { formatScoreValue, getGame } from "@fungame/game-registry";
import { useT } from "../i18n";
import { platform, posterFileName, services } from "../lib/services";

interface PosterModalProps {
  opened: boolean;
  onClose: () => void;
  data: PosterData | null;
}

/** 成绩海报预览弹窗：Canvas 生成 → 预览 → 保存 / 分享 */
export function PosterModal({ opened, onClose, data }: PosterModalProps) {
  const { t, locale } = useT();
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
          title: t("poster.savedTitle"),
          message: result.via === "tauri" && result.path ? t("poster.savedPath", { path: result.path }) : t("poster.savedDownload"),
          color: "teal",
        });
      } else {
        notifications.show({ title: t("poster.saveFailed"), message: result.message ?? t("poster.retry"), color: "red" });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    if (!blob || !data) return;
    const rawGame = getGame(data.gameId);
    const scoreText = rawGame ? formatScoreValue(rawGame, data.score, locale) : String(data.score);
    const ok = await platform.share({
      title: t("poster.shareTitle"),
      text: t("poster.shareText", {
        game: data.gameTitle,
        score: scoreText,
        record: data.isRecord ? t("poster.recordSuffix") : "",
        code: data.inviteCode,
      }),
      blob,
      filename: posterFileName(data),
    });
    if (ok) {
      notifications.show({ message: t("poster.shared"), color: "teal" });
      services.analytics.track("poster_share", { gameId: data.gameId });
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t("poster.title")}
      centered
      size="lg"
      styles={{ content: { maxHeight: "92dvh", overflowY: "auto" } }}
    >
      <Stack gap="md" align="center">
        {loading && (
          <Center h={420}>
            <Stack align="center" gap="sm">
              <Loader color="violet" />
              <Text size="sm" c="dimmed">
                {t("poster.generating")}
              </Text>
            </Stack>
          </Center>
        )}
        {!loading && error && (
          <Stack align="center" gap="sm" py="xl">
            <Text c="red" size="sm">
              {t("poster.failed", { error })}
            </Text>
            {data && (
              <Button variant="light" leftSection={<IconRefresh size={16} />} onClick={() => void generate(data)}>
                {t("poster.regenerate")}
              </Button>
            )}
          </Stack>
        )}
        {!loading && !error && url && (
          <img
            src={url}
            alt={t("poster.alt")}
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
              {t("poster.save")}
            </Button>
            <Button variant="light" leftSection={<IconShare3 size={18} />} onClick={handleShare}>
              {t("poster.share")}
            </Button>
          </Group>
        )}
        <Text size="xs" c="dimmed">
          {t("poster.hint")}
        </Text>
      </Stack>
    </Modal>
  );
}

import { useState } from "react";
import { Badge, Button, Divider, Group, Modal, Stack, Text, ThemeIcon } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconCoin,
  IconDeviceGamepad2,
  IconGift,
  IconMoodSad,
  IconPhoto,
  IconRefresh,
  IconShare3,
  IconSparkles,
  IconTrophy,
} from "@tabler/icons-react";
import type { GameMeta } from "@fungame/shared-types";
import { formatScoreValue } from "@fungame/game-registry";
import { useT } from "../i18n";
import { GRADIENT_TEXT } from "../theme";

export interface PlayResult {
  key: number;
  at: number;
  gameId: string;
  score: number;
  best: number;
  isNewRecord: boolean;
  rank: number | null;
  baseCoins: number;
  bonusCoins: number;
}

interface ResultModalProps {
  opened: boolean;
  game: GameMeta;
  result: PlayResult | null;
  onClose: () => void;
  onReplay: () => void;
  onDetail: () => void;
  onPoster: () => void;
  onShare: () => void;
  /** 播放激励广告并领取翻倍奖励，返回本次到账金币数（失败/取消返回 null） */
  onClaimDouble: () => Promise<number | null>;
}

export function ResultModal({
  opened,
  game,
  result,
  onClose,
  onReplay,
  onDetail,
  onPoster,
  onShare,
  onClaimDouble,
}: ResultModalProps) {
  const { t, locale } = useT();
  const [doubling, setDoubling] = useState(false);
  const hasScore = game.scoring.type !== "none";
  const scoreText = result ? formatScoreValue(game, result.score, locale) : "";

  const handleDouble = async () => {
    setDoubling(true);
    try {
      const gained = await onClaimDouble();
      if (gained === null) {
        notifications.show({ message: t("result.doubleIncomplete"), color: "orange" });
      } else {
        notifications.show({ message: t("result.doubleSuccess", { coins: gained }), color: "teal" });
      }
    } catch (err) {
      notifications.show({ message: t("result.claimFailed", { error: String(err) }), color: "red" });
    } finally {
      setDoubling(false);
    }
  };

  return (
    <Modal opened={opened} onClose={onClose} title={t("result.title", { title: game.title })} centered size="md">
      {result && (
        <Stack gap="md" align="center" py="xs">
          {hasScore ? (
            <>
              <Text size="xs" c="dimmed" tt="uppercase" fw={700} style={{ letterSpacing: 2 }}>
                {result.isNewRecord ? "NEW RECORD" : t("result.score")}
              </Text>
              <Text fz={52} fw={900} lh={1} style={GRADIENT_TEXT("#a78bfa", "#22d3ee")}>
                {scoreText}
              </Text>
            </>
          ) : (
            <>
              <ThemeIcon size={64} radius="xl" variant="light" color="violet">
                <IconDeviceGamepad2 size={34} />
              </ThemeIcon>
              <Text fz="xl" fw={800}>
                {t("result.over")}
              </Text>
              <Text size="sm" c="dimmed" ta="center">
                {t("result.tableNote", { title: game.title })}
              </Text>
            </>
          )}

          <Group gap="xs" justify="center">
            {hasScore && result.isNewRecord && (
              <Badge
                size="lg"
                variant="gradient"
                gradient={{ from: "yellow", to: "orange", deg: 90 }}
                leftSection={<IconSparkles size={14} />}
              >
                {t("result.newRecord")}
              </Badge>
            )}
            {hasScore && !result.isNewRecord && (
              <Badge size="lg" variant="light" color="violet" leftSection={<IconTrophy size={14} />}>
                {t("result.best", { score: formatScoreValue(game, result.best, locale) })}
              </Badge>
            )}
            {hasScore && result.rank !== null && (
              <Badge size="lg" variant="light" color="cyan" leftSection={<IconTrophy size={14} />}>
                {t("result.rank", { rank: result.rank })}
              </Badge>
            )}
            {result.baseCoins > 0 && (
              <Badge size="lg" variant="light" color="yellow" leftSection={<IconCoin size={14} />}>
                {t("result.coins", { coins: result.baseCoins })}
              </Badge>
            )}
            {result.bonusCoins > 0 && (
              <Badge size="lg" variant="light" color="yellow" leftSection={<IconGift size={14} />}>
                {t("result.bonus", { coins: result.bonusCoins })}
              </Badge>
            )}
          </Group>

          {hasScore && result.bonusCoins === 0 && (
            <Button
              fullWidth
              variant="gradient"
              gradient={{ from: "yellow", to: "orange", deg: 90 }}
              leftSection={<IconGift size={18} />}
              loading={doubling}
              onClick={handleDouble}
            >
              {t("result.doubleCta")}
            </Button>
          )}

          <Divider w="100%" />

          <Group grow w="100%">
            <Button variant="light" leftSection={<IconPhoto size={18} />} onClick={onPoster}>
              {t("result.poster")}
            </Button>
            <Button variant="light" color="teal" leftSection={<IconShare3 size={18} />} onClick={onShare}>
              {t("result.share")}
            </Button>
          </Group>
          <Group grow w="100%">
            <Button variant="subtle" color="gray" leftSection={<IconMoodSad size={18} />} onClick={onDetail}>
              {t("result.detail")}
            </Button>
            <Button leftSection={<IconRefresh size={18} />} onClick={onReplay}>
              {t("result.replay")}
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}

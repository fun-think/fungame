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
  const [doubling, setDoubling] = useState(false);
  const hasScore = game.scoring.type !== "none";
  const scoreText = result ? formatScoreValue(game, result.score) : "";

  const handleDouble = async () => {
    setDoubling(true);
    try {
      const gained = await onClaimDouble();
      if (gained === null) {
        notifications.show({ message: "未完成观看，无法领取翻倍奖励", color: "orange" });
      } else {
        notifications.show({ message: `翻倍奖励 +${gained} 金币已到账`, color: "teal" });
      }
    } catch (err) {
      notifications.show({ message: `领取失败：${String(err)}`, color: "red" });
    } finally {
      setDoubling(false);
    }
  };

  return (
    <Modal opened={opened} onClose={onClose} title={`《${game.title}》成绩结算`} centered size="md">
      {result && (
        <Stack gap="md" align="center" py="xs">
          {hasScore ? (
            <>
              <Text size="xs" c="dimmed" tt="uppercase" fw={700} style={{ letterSpacing: 2 }}>
                {result.isNewRecord ? "NEW RECORD" : "本局成绩"}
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
                对局结束
              </Text>
              <Text size="sm" c="dimmed" ta="center">
                {game.title} 为对弈类游戏，不计入分数排行榜，感谢你的游玩！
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
                新纪录！
              </Badge>
            )}
            {hasScore && !result.isNewRecord && (
              <Badge size="lg" variant="light" color="violet" leftSection={<IconTrophy size={14} />}>
                历史最高 {formatScoreValue(game, result.best)}
              </Badge>
            )}
            {hasScore && result.rank !== null && (
              <Badge size="lg" variant="light" color="cyan" leftSection={<IconTrophy size={14} />}>
                全服第 {result.rank} 名
              </Badge>
            )}
            {result.baseCoins > 0 && (
              <Badge size="lg" variant="light" color="yellow" leftSection={<IconCoin size={14} />}>
                +{result.baseCoins} 金币
              </Badge>
            )}
            {result.bonusCoins > 0 && (
              <Badge size="lg" variant="light" color="yellow" leftSection={<IconGift size={14} />}>
                翻倍奖励 +{result.bonusCoins} 金币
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
              看广告 · 金币翻倍
            </Button>
          )}

          <Divider w="100%" />

          <Group grow w="100%">
            <Button variant="light" leftSection={<IconPhoto size={18} />} onClick={onPoster}>
              生成海报
            </Button>
            <Button variant="light" color="teal" leftSection={<IconShare3 size={18} />} onClick={onShare}>
              分享有礼
            </Button>
          </Group>
          <Group grow w="100%">
            <Button variant="subtle" color="gray" leftSection={<IconMoodSad size={18} />} onClick={onDetail}>
              返回详情
            </Button>
            <Button leftSection={<IconRefresh size={18} />} onClick={onReplay}>
              再来一局
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}
import { useEffect, useState } from "react";
import { Badge, Button, Group, Modal, Paper, RingProgress, Stack, Text, ThemeIcon } from "@mantine/core";
import { IconGift, IconVideo } from "@tabler/icons-react";
import { AD_PLACEMENT_LABEL } from "@fungame/shared-types";
import { useAdStore } from "../store/dialogStore";

const AD_SECONDS = 3;

/** 模拟激励视频广告弹层（AdProvider 为 Mock 时的 Presenter） */
export function AdModal() {
  const opened = useAdStore((s) => s.opened);
  const placement = useAdStore((s) => s.placement);
  const finish = useAdStore((s) => s.finish);
  const [remaining, setRemaining] = useState(AD_SECONDS);

  useEffect(() => {
    if (!opened) return;
    setRemaining(AD_SECONDS);
    const timer = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [opened]);

  const done = remaining <= 0;
  const progress = ((AD_SECONDS - remaining) / AD_SECONDS) * 100;

  return (
    <Modal
      opened={opened}
      onClose={() => finish(false)}
      title="激励视频广告（模拟）"
      centered
      closeOnClickOutside={false}
      size="md"
      zIndex={1000}
    >
      <Stack align="center" gap="md" py="sm">
        <Paper
          w="100%"
          h={220}
          radius="lg"
          style={{
            background: "linear-gradient(135deg, rgba(124,58,237,0.35), rgba(6,182,212,0.28)), #0c1122",
            border: "1px solid rgba(255,255,255,0.08)",
            position: "relative",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Stack align="center" gap="xs">
            <ThemeIcon size={64} radius="xl" variant="light" color="violet">
              <IconVideo size={34} />
            </ThemeIcon>
            <Text fw={700}>模拟激励视频广告位</Text>
            <Text size="sm" c="dimmed">
              奖励目标：{AD_PLACEMENT_LABEL[placement]}
            </Text>
          </Stack>
          <Badge pos="absolute" top={12} right={12} variant="light" color="gray" size="sm">
            接入真实广告 SDK 后替换
          </Badge>
        </Paper>

        {done ? (
          <Stack align="center" gap={4}>
            <RingProgress
              size={92}
              thickness={8}
              roundCaps
              sections={[{ value: 100, color: "teal" }]}
              label={
                <Text ta="center" fw={800} fz="sm">
                  完成
                </Text>
              }
            />
            <Badge color="teal" variant="light">
              奖励已就绪，点击下方按钮领取
            </Badge>
          </Stack>
        ) : (
          <Stack align="center" gap={4}>
            <RingProgress
              size={92}
              thickness={8}
              roundCaps
              sections={[{ value: progress, color: "violet" }]}
              label={
                <Text ta="center" fw={800} fz="lg">
                  {remaining}s
                </Text>
              }
            />
            <Text size="sm" c="dimmed">
              广告播放中，请稍候…
            </Text>
          </Stack>
        )}

        <Group w="100%" grow>
          <Button
            variant="subtle"
            color="gray"
            onClick={() => finish(false)}
          >
            放弃奖励
          </Button>
          <Button
            leftSection={<IconGift size={18} />}
            disabled={!done}
            onClick={() => finish(true)}
          >
            领取奖励
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
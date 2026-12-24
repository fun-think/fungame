import { useEffect, useState } from "react";
import {
  Badge,
  Box,
  Container,
  Group,
  Paper,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  ThemeIcon,
} from "@mantine/core";
import {
  IconAdjustments,
  IconDeviceDesktop,
  IconDeviceGamepad2,
  IconInfoCircle,
  IconPlayerPause,
  IconSettings,
  IconVolume,
} from "@tabler/icons-react";
import type { PlatformInfo } from "@fungame/platform";
import type { GameQuality } from "@fungame/shared-types";
import { GAMES } from "@fungame/game-registry";
import { platform, services } from "../lib/services";
import { useAppStore } from "../store/appStore";
import { GRADIENT_TEXT, PANEL_BG, SURFACE, SURFACE_BORDER } from "../theme";

const QUALITY_OPTIONS: { value: GameQuality; label: string }[] = [
  { value: "low", label: "省电 / 低" },
  { value: "mid", label: "均衡 / 中" },
  { value: "high", label: "高清 / 高" },
];

export function SettingsPage() {
  const settings = useAppStore((s) => s.settings);
  const updateSetting = useAppStore((s) => s.updateSetting);
  const [info, setInfo] = useState<PlatformInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    platform
      .getInfo()
      .then((res) => {
        if (!cancelled) setInfo(res);
      })
      .catch((err) => console.error("[fungame] 获取平台信息失败", err));
    return () => {
      cancelled = true;
    };
  }, []);

  const platformLabel = info
    ? info.name === "tauri"
      ? "Windows 桌面端（Tauri）"
      : info.name === "web"
        ? "Web 浏览器"
        : info.name
    : "检测中…";

  return (
    <Container size="md" px={{ base: "md", md: "xl" }} py={{ base: "md", md: "xl" }}>
      <Stack gap="lg">
        <Box>
          <Text fz={{ base: 26, md: 34 }} fw={900} lh={1.15} style={GRADIENT_TEXT("#c4b5fd", "#67e8f9")}>
            设置
          </Text>
          <Text size="sm" c="dimmed" mt={6}>
            音效、画质与平台信息
          </Text>
        </Box>

        <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Group gap="xs" mb="md">
            <ThemeIcon size={34} radius="md" variant="light" color="violet">
              <IconVolume size={18} />
            </ThemeIcon>
            <Text fw={800} fz="lg">
              声音与体验
            </Text>
          </Group>
          <Stack gap="md">
            <Switch
              checked={settings.muted}
              onChange={(e) => void updateSetting("muted", e.currentTarget.checked)}
              label="全局静音"
              description="进入游戏时默认静音，可在游戏运行页顶部随时切换"
              size="md"
              color="violet"
            />
            <Switch
              checked={settings.sfx}
              onChange={(e) => void updateSetting("sfx", e.currentTarget.checked)}
              label="游戏音效"
              description="开启游戏内音效与界面提示音（由各游戏自行读取）"
              size="md"
              color="violet"
            />
            <Switch
              checked={settings.vibrate}
              onChange={(e) => void updateSetting("vibrate", e.currentTarget.checked)}
              label="震动反馈"
              description="在支持的移动设备上，关键操作与结算时提供轻微震动"
              size="md"
              color="violet"
            />
            <Switch
              checked={settings.showRotateHint}
              onChange={(e) => void updateSetting("showRotateHint", e.currentTarget.checked)}
              label="横屏游玩提示"
              description="在手机竖屏进入横屏游戏时，底部提示旋转设备"
              size="md"
              color="violet"
            />
          </Stack>
        </Paper>

        <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Group gap="xs" mb="md">
            <ThemeIcon size={34} radius="md" variant="light" color="cyan">
              <IconAdjustments size={18} />
            </ThemeIcon>
            <Text fw={800} fz="lg">
              画质档位
            </Text>
          </Group>
          <Stack gap="sm">
            <SegmentedControl
              value={settings.quality}
              onChange={(value) => void updateSetting("quality", value as GameQuality)}
              data={QUALITY_OPTIONS}
              fullWidth
              color="violet"
            />
            <Text size="xs" c="dimmed">
              画质档位会通过 SDK 桥（init 命令）传递给游戏，作为渲染分辨率与特效的参考。重型 3D 游戏（FPS、恐怖洋馆、霓虹足球等）在低端设备上建议使用省电档。
            </Text>
          </Stack>
        </Paper>

        <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Group gap="xs" mb="md">
            <ThemeIcon size={34} radius="md" variant="light" color="teal">
              <IconDeviceDesktop size={18} />
            </ThemeIcon>
            <Text fw={800} fz="lg">
              平台与运行信息
            </Text>
          </Group>
          <Stack gap="sm">
            {[
              { label: "运行平台", value: platformLabel },
              { label: "应用版本", value: info?.appVersion ?? "0.1.0" },
              { label: "操作系统", value: info ? `${info.os} · ${info.arch}` : "检测中…" },
              {
                label: "数据服务模式",
                value: services.mode === "mock" ? "Mock 本地模式（离线可用）" : "HTTP 服务端模式",
              },
              { label: "数据存储位置", value: platform.isNative ? "本机应用数据（Tauri 桌面端）" : "浏览器本地存储（localStorage）" },
              { label: "已接入游戏", value: `${GAMES.length} 款` },
            ].map((row) => (
              <Group key={row.label} justify="space-between" wrap="nowrap" p="sm" style={{ borderRadius: 10, background: PANEL_BG }}>
                <Text size="sm" c="dimmed" style={{ flexShrink: 0 }}>
                  {row.label}
                </Text>
                <Text size="sm" fw={600} ta="right" style={{ wordBreak: "break-all" }}>
                  {row.value}
                </Text>
              </Group>
            ))}
          </Stack>
        </Paper>

        <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Group gap="xs" mb="sm">
            <ThemeIcon size={34} radius="md" variant="light" color="yellow">
              <IconInfoCircle size={18} />
            </ThemeIcon>
            <Text fw={800} fz="lg">
              功能预留说明
            </Text>
          </Group>
          <Stack gap="xs">
            {[
              { icon: <IconDeviceGamepad2 size={15} />, text: "激励广告：当前为模拟广告位 + Provider 接口，接入广告 SDK 后即可替换" },
              { icon: <IconPlayerPause size={15} />, text: "云端存档：支持存档的游戏自动上报，个人中心可手动同步" },
              { icon: <IconSettings size={15} />, text: "后端：可切换为 apps/server（Rust axum + SQLite）HTTP 模式" },
            ].map((item, idx) => (
              <Group key={idx} gap="xs" wrap="nowrap" align="flex-start">
                <Box c="violet.3" mt={2}>
                  {item.icon}
                </Box>
                <Text size="sm" c="dimmed" style={{ lineHeight: 1.6 }}>
                  {item.text}
                </Text>
              </Group>
            ))}
            <Badge variant="light" color="violet" mt="xs" style={{ alignSelf: "flex-start" }}>
              FunGame v0.1.0
            </Badge>
          </Stack>
        </Paper>
      </Stack>
    </Container>
  );
}
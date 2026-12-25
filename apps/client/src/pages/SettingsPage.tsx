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
  IconLanguage,
  IconPlayerPause,
  IconSettings,
  IconVolume,
} from "@tabler/icons-react";
import type { PlatformInfo } from "@fungame/platform";
import type { GameQuality, Locale } from "@fungame/shared-types";
import { GAMES } from "@fungame/game-registry";
import { useT } from "../i18n";
import { platform, services } from "../lib/services";
import { useAppStore } from "../store/appStore";
import { GRADIENT_TEXT, PANEL_BG, SURFACE, SURFACE_BORDER } from "../theme";

const QUALITY_OPTIONS: { value: GameQuality; labelKey: "settings.quality.low" | "settings.quality.mid" | "settings.quality.high" }[] = [
  { value: "low", labelKey: "settings.quality.low" },
  { value: "mid", labelKey: "settings.quality.mid" },
  { value: "high", labelKey: "settings.quality.high" },
];

export function SettingsPage() {
  const settings = useAppStore((s) => s.settings);
  const updateSetting = useAppStore((s) => s.updateSetting);
  const { t, locale } = useT();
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
      ? t("settings.platformTauri")
      : info.name === "web"
        ? t("settings.platformWeb")
        : info.name
    : t("settings.detecting");

  return (
    <Container size="md" px={{ base: "md", md: "xl" }} py={{ base: "md", md: "xl" }}>
      <Stack gap="lg">
        <Box>
          <Text fz={{ base: 26, md: 34 }} fw={900} lh={1.15} style={GRADIENT_TEXT("#c4b5fd", "#67e8f9")}>
            {t("settings.title")}
          </Text>
          <Text size="sm" c="dimmed" mt={6}>
            {t("settings.subtitle")}
          </Text>
        </Box>

        <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Group gap="xs" mb="md">
            <ThemeIcon size={34} radius="md" variant="light" color="teal">
              <IconLanguage size={18} />
            </ThemeIcon>
            <Text fw={800} fz="lg">
              {t("settings.language")}
            </Text>
          </Group>
          <Stack gap="sm">
            <SegmentedControl
              value={locale}
              onChange={(value) => void updateSetting("locale", value as Locale)}
              data={[
                { label: t("settings.lang.zh"), value: "zh" },
                { label: t("settings.lang.en"), value: "en" },
              ]}
              fullWidth
              color="violet"
            />
            <Text size="xs" c="dimmed">
              {t("settings.languageDesc")}
            </Text>
          </Stack>
        </Paper>

        <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Group gap="xs" mb="md">
            <ThemeIcon size={34} radius="md" variant="light" color="violet">
              <IconVolume size={18} />
            </ThemeIcon>
            <Text fw={800} fz="lg">
              {t("settings.sound")}
            </Text>
          </Group>
          <Stack gap="md">
            <Switch
              checked={settings.muted}
              onChange={(e) => void updateSetting("muted", e.currentTarget.checked)}
              label={t("settings.muted")}
              description={t("settings.mutedDesc")}
              size="md"
              color="violet"
            />
            <Switch
              checked={settings.sfx}
              onChange={(e) => void updateSetting("sfx", e.currentTarget.checked)}
              label={t("settings.sfx")}
              description={t("settings.sfxDesc")}
              size="md"
              color="violet"
            />
            <Switch
              checked={settings.vibrate}
              onChange={(e) => void updateSetting("vibrate", e.currentTarget.checked)}
              label={t("settings.vibrate")}
              description={t("settings.vibrateDesc")}
              size="md"
              color="violet"
            />
            <Switch
              checked={settings.showRotateHint}
              onChange={(e) => void updateSetting("showRotateHint", e.currentTarget.checked)}
              label={t("settings.rotate")}
              description={t("settings.rotateDesc")}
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
              {t("settings.quality")}
            </Text>
          </Group>
          <Stack gap="sm">
            <SegmentedControl
              value={settings.quality}
              onChange={(value) => void updateSetting("quality", value as GameQuality)}
              data={QUALITY_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) }))}
              fullWidth
              color="violet"
            />
            <Text size="xs" c="dimmed">
              {t("settings.qualityDesc")}
            </Text>
          </Stack>
        </Paper>

        <Paper radius="lg" p="lg" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Group gap="xs" mb="md">
            <ThemeIcon size={34} radius="md" variant="light" color="teal">
              <IconDeviceDesktop size={18} />
            </ThemeIcon>
            <Text fw={800} fz="lg">
              {t("settings.platform")}
            </Text>
          </Group>
          <Stack gap="sm">
            {[
              { label: t("settings.platformLabel"), value: platformLabel },
              { label: t("settings.version"), value: info?.appVersion ?? "0.1.0" },
              { label: t("settings.os"), value: info ? `${info.os} · ${info.arch}` : t("settings.detecting") },
              {
                label: t("settings.mode"),
                value: services.mode === "mock" ? t("settings.modeMock") : t("settings.modeHttp"),
              },
              {
                label: t("settings.storage"),
                value: platform.isNative ? t("settings.storageNative") : t("settings.storageWeb"),
              },
              { label: t("settings.games"), value: String(GAMES.length) },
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
              {t("settings.notes")}
            </Text>
          </Group>
          <Stack gap="xs">
            {[
              { icon: <IconDeviceGamepad2 size={15} />, text: t("settings.note.ad") },
              { icon: <IconPlayerPause size={15} />, text: t("settings.note.save") },
              { icon: <IconSettings size={15} />, text: t("settings.note.backend") },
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

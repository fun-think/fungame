import { useEffect, useRef } from "react";
import {
  ActionIcon,
  AppShell,
  Badge,
  Box,
  Button,
  Container,
  Group,
  SegmentedControl,
  Text,
  ThemeIcon,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconApps,
  IconCoins,
  IconDeviceGamepad2,
  IconHome,
  IconSettings,
  IconTrophy,
  IconUser,
} from "@tabler/icons-react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { GAMES } from "@fungame/game-registry";
import type { Locale } from "@fungame/shared-types";
import { useT } from "../i18n";
import { useAppStore } from "../store/appStore";
import { useShareStore } from "../store/dialogStore";
import { PAGE_BG, SURFACE_BORDER } from "../theme";

const NAV = [
  { to: "/", labelKey: "nav.lobby", icon: IconHome },
  { to: "/games", labelKey: "nav.games", icon: IconApps },
  { to: "/rankings", labelKey: "nav.rankings", icon: IconTrophy },
  { to: "/profile", labelKey: "nav.profile", icon: IconUser },
] as const;

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const wallet = useAppStore((s) => s.wallet);
  const booted = useAppStore((s) => s.booted);
  const updateSetting = useAppStore((s) => s.updateSetting);
  const { t, locale } = useT();
  const handledInvite = useRef<string | null>(null);

  useEffect(() => {
    if (!booted) return;
    const invite = new URLSearchParams(location.search).get("invite");
    if (invite && handledInvite.current !== invite) {
      handledInvite.current = invite;
      const gameId = location.pathname.startsWith("/games/") ? location.pathname.split("/")[2] : undefined;
      useShareStore.getState().open({ initialInvite: invite, gameId });
    }
  }, [booted, location.pathname, location.search]);

  const isActive = (to: string) => {
    if (to === "/") return location.pathname === "/";
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  return (
    <AppShell header={{ height: 64 }} footer={{ height: 62 }} padding={0}>
      <AppShell.Header
        style={{
          background: "rgba(7,11,20,0.88)",
          backdropFilter: "blur(16px)",
          borderBottom: `1px solid ${SURFACE_BORDER}`,
          paddingTop: "env(safe-area-inset-top, 0px)",
        }}
      >
        <Container
          size="xl"
          h="100%"
          px={{ base: "md", md: "xl" }}
          style={{
            paddingLeft: "max(var(--mantine-spacing-md), env(safe-area-inset-left, 0px))",
            paddingRight: "max(var(--mantine-spacing-md), env(safe-area-inset-right, 0px))",
          }}
        >
          <Group h="100%" justify="space-between" wrap="nowrap">
            <Group
              gap="xs"
              wrap="nowrap"
              style={{ cursor: "pointer" }}
              onClick={() => navigate("/")}
            >
              <ThemeIcon size={38} radius="md" variant="gradient" gradient={{ from: "violet", to: "cyan", deg: 135 }}>
                <IconDeviceGamepad2 size={22} />
              </ThemeIcon>
              <Box>
                <Text fw={900} fz="lg" lh={1.1}>
                  FUN GAME
                </Text>
                <Text fz={10} c="dimmed" lh={1.2} visibleFrom="sm">
                  {t("brand.subtitle", { count: GAMES.length })}
                </Text>
              </Box>
            </Group>

            <Group gap={4} visibleFrom="md">
              {NAV.map((item) => (
                <Button
                  key={item.to}
                  variant={isActive(item.to) ? "light" : "subtle"}
                  color={isActive(item.to) ? "violet" : "gray"}
                  size="sm"
                  radius="md"
                  leftSection={<item.icon size={16} />}
                  onClick={() => navigate(item.to)}
                >
                  {t(item.labelKey)}
                </Button>
              ))}
            </Group>

            <Group gap="xs" wrap="nowrap">
              <SegmentedControl
                visibleFrom="sm"
                size="xs"
                radius="md"
                value={locale}
                onChange={(value) => void updateSetting("locale", value as Locale)}
                aria-label={t("nav.language")}
                data={[
                  { label: "中", value: "zh" },
                  { label: "EN", value: "en" },
                ]}
              />
              <Tooltip label={t("coins.balance")}>
                <Badge
                  variant="light"
                  color="yellow"
                  size="lg"
                  radius="md"
                  leftSection={<IconCoins size={14} />}
                  style={{ cursor: "pointer" }}
                  onClick={() => navigate("/profile")}
                >
                  {wallet.coins}
                </Badge>
              </Tooltip>
              <ActionIcon
                variant="subtle"
                color="gray"
                size="lg"
                radius="md"
                aria-label={t("nav.settings")}
                onClick={() => navigate("/settings")}
              >
                <IconSettings size={20} />
              </ActionIcon>
            </Group>
          </Group>
        </Container>
      </AppShell.Header>

      <AppShell.Main style={{ minHeight: "100dvh", background: PAGE_BG }}>
        <Outlet />
      </AppShell.Main>

      <AppShell.Footer
        hiddenFrom="md"
        style={{
          background: "rgba(9,13,24,0.95)",
          backdropFilter: "blur(16px)",
          borderTop: `1px solid ${SURFACE_BORDER}`,
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
          paddingLeft: "env(safe-area-inset-left, 0px)",
          paddingRight: "env(safe-area-inset-right, 0px)",
        }}
      >
        <Group h={62} justify="space-around" gap={0} px="xs">
          {NAV.map((item) => {
            const active = isActive(item.to);
            return (
              <UnstyledButton
                key={item.to}
                onClick={() => navigate(item.to)}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 2,
                  padding: "6px 0",
                  color: active ? "#b197fc" : "#7c8598",
                }}
              >
                <item.icon size={20} />
                <Text fz={10} fw={active ? 700 : 500}>
                  {t(item.labelKey)}
                </Text>
              </UnstyledButton>
            );
          })}
        </Group>
      </AppShell.Footer>
    </AppShell>
  );
}

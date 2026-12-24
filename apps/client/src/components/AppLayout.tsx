import { useEffect, useRef } from "react";
import {
  ActionIcon,
  AppShell,
  Badge,
  Box,
  Button,
  Container,
  Group,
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
import { useAppStore } from "../store/appStore";
import { useShareStore } from "../store/dialogStore";
import { PAGE_BG, SURFACE_BORDER } from "../theme";

const NAV = [
  { to: "/", label: "大厅", icon: IconHome },
  { to: "/games", label: "游戏库", icon: IconApps },
  { to: "/rankings", label: "排行榜", icon: IconTrophy },
  { to: "/profile", label: "我的", icon: IconUser },
] as const;

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const wallet = useAppStore((s) => s.wallet);
  const booted = useAppStore((s) => s.booted);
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
        }}
      >
        <Container size="xl" h="100%" px={{ base: "md", md: "xl" }}>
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
                  趣游盒子 · 22 款 3D 游戏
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
                  {item.label}
                </Button>
              ))}
            </Group>

            <Group gap="xs" wrap="nowrap">
              <Tooltip label="金币余额">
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
                aria-label="设置"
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
                  {item.label}
                </Text>
              </UnstyledButton>
            );
          })}
        </Group>
      </AppShell.Footer>
    </AppShell>
  );
}
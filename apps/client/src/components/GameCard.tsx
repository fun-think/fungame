import { Badge, Box, Card, Group, Stack, Text } from "@mantine/core";
import { IconStarFilled } from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import { formatScoreValue, getCategoryName } from "@fungame/game-registry";
import type { GameMeta } from "@fungame/shared-types";
import { useT } from "../i18n";
import { assetUrl } from "../lib/services";
import { useAppStore } from "../store/appStore";
import { SURFACE, SURFACE_BORDER } from "../theme";
import { CoverImage } from "./CoverImage";

export function GameCard({ game }: { game: GameMeta }) {
  const navigate = useNavigate();
  const { t, locale } = useT();
  const best = useAppStore((s) => s.bests[game.id]);
  const touch = game.input.includes("touch");
  const go = () => navigate(`/games/${game.id}`);

  return (
    <Card
      padding={0}
      radius="lg"
      withBorder
      onClick={go}
      role="link"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          go();
        }
      }}
      style={{
        background: SURFACE,
        borderColor: SURFACE_BORDER,
        overflow: "hidden",
        cursor: "pointer",
        display: "flex",
        flexDirection: "column",
        transition: "transform 0.15s ease, border-color 0.15s ease",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "translateY(-3px)";
        e.currentTarget.style.borderColor = "rgba(177,151,252,0.45)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "none";
        e.currentTarget.style.borderColor = SURFACE_BORDER;
      }}
    >
      <Box pos="relative">
        <CoverImage
          src={assetUrl(game.cover)}
          alt={game.title}
          title={game.title}
          accent={game.accent}
          accent2={game.accent2}
          ratio={16 / 10}
        />
        <Box
          pos="absolute"
          inset={0}
          style={{
            background: "linear-gradient(180deg, rgba(0,0,0,0) 42%, rgba(6,10,20,0.88) 100%)",
            pointerEvents: "none",
          }}
        />
        <Group pos="absolute" top={10} left={10} gap={6}>
          {game.featured && (
            <Badge size="xs" variant="filled" color="violet">
              {t("game.featured")}
            </Badge>
          )}
          {game.desktopRecommended && (
            <Badge size="xs" variant="filled" color="dark" style={{ background: "rgba(0,0,0,0.55)" }}>
              {t("game.desktop")}
            </Badge>
          )}
        </Group>
        <Badge
          pos="absolute"
          top={10}
          right={10}
          size="sm"
          variant="filled"
          color="dark"
          leftSection={<IconStarFilled size={12} color="#fbbf24" />}
          style={{ background: "rgba(6,10,20,0.72)" }}
        >
          {game.rating.toFixed(1)}
        </Badge>
        <Text pos="absolute" bottom={8} left={12} right={12} fw={800} fz="md" c="white" lineClamp={1}>
          {game.title}
        </Text>
      </Box>
      <Stack gap={6} p="sm" style={{ flex: 1 }}>
        <Text size="xs" c="dimmed" lineClamp={1}>
          {game.subtitle}
        </Text>
        <Group gap={4} mt="auto">
          {game.categories.slice(0, 2).map((c) => (
            <Badge key={c} size="xs" variant="light" color="violet">
              {getCategoryName(c, locale)}
            </Badge>
          ))}
          {touch && (
            <Badge size="xs" variant="light" color="teal">
              {t("input.touch")}
            </Badge>
          )}
          <Box style={{ flex: 1 }} />
          {best !== undefined && (
            <Text size="xs" c="yellow.5" fw={600}>
              {t("home.best", { score: formatScoreValue(game, best, locale) })}
            </Text>
          )}
        </Group>
      </Stack>
    </Card>
  );
}

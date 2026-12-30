import { useMemo } from "react";
import {
  Box,
  Button,
  Chip,
  Container,
  Group,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { IconSearch, IconSearchOff } from "@tabler/icons-react";
import { useSearchParams } from "react-router-dom";
import { getCategoryName } from "@fungame/game-registry";
import { GAME_CATEGORIES } from "@fungame/shared-types";
import type { GameCategoryId, GameInput } from "@fungame/shared-types";
import { GameCard } from "../components/GameCard";
import { useGames, useT } from "../i18n";
import { GRADIENT_TEXT, SURFACE, SURFACE_BORDER } from "../theme";

const INPUT_FILTERS: { value: "all" | GameInput; labelKey: "input.all" | "input.keyboard" | "input.mouse" | "input.touch" }[] = [
  { value: "all", labelKey: "input.all" },
  { value: "keyboard", labelKey: "input.keyboard" },
  { value: "mouse", labelKey: "input.mouse" },
  { value: "touch", labelKey: "input.touch" },
];

const SORT_OPTIONS: { value: string; labelKey: "sort.default" | "sort.heat" | "sort.rating" }[] = [
  { value: "default", labelKey: "sort.default" },
  { value: "heat", labelKey: "sort.heat" },
  { value: "rating", labelKey: "sort.rating" },
];

export function GamesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { t, locale } = useT();
  const games = useGames();

  const q = searchParams.get("q") ?? "";
  const rawCategory = searchParams.get("category") ?? "all";
  const category = GAME_CATEGORIES.some((c) => c.id === rawCategory) ? rawCategory : "all";
  const rawInput = searchParams.get("input") ?? "all";
  const input = INPUT_FILTERS.some((f) => f.value === rawInput) ? (rawInput as "all" | GameInput) : "all";
  const sort = searchParams.get("sort") ?? "default";

  const sortOptions = useMemo(
    () => SORT_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
    [t],
  );

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (!value || value === "all" || (key === "sort" && value === "default")) next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const filtered = useMemo(() => {
    const keyword = q.trim().toLowerCase();
    let list = games.filter((game) => {
      if (category !== "all" && !game.categories.includes(category as GameCategoryId)) return false;
      if (input !== "all" && !game.input.includes(input)) return false;
      if (!keyword) return true;
      const haystack = [
        game.title,
        game.subtitle,
        game.id,
        ...game.tags,
        ...game.categories.flatMap((c) => [getCategoryName(c, locale), getCategoryName(c, "zh"), getCategoryName(c, "en")]),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(keyword);
    });
    if (sort === "heat") list = [...list].sort((a, b) => b.heat - a.heat);
    else if (sort === "rating") list = [...list].sort((a, b) => b.rating - a.rating || b.heat - a.heat);
    else list = [...list].sort((a, b) => b.sortWeight - a.sortWeight);
    return list;
  }, [games, q, category, input, sort, locale]);

  const hasFilter = Boolean(q) || category !== "all" || input !== "all" || sort !== "default";
  const clearAll = () => setSearchParams(new URLSearchParams(), { replace: true });

  return (
    <Container size="xl" px={{ base: "md", md: "xl" }} py={{ base: "md", md: "xl" }}>
      <Stack gap="lg">
        <Box>
          <Text fz={{ base: 26, md: 34 }} fw={900} lh={1.15} style={GRADIENT_TEXT("#c4b5fd", "#67e8f9")}>
            {t("games.title")}
          </Text>
          <Text size="sm" c="dimmed" mt={6}>
            {t("games.subtitle", { total: games.length, found: filtered.length })}
          </Text>
        </Box>

        <Paper radius="lg" p="md" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Stack gap="md">
            <Group gap="sm" wrap="wrap" align="flex-end">
              <TextInput
                value={q}
                onChange={(e) => update({ q: e.currentTarget.value })}
                placeholder={t("games.search")}
                leftSection={<IconSearch size={16} />}
                style={{ flex: 1, minWidth: 220 }}
                rightSection={
                  q ? (
                    <Button size="compact-xs" variant="subtle" color="gray" onClick={() => update({ q: "" })}>
                      {t("games.clear")}
                    </Button>
                  ) : null
                }
              />
              <Box visibleFrom="sm">
                <SegmentedControl
                  value={sort}
                  onChange={(value) => update({ sort: value })}
                  data={sortOptions}
                  style={{ background: "rgba(255,255,255,0.05)" }}
                />
              </Box>
              <Box hiddenFrom="sm" style={{ width: "100%" }}>
                <Select
                  label={t("games.sort")}
                  value={sort}
                  onChange={(value) => value && update({ sort: value })}
                  data={sortOptions}
                  allowDeselect={false}
                />
              </Box>
            </Group>

            <Box>
              <Text size="xs" c="dimmed" mb={6}>
                {t("games.category")}
              </Text>
              <Chip.Group value={category} onChange={(value) => update({ category: typeof value === "string" ? value : value[0] })}>
                <Group gap="xs">
                  <Chip value="all" variant="light" color="violet" size="sm">
                    {t("games.filter.all", { count: games.length })}
                  </Chip>
                  {GAME_CATEGORIES.filter((c) => games.some((g) => g.categories.includes(c.id))).map((c) => (
                    <Chip key={c.id} value={c.id} variant="light" color="violet" size="sm">
                      {getCategoryName(c.id, locale)}
                    </Chip>
                  ))}
                </Group>
              </Chip.Group>
            </Box>

            <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
              <Box>
                <Text size="xs" c="dimmed" mb={6}>
                  {t("games.controls")}
                </Text>
                <Chip.Group value={input} onChange={(value) => update({ input: typeof value === "string" ? value : value[0] })}>
                  <Group gap="xs">
                    {INPUT_FILTERS.map((f) => (
                      <Chip key={f.value} value={f.value} variant="light" color="cyan" size="sm">
                        {t(f.labelKey)}
                      </Chip>
                    ))}
                  </Group>
                </Chip.Group>
              </Box>
              {hasFilter && (
                <Button variant="subtle" color="gray" size="compact-sm" onClick={clearAll}>
                  {t("games.clearFilters")}
                </Button>
              )}
            </Group>
          </Stack>
        </Paper>

        {filtered.length > 0 ? (
          <SimpleGrid cols={{ base: 2, sm: 2, md: 3, lg: 4 }} spacing="md">
            {filtered.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </SimpleGrid>
        ) : (
          <Paper radius="lg" p={48} withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
            <Stack align="center" gap="sm">
              <IconSearchOff size={52} color="#6b7280" />
              <Text fw={800} fz="lg">
                {t("games.empty")}
              </Text>
              <Text size="sm" c="dimmed" ta="center">
                {t("games.emptyHint")}
              </Text>
              <Button variant="light" onClick={clearAll}>
                {t("games.emptyClear")}
              </Button>
            </Stack>
          </Paper>
        )}
      </Stack>
    </Container>
  );
}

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
import { GAMES, getCategoryName } from "@fungame/game-registry";
import { GAME_CATEGORIES } from "@fungame/shared-types";
import type { GameCategoryId, GameInput } from "@fungame/shared-types";
import { GameCard } from "../components/GameCard";
import { GRADIENT_TEXT, SURFACE, SURFACE_BORDER } from "../theme";

const INPUT_FILTERS: { value: "all" | GameInput; label: string }[] = [
  { value: "all", label: "全部操作" },
  { value: "keyboard", label: "键盘" },
  { value: "mouse", label: "鼠标" },
  { value: "touch", label: "触屏" },
];

const SORT_OPTIONS = [
  { value: "default", label: "默认排序" },
  { value: "heat", label: "人气最高" },
  { value: "rating", label: "评分最高" },
];

export function GamesPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const rawCategory = searchParams.get("category") ?? "all";
  const category = GAME_CATEGORIES.some((c) => c.id === rawCategory) ? rawCategory : "all";
  const rawInput = searchParams.get("input") ?? "all";
  const input = INPUT_FILTERS.some((f) => f.value === rawInput) ? (rawInput as "all" | GameInput) : "all";
  const sort = searchParams.get("sort") ?? "default";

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
    let list = GAMES.filter((game) => {
      if (category !== "all" && !game.categories.includes(category as GameCategoryId)) return false;
      if (input !== "all" && !game.input.includes(input)) return false;
      if (!keyword) return true;
      const haystack = [game.title, game.subtitle, game.id, ...game.tags, ...game.categories.map((c) => getCategoryName(c))]
        .join(" ")
        .toLowerCase();
      return haystack.includes(keyword);
    });
    if (sort === "heat") list = [...list].sort((a, b) => b.heat - a.heat);
    else if (sort === "rating") list = [...list].sort((a, b) => b.rating - a.rating || b.heat - a.heat);
    else list = [...list].sort((a, b) => b.sortWeight - a.sortWeight);
    return list;
  }, [q, category, input, sort]);

  const hasFilter = Boolean(q) || category !== "all" || input !== "all" || sort !== "default";
  const clearAll = () => setSearchParams(new URLSearchParams(), { replace: true });

  return (
    <Container size="xl" px={{ base: "md", md: "xl" }} py={{ base: "md", md: "xl" }}>
      <Stack gap="lg">
        <Box>
          <Text fz={{ base: 26, md: 34 }} fw={900} lh={1.15} style={GRADIENT_TEXT("#c4b5fd", "#67e8f9")}>
            游戏库
          </Text>
          <Text size="sm" c="dimmed" mt={6}>
            共 {GAMES.length} 款 3D 游戏 · 找到 {filtered.length} 款
          </Text>
        </Box>

        <Paper radius="lg" p="md" withBorder style={{ background: SURFACE, borderColor: SURFACE_BORDER }}>
          <Stack gap="md">
            <Group gap="sm" wrap="wrap" align="flex-end">
              <TextInput
                value={q}
                onChange={(e) => update({ q: e.currentTarget.value })}
                placeholder="搜索游戏名称、副标题或标签…"
                leftSection={<IconSearch size={16} />}
                style={{ flex: 1, minWidth: 220 }}
                rightSection={
                  q ? (
                    <Button size="compact-xs" variant="subtle" color="gray" onClick={() => update({ q: "" })}>
                      清空
                    </Button>
                  ) : null
                }
              />
              <Box visibleFrom="sm">
                <SegmentedControl
                  value={sort}
                  onChange={(value) => update({ sort: value })}
                  data={SORT_OPTIONS}
                  style={{ background: "rgba(255,255,255,0.05)" }}
                />
              </Box>
              <Box hiddenFrom="sm" style={{ width: "100%" }}>
                <Select
                  label="排序方式"
                  value={sort}
                  onChange={(value) => value && update({ sort: value })}
                  data={SORT_OPTIONS}
                  allowDeselect={false}
                />
              </Box>
            </Group>

            <Box>
              <Text size="xs" c="dimmed" mb={6}>
                游戏分类
              </Text>
              <Chip.Group value={category} onChange={(value) => update({ category: typeof value === "string" ? value : value[0] })}>
                <Group gap="xs">
                  <Chip value="all" variant="light" color="violet" size="sm">
                    全部 ({GAMES.length})
                  </Chip>
                  {GAME_CATEGORIES.map((c) => (
                    <Chip key={c.id} value={c.id} variant="light" color="violet" size="sm">
                      {c.name}
                    </Chip>
                  ))}
                </Group>
              </Chip.Group>
            </Box>

            <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
              <Box>
                <Text size="xs" c="dimmed" mb={6}>
                  操作方式
                </Text>
                <Chip.Group value={input} onChange={(value) => update({ input: typeof value === "string" ? value : value[0] })}>
                  <Group gap="xs">
                    {INPUT_FILTERS.map((f) => (
                      <Chip key={f.value} value={f.value} variant="light" color="cyan" size="sm">
                        {f.label}
                      </Chip>
                    ))}
                  </Group>
                </Chip.Group>
              </Box>
              {hasFilter && (
                <Button variant="subtle" color="gray" size="compact-sm" onClick={clearAll}>
                  清除全部筛选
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
                没有找到匹配的游戏
              </Text>
              <Text size="sm" c="dimmed" ta="center">
                换个关键词，或清除筛选条件试试看
              </Text>
              <Button variant="light" onClick={clearAll}>
                清除筛选条件
              </Button>
            </Stack>
          </Paper>
        )}
      </Stack>
    </Container>
  );
}
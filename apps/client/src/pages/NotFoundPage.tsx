import { Button, Container, Stack, Text } from "@mantine/core";
import { IconHome } from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import { GRADIENT_TEXT } from "../theme";

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <Container size="sm" py={90}>
      <Stack align="center" gap="md">
        <Text fz={84} fw={900} lh={1} style={GRADIENT_TEXT("#a78bfa", "#22d3ee")}>
          404
        </Text>
        <Text fz="xl" fw={800}>
          页面不存在
        </Text>
        <Text c="dimmed" ta="center">
          你访问的游戏或页面可能已下线，或者链接有误。
        </Text>
        <Button leftSection={<IconHome size={18} />} onClick={() => navigate("/")}>
          返回游戏大厅
        </Button>
      </Stack>
    </Container>
  );
}
import { Button, Container, Stack, Text } from "@mantine/core";
import { IconHome } from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import { useT } from "../i18n";
import { GRADIENT_TEXT } from "../theme";

export function NotFoundPage() {
  const navigate = useNavigate();
  const { t } = useT();
  return (
    <Container size="sm" py={90}>
      <Stack align="center" gap="md">
        <Text fz={84} fw={900} lh={1} style={GRADIENT_TEXT("#a78bfa", "#22d3ee")}>
          404
        </Text>
        <Text fz="xl" fw={800}>
          {t("notFound.title")}
        </Text>
        <Text c="dimmed" ta="center">
          {t("notFound.desc")}
        </Text>
        <Button leftSection={<IconHome size={18} />} onClick={() => navigate("/")}>
          {t("notFound.home")}
        </Button>
      </Stack>
    </Container>
  );
}

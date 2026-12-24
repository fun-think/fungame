import { useState } from "react";
import { Box, Center, Text } from "@mantine/core";

interface CoverImageProps {
  src: string;
  alt: string;
  title: string;
  accent: string;
  accent2: string;
  ratio?: number;
  height?: number | string;
  fit?: "cover" | "contain";
  radius?: number | string;
}

/** 封面/截图展示：图片加载失败时回退为品牌色渐变 + 首字 */
export function CoverImage({
  src,
  alt,
  title,
  accent,
  accent2,
  ratio,
  height,
  fit = "cover",
  radius,
}: CoverImageProps) {
  const [failed, setFailed] = useState(false);
  return (
    <Box
      pos="relative"
      h={height}
      w="100%"
      style={{
        aspectRatio: ratio ? String(ratio) : undefined,
        background: `linear-gradient(135deg, ${accent}, ${accent2})`,
        overflow: "hidden",
        borderRadius: radius,
      }}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: fit,
            display: "block",
          }}
        />
      ) : (
        <Center h="100%" w="100%">
          <Text fw={900} fz={44} c="rgba(255,255,255,0.85)">
            {title.slice(0, 1)}
          </Text>
        </Center>
      )}
    </Box>
  );
}
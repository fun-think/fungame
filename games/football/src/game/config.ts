import type { PlayerRole, TeamId } from "./types";

export const PITCH = {
  /** playable line-to-line half length (x) */
  halfLength: 15,
  /** playable line-to-line half width (z) */
  halfWidth: 10,
  wallX: 15.9,
  wallZ: 10.55,
  goalWidth: 4,
  goalHeight: 1.9,
  netDepth: 1.5,
  boxDepth: 4.2,
  boxWidth: 9,
  centerCircle: 2.6,
} as const;

export const MATCH_SECONDS = 120;

export const BALL = {
  radius: 0.115,
  groundDrag: 1.35,
  airDrag: 0.15,
  bounce: 0.52,
  gravity: 17,
  maxSpeed: 27,
} as const;

export interface TeamStyle {
  id: TeamId;
  name: string;
  short: string;
  city: string;
  primary: string;
  secondary: string;
  shorts: string;
  socks: string;
  accent: string;
  gkPrimary: string;
  gkSecondary: string;
  badge: string;
}

export const TEAMS: Record<TeamId, TeamStyle> = {
  home: {
    id: "home",
    name: "AZURE FC",
    short: "AZR",
    city: "NEON DISTRICT",
    primary: "#22d3ee",
    secondary: "#0a1830",
    shorts: "#0a1830",
    socks: "#22d3ee",
    accent: "#9bffef",
    gkPrimary: "#e6ff5b",
    gkSecondary: "#1a2400",
    badge: "AZ",
  },
  away: {
    id: "away",
    name: "CRIMSON FC",
    short: "CRM",
    city: "OLD HARBOR",
    primary: "#fb3b64",
    secondary: "#210712",
    shorts: "#210712",
    socks: "#ff7a45",
    accent: "#ffb199",
    gkPrimary: "#ffb703",
    gkSecondary: "#241400",
    badge: "CR",
  },
};

export const ROLES: Record<PlayerRole, { label: string; speed: number; radius: number }> = {
  gk: { label: "GK", speed: 5.15, radius: 0.38 },
  df: { label: "DF", speed: 5.35, radius: 0.33 },
  mf: { label: "MF", speed: 5.65, radius: 0.32 },
  fw: { label: "FW", speed: 5.9, radius: 0.32 },
};

/** Formation in the team's own attacking frame. +x attacks, -x defends. */
export const FORMATION: Record<Exclude<PlayerRole, "gk">, { x: number; z: number; number: number }> = {
  df: { x: -7.4, z: -4.4, number: 4 },
  mf: { x: -2.2, z: 0.2, number: 8 },
  fw: { x: 2.8, z: 0.4, number: 9 },
};

export const COLORS = {
  bg: "#05070f",
  sky: "#070b18",
  turfDark: "#0b3a26",
  turfLight: "#0e4a30",
  line: "#e8fff4",
  neon: "#4bf3ff",
  goal: "#f6fffe",
  home: "#22d3ee",
  away: "#fb3b64",
  gold: "#ffd166",
} as const;

export const CAMERA = {
  height: 28.5,
  back: 7.2,
  fov: 45,
  followX: 0.1,
  followZ: 0.08,
  responsive: 1.35,
} as const;

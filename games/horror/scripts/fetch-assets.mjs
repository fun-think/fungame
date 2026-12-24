// 从 Poly Haven / Mixkit / Cinevva 下载 CC0 素材，落到 public/ 下供游戏直接加载。
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(process.cwd(), "public");
const TEX_ROOT = path.join(ROOT, "textures");
const MODEL_ROOT = path.join(ROOT, "models");
const AUDIO_ROOT = path.join(ROOT, "audio");

const TEXTURES = [
  { id: "peeling_painted_wall", name: "wall" },
  { id: "dirty_tiles", name: "floor" },
  { id: "damaged_plaster", name: "ceiling" },
  { id: "metal_plate", name: "metal" },
  { id: "wood_planks_dirt", name: "wood" },
  { id: "rusty_metal", name: "rust" },
];

const MODELS = [
  "Barrel_01",
  "WoodenChair_01",
  "Shelf_01",
  "GothicCabinet_01",
  "WoodenTable_01",
  "old_bed_frame",
  "ClassicNightstand_01",
  "cardboard_box_01",
  "plastic_crate_01",
  "old_military_crate",
  "metal_trash_can",
  "medical_box",
  "hand_truck",
  "industrial_storage_cart",
  "propane_tank",
  "ornate_mirror_01",
  "gothic_statue",
  "fire_alarm",
];

// 丧尸：写实人体网格 + 同名 mixamorig 骨架的行走/奔跑动画。
const CHARACTERS = [
  {
    urls: [
      "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Michelle.glb",
      "https://cdn.jsdelivr.net/gh/mrdoob/three.js@r180/examples/models/gltf/Michelle.glb",
    ],
    file: "models/zombie/zombie_body.glb",
  },
  {
    urls: [
      "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Soldier.glb",
      "https://cdn.jsdelivr.net/gh/mrdoob/three.js@r180/examples/models/gltf/Soldier.glb",
    ],
    file: "models/zombie/zombie_motion.glb",
  },
];

// Mixkit 免费音效（可商用，无需署名）。
const AUDIO = [
  { url: "https://assets.mixkit.co/active_storage/sfx/2482/2482-preview.mp3", file: "ambience.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/1973/1973-preview.mp3", file: "zombie_growl.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/2235/2235-preview.mp3", file: "zombie_roar.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/2233/2233-preview.mp3", file: "zombie_breath.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/963/963-preview.mp3", file: "zombie_gasp.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/2207/2207-preview.mp3", file: "zombie_pain.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/543/543-preview.mp3", file: "footstep.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/490/490-preview.mp3", file: "heartbeat.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/201/201-preview.mp3", file: "door_metal.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/2602/2602-preview.mp3", file: "power_up.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/2132/2132-preview.mp3", file: "power_hum.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/2857/2857-preview.mp3", file: "pickup.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/391/391-preview.mp3", file: "death_scream.mp3" },
  { url: "https://assets.mixkit.co/active_storage/sfx/2484/2484-preview.mp3", file: "stinger.mp3" },
];

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (dest.endsWith(".glb") && buf.length >= 12) {
    const total = buf.readUInt32LE(8);
    if (total !== buf.length) throw new Error(`${url} 下载不完整 ${buf.length}/${total}`);
  }
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  console.log(`  ${path.relative(ROOT, dest)}  ${(buf.length / 1024).toFixed(0)} KB`);
}

async function fetchTextures() {
  for (const tex of TEXTURES) {
    console.log(`贴图 ${tex.id}`);
    const files = await getJson(`https://api.polyhaven.com/files/${tex.id}`);
    const maps = [
      ["Diffuse", "diffuse.jpg"],
      ["nor_gl", "normal.jpg"],
      ["Rough", "rough.jpg"],
    ];
    for (const [key, file] of maps) {
      const entry = files[key]?.["1k"]?.jpg;
      if (!entry) continue;
      await download(entry.url, path.join(TEX_ROOT, tex.name, file));
    }
  }
}

async function fetchModels() {
  for (const id of MODELS) {
    console.log(`模型 ${id}`);
    try {
      const files = await getJson(`https://api.polyhaven.com/files/${id}`);
      const entry = files.gltf?.["1k"]?.gltf;
      if (!entry) throw new Error("缺少 1k gltf");
      const dir = path.join(MODEL_ROOT, id);
      const gltfName = path.basename(new URL(entry.url).pathname);
      await download(entry.url, path.join(dir, gltfName));
      for (const [rel, info] of Object.entries(entry.include ?? {})) {
        await download(info.url, path.join(dir, rel));
      }
      const info = await getJson(`https://api.polyhaven.com/info/${id}`);
      const [x, y, z] = info.dimensions.map((v) => (v / 1000).toFixed(2));
      console.log(`    尺寸 ${x} x ${y} x ${z} m`);
    } catch (error) {
      console.warn(`    跳过 ${id}: ${error.message}`);
    }
  }
}

async function fetchCharacters() {
  for (const item of CHARACTERS) {
    console.log(`角色 ${item.file}`);
    for (const url of item.urls) {
      try {
        await download(url, path.join(ROOT, item.file));
        break;
      } catch (error) {
        console.warn(`    重试其它镜像: ${error.message}`);
      }
    }
  }
}

async function fetchAudio() {
  for (const item of AUDIO) {
    await download(item.url, path.join(AUDIO_ROOT, item.file));
  }
}

await mkdir(TEX_ROOT, { recursive: true });
await mkdir(MODEL_ROOT, { recursive: true });
await mkdir(AUDIO_ROOT, { recursive: true });
const groups = process.argv.slice(2);
const run = (name) => groups.length === 0 || groups.includes(name);
if (run("textures")) await fetchTextures();
if (run("models")) await fetchModels();
if (run("characters")) await fetchCharacters();
if (run("audio")) await fetchAudio();
console.log("资源下载完成");

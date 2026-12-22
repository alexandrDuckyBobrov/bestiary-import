import OBR, { buildImage } from "@owlbear-rodeo/sdk";
import type { ParsedMonster } from "./ttgParser";

const RECOMBAT_TOKEN_KEY = "com.toaldo27.recombat/token";

export function createFallbackToken(name: string): string {
  const initials = name.trim().slice(0, 2).toUpperCase() || "NP";
  const svg = `<svg xmlns="http://w3.org" width="256" height="256" viewBox="0 0 256 256">
    <circle cx="128" cy="128" r="120" fill="#334155" stroke="#94a3b8" stroke-width="12"/>
    <text x="128" y="152" font-family="sans-serif" font-size="88" font-weight="bold" fill="#f8fafc" text-anchor="middle">${initials}</text>
  </svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

export function compressUploadedImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const size = 256;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, size, size);
        resolve(canvas.toDataURL("image/webp", 0.85));
      };
      img.onerror = () => reject(new Error("Не удалось прочитать изображение"));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error("Ошибка чтения файла"));
    reader.readAsDataURL(file);
  });
}

function resolveTokenImage(
  url: string,
  monsterName: string
): Promise<{ url: string; width: number; height: number; mime: string }> {
  return new Promise((resolve) => {
    if (!url) {
      resolve({
        url: createFallbackToken(monsterName),
        width: 256,
        height: 256,
        mime: "image/svg+xml",
      });
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      resolve({
        url,
        width: img.naturalWidth || 256,
        height: img.naturalHeight || 256,
        mime: url.startsWith("data:image/svg") ? "image/svg+xml" : "image/webp",
      });
    };
    img.onerror = () => {
      resolve({
        url: createFallbackToken(monsterName),
        width: 256,
        height: 256,
        mime: "image/svg+xml",
      });
    };
    img.src = url;
  });
}

export async function spawnMonsterOnScene(monster: ParsedMonster): Promise<void> {
  const imageAsset = await resolveTokenImage(monster.tokenUrl, monster.name);

  const viewWidth = await OBR.viewport.getWidth();
  const viewHeight = await OBR.viewport.getHeight();
  const position = await OBR.viewport.inverseTransformPoint({
    x: viewWidth / 2,
    y: viewHeight / 2,
  });

  const token = buildImage(
    {
      height: imageAsset.height,
      width: imageAsset.width,
      url: imageAsset.url,
      mime: imageAsset.mime,
    },
    {
      dpi: imageAsset.width / monster.gridSize,
      offset: { x: imageAsset.width / 2, y: imageAsset.height / 2 },
    }
  )
    .position(position)
    .name(monster.name)
    .layer("CHARACTER")
    .metadata({
      [RECOMBAT_TOKEN_KEY]: {
        schema: 1,
        name: monster.name,
        hp: monster.hp,
        maxHp: monster.hp,
        ac: monster.ac,
        bonus: monster.initiativeBonus,
        initiative: null,
        faction: "npc",
      },
    })
    .build();

  await OBR.scene.items.addItems([token]);
  OBR.notification.show(`Создан: ${monster.name} (КД ${monster.ac}, ХП ${monster.hp})`);
}

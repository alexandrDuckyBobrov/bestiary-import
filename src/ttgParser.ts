// В самом верху файла добавьте константу с адресом вашего воркера (без слэша на конце)
const PROXY_BASE_URL = "https://ttg-proxy.duckyalready.workers.dev";

// Интерфейс полного существа для плагина и интеграции с REcombat
export interface ParsedMonster {
  id: string;
  name: string;
  engName: string;
  hp: number;
  hitDice: string;
  ac: number;
  armorType: string;
  dexMod: number;
  initiativeBonus: number;
  cr: string;
  size: string;
  gridSize: number;
  type: string;
  speed: string;
  stats: {
    str: number;
    dex: number;
    con: number;
    int: number;
    wis: number;
    cha: number;
  };
  tokenUrl: string; // Прямая ссылка на картинку токена/существа
  sourceUrl: string;
}

// Запасная иконка на случай, если у существа на сайте нет картинки
const FALLBACK_TOKEN_URL =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://w3.org" width="256" height="256" viewBox="0 0 256 256">
      <circle cx="128" cy="128" r="120" fill="#334155" stroke="#94a3b8" stroke-width="12"/>
      <text x="128" y="148" font-family="sans-serif" font-size="90" font-weight="bold" fill="#f8fafc" text-anchor="middle">NPC</text>
    </svg>`
  );

function getModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

function getGridSize(sizeRus?: string): number {
  if (!sizeRus) return 1;
  const s = sizeRus.toLowerCase();
  if (s.includes("больш")) return 2;
  if (s.includes("огром")) return 3;
  if (s.includes("громад")) return 4;
  return 1; // Крошечный, Маленький, Средний занимают 1 клетку
}

/**
 * Парсит существо по прямой ссылке на страницу TTG Club
 * Пример ссылки: https://ttg.club
 */
export async function parseMonsterFromTtgUrl(pageUrl: string): Promise<ParsedMonster> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(pageUrl.trim());
  } catch {
    throw new Error("Некорректный формат ссылки.");
  }

  // Извлекаем путь, например: /bestiary/goblin -> slug = "goblin"
  const pathParts = parsedUrl.pathname.split("/").filter(Boolean);
  const bestiaryIndex = pathParts.indexOf("bestiary");

  if (bestiaryIndex === -1 || !pathParts[bestiaryIndex + 1]) {
    throw new Error("Ссылка должна вести на страницу существа (например, .../bestiary/goblin).");
  }
    const slug = pathParts[bestiaryIndex + 1];
  
  // 1. Запрос к API теперь идет через Cloudflare Worker
  const apiUrl = `${PROXY_BASE_URL}/api/v2/bestiary/${slug}`;

  const response = await fetch(apiUrl, {
    method: "POST", // В API v2 TTG Club детали существа отдаются через POST или GET
    headers: {
      "Content-Type": "application/json",
    },
  });

  // Если сервер требует GET вместо POST, делаем fallback-запрос
  const finalResponse = response.ok
    ? response
    : await fetch(apiUrl, { method: "GET" });

  if (!finalResponse.ok) {
    throw new Error(`Ошибка загрузки с TTG Club (HTTP ${finalResponse.status})`);
  }

  const data = await finalResponse.json();

  // Извлекаем характеристики (учитываем возможные вариации полей API v2)
  const stats = {
    str: data.ability?.str ?? 10,
    dex: data.ability?.dex ?? 10,
    con: data.ability?.con ?? 10,
    int: data.ability?.int ?? 10,
    wis: data.ability?.wis ?? 10,
    cha: data.ability?.cha ?? 10,
  };

  const dexMod = getModifier(stats.dex);

    // Извлекаем картинку токена
  let rawImage = Array.isArray(data.images) && data.images.length > 0
    ? data.images[0]
    : data.image || "";

  // 2. Картинка токена также загружается через Cloudflare Worker
  if (rawImage) {
    if (rawImage.startsWith("/")) {
      rawImage = `${PROXY_BASE_URL}${rawImage}`;
    } else if (rawImage.startsWith("https://5e14.ttg.club")) {
      rawImage = rawImage.replace("https://5e14.ttg.club", PROXY_BASE_URL);
    }
  }


  // Форматируем скорость
  const speedText = Array.isArray(data.speed)
    ? data.speed.map((s: any) => `${s.name ? s.name + " " : ""}${s.value} фт.`).join(", ")
    : "30 фт.";

  // Форматируем тип существа
  const typeText = typeof data.type === "object"
    ? `${data.type.name}${data.type.tags?.length ? ` (${data.type.tags.join(", ")})` : ""}`
    : String(data.type || "монстр");

  return {
    id: slug,
    name: data.name?.rus || slug,
    engName: data.name?.eng || "",
    hp: data.hits?.average ?? 10,
    hitDice: data.hits?.formula || "",
    ac: data.armorClass ?? 10,
    armorType: Array.isArray(data.armors) ? data.armors.map((a: any) => a.name).join(", ") : "",
    dexMod,
    initiativeBonus: data.initiativeBonus ?? dexMod, // Иногда у существ свой бонус инициативы
    cr: String(data.challengeRating ?? "0"),
    size: data.size?.rus || "Средний",
    gridSize: getGridSize(data.size?.rus),
    type: typeText,
    speed: speedText,
    stats,
    tokenUrl: rawImage || FALLBACK_TOKEN_URL,
    sourceUrl: pageUrl,
  };
}

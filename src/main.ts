import OBR, { buildImage } from "@owlbear-rodeo/sdk";
import { parseMonsterFromTtgUrl, type ParsedMonster } from "./ttgParser";

const RECOMBAT_TOKEN_KEY = "com.toaldo27.recombat/token";

// Вспомогательная функция для получения реальных размеров картинки
function getImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 256,
        height: img.naturalHeight || 256,
      });
    };
    img.onerror = () => {
      resolve({ width: 256, height: 256 });
    };
    img.src = url;
  });
}

export async function importAndSpawnFromUrl(url: string) {
  try {
    OBR.notification.show("Загружаю существо с TTG Club...");
    const monster: ParsedMonster = await parseMonsterFromTtgUrl(url);

    // 1. Узнаем реальное разрешение картинки с TTG Club
    const { width: imgWidth, height: imgHeight } = await getImageDimensions(monster.tokenUrl);

    // 2. Получаем центр видимой области карты
    const viewWidth = await OBR.viewport.getWidth();
    const viewHeight = await OBR.viewport.getHeight();
    const position = await OBR.viewport.inverseTransformPoint({
      x: viewWidth / 2,
      y: viewHeight / 2,
    });

    // 3. Формируем токен с точным DPI под размер существа (gridSize: 1, 2, 3, 4)
    const token = buildImage(
      {
        height: imgHeight,
        width: imgWidth,
        url: monster.tokenUrl,
        mime: "image/webp",
      },
      {
        dpi: imgWidth / monster.gridSize,
        offset: { x: imgWidth / 2, y: imgHeight / 2 },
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
    OBR.notification.show(`Готово: ${monster.name} (КД ${monster.ac}, ХП ${monster.hp})`);
    return monster;
  } catch (err: any) {
    OBR.notification.show(`Ошибка: ${err.message}`, "ERROR");
    throw err;
  }
}

// Инициализация интерфейса плагина в Owlbear Rodeo
OBR.onReady(() => {
  const app = document.querySelector<HTMLDivElement>("#app")!;

  app.innerHTML = `
    <div style="padding: 12px; font-family: sans-serif; color: #f1f5f9; background: #1e293b; min-height: 100vh; box-sizing: border-box;">
      <h3 style="margin: 0 0 12px 0; font-size: 16px;">Импорт с TTG Club</h3>
      
      <input 
        type="text" 
        id="ttg-url-input" 
        placeholder="Вставьте ссылку (например, https://ttg.club)" 
        style="width: 100%; padding: 8px; margin-bottom: 10px; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box;" 
      />
      
      <button 
        id="spawn-url-btn" 
        style="width: 100%; background: #10b981; color: white; border: none; padding: 8px 12px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 14px;"
      >
        + Создать на сцене
      </button>

      <div id="last-imported" style="margin-top: 14px; font-size: 13px; color: #cbd5e1;"></div>
    </div>
  `;

  const urlInput = document.getElementById("ttg-url-input") as HTMLInputElement;
  const spawnBtn = document.getElementById("spawn-url-btn") as HTMLButtonElement;
  const infoBox = document.getElementById("last-imported")!;

  spawnBtn.addEventListener("click", async () => {
    const url = urlInput.value.trim();
    if (!url) {
      OBR.notification.show("Введите ссылку на существо!", "WARNING");
      return;
    }

    spawnBtn.disabled = true;
    spawnBtn.textContent = "Загрузка...";

    try {
      const monster = await importAndSpawnFromUrl(url);
      infoBox.innerHTML = `
        <div style="background: #334155; padding: 8px; border-radius: 6px;">
          <b>Последний добавленный:</b><br/>
          ${monster.name} (КД: ${monster.ac}, ХП: ${monster.hp}, Иниц: ${monster.initiativeBonus >= 0 ? "+" : ""}${monster.initiativeBonus})
        </div>
      `;
      urlInput.value = "";
    } finally {
      spawnBtn.disabled = false;
      spawnBtn.textContent = "+ Создать на сцене";
    }
  });
});

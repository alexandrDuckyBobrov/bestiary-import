import OBR, { buildImage } from "@owlbear-rodeo/sdk";
import { parseMonsterFromTtgUrl, type ParsedMonster } from "./ttgParser";

const RECOMBAT_TOKEN_KEY = "com.toaldo27.recombat/token";
const ROOM_BESTIARY_KEY = "com.ttg-import/bestiary";

// Получение реальных размеров картинки для точного DPI
function getImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 256,
        height: img.naturalHeight || 256,
      });
    };
    img.onerror = () => resolve({ width: 256, height: 256 });
    img.src = url;
  });
}

// Создание существа на сцене с профилем REcombat
async function spawnMonsterOnScene(monster: ParsedMonster) {
  const { width: imgWidth, height: imgHeight } = await getImageDimensions(monster.tokenUrl);

  const viewWidth = await OBR.viewport.getWidth();
  const viewHeight = await OBR.viewport.getHeight();
  const position = await OBR.viewport.inverseTransformPoint({
    x: viewWidth / 2,
    y: viewHeight / 2,
  });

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
  OBR.notification.show(`Создан: ${monster.name} (КД ${monster.ac}, ХП ${monster.hp})`);
}

// Загрузка сохранённого списка существ из комнаты Owlbear Rodeo
async function loadRoomMonsters(): Promise<ParsedMonster[]> {
  try {
    const metadata = await OBR.room.getMetadata();
    const list = metadata[ROOM_BESTIARY_KEY];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// Сохранение списка существ в комнату Owlbear Rodeo
async function saveRoomMonsters(list: ParsedMonster[]) {
  await OBR.room.setMetadata({
    [ROOM_BESTIARY_KEY]: list,
  });
}

// Инициализация интерфейса (только для GM)
OBR.onReady(async () => {
  const app = document.querySelector<HTMLDivElement>("#app")!;

  // Проверяем роль текущего пользователя
  const role = await OBR.player.getRole();
  if (role !== "GM") {
    app.innerHTML = `
      <div style="padding: 16px; font-family: sans-serif; color: #94a3b8; background: #1e293b; min-height: 100vh; box-sizing: border-box; text-align: center;">
        Этот инструмент доступен только мастеру (GM).
      </div>
    `;
    // Принудительно закрываем окно плагина, если игрок попытался его открыть
    await OBR.action.close();
    return;
  }

  app.innerHTML = `
    <div style="padding: 12px; font-family: sans-serif; color: #f1f5f9; background: #1e293b; min-height: 100vh; box-sizing: border-box;">
      <h3 style="margin: 0 0 10px 0; font-size: 16px;">Бестиарий TTG Club</h3>
      
      <div style="display: flex; gap: 6px; margin-bottom: 10px;">
        <input 
          type="text" 
          id="ttg-url-input" 
          placeholder="Ссылка на TTG Club..." 
          style="flex: 1; padding: 7px; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; font-size: 13px;" 
        />
        <button 
          id="import-btn" 
          style="background: #10b981; color: white; border: none; padding: 0 12px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 13px;"
        >
          + Импорт
        </button>
      </div>

      <input 
        type="text" 
        id="search-input" 
        placeholder="🔍 Поиск по сохранённым..." 
        style="width: 100%; padding: 7px; margin-bottom: 10px; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box; font-size: 13px;" 
      />
      
      <div id="monster-list" style="display: flex; flex-direction: column; gap: 6px; max-height: 270px; overflow-y: auto;"></div>
    </div>
  `;

  const urlInput = document.getElementById("ttg-url-input") as HTMLInputElement;
  const importBtn = document.getElementById("import-btn") as HTMLButtonElement;
  const searchInput = document.getElementById("search-input") as HTMLInputElement;
  const listContainer = document.getElementById("monster-list")!;

  let monsters: ParsedMonster[] = await loadRoomMonsters();

  function renderList(filter = "") {
    const filtered = monsters.filter((m) =>
      m.name.toLowerCase().includes(filter.toLowerCase())
    );

    if (filtered.length === 0) {
      listContainer.innerHTML = `<div style="color: #94a3b8; font-size: 13px; text-align: center; padding: 20px 0;">Список пуст. Вставьте ссылку с TTG Club выше, чтобы добавить существо.</div>`;
      return;
    }

    listContainer.innerHTML = filtered
      .map(
        (m) => `
        <div style="background: #334155; padding: 8px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; gap: 6px;">
          <div style="overflow: hidden;">
            <div style="font-weight: bold; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${m.name}</div>
            <div style="font-size: 11px; color: #cbd5e1;">
              КД: <b>${m.ac}</b> | ХП: <b>${m.hp}</b> | Иниц: <b>${m.initiativeBonus >= 0 ? "+" + m.initiativeBonus : m.initiativeBonus}</b>
            </div>
          </div>
          <div style="display: flex; gap: 4px; flex-shrink: 0;">
            <button 
              data-id="${m.id}" 
              class="spawn-btn" 
              style="background: #3b82f6; color: white; border: none; padding: 5px 8px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 11px;"
            >
              На стол
            </button>
            <button 
              data-id="${m.id}" 
              class="del-btn" 
              style="background: #ef4444; color: white; border: none; padding: 5px 7px; border-radius: 4px; cursor: pointer; font-size: 11px;"
            >
              ✕
            </button>
          </div>
        </div>
      `
      )
      .join("");

    listContainer.querySelectorAll(".spawn-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const found = monsters.find((m) => m.id === id);
        if (found) spawnMonsterOnScene(found);
      });
    });

    listContainer.querySelectorAll(".del-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-id");
        monsters = monsters.filter((m) => m.id !== id);
        await saveRoomMonsters(monsters);
        renderList(searchInput.value);
      });
    });
  }

  importBtn.addEventListener("click", async () => {
    const url = urlInput.value.trim();
    if (!url) {
      OBR.notification.show("Вставьте ссылку на существо!", "WARNING");
      return;
    }

    importBtn.disabled = true;
    importBtn.textContent = "...";

    try {
      const monster = await parseMonsterFromTtgUrl(url);
      monsters = [monster, ...monsters.filter((m) => m.id !== monster.id)];
      await saveRoomMonsters(monsters);
      renderList(searchInput.value);

      await spawnMonsterOnScene(monster);
      urlInput.value = "";
    } catch (err: any) {
      OBR.notification.show(`Ошибка: ${err.message}`, "ERROR");
    } finally {
      importBtn.disabled = false;
      importBtn.textContent = "+ Импорт";
    }
  });

  searchInput.addEventListener("input", (e) => {
    renderList((e.target as HTMLInputElement).value);
  });

  renderList();
});


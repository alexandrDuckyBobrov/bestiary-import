import OBR from "@owlbear-rodeo/sdk";
import { parseMonsterFromTtgUrl, type ParsedMonster } from "./ttgParser";
import { spawnMonsterOnScene } from "./tokenSpawner";
import { STYLES } from "./styles";

export interface MainViewHandlers {
  onUpdateList: (newList: ParsedMonster[]) => Promise<void>;
  onEdit: (monster: ParsedMonster) => void;
  onCreateNew: () => void;
}

export function renderMainView(
  app: HTMLDivElement,
  monsters: ParsedMonster[],
  handlers: MainViewHandlers
) {
  let searchQuery = "";

  app.innerHTML = `
    <div style="${STYLES.container}">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
        <h3 style="margin: 0; font-size: 15px;">Бестиарий TTG Club</h3>
        <button id="create-custom-btn" style="${STYLES.btnSecondary}">+ Вручную</button>
      </div>
      
      <div style="display: flex; gap: 6px; margin-bottom: 8px;">
        <input id="ttg-url-input" type="text" placeholder="Ссылка на TTG Club..." style="${STYLES.input} flex: 1;" />
        <button id="import-btn" style="${STYLES.btnPrimary}">+ Импорт</button>
      </div>

      <input id="search-input" type="text" placeholder="🔍 Поиск по сохранённым..." style="${STYLES.input} margin-bottom: 10px;" />
      
      <div id="monster-list" style="display: flex; flex-direction: column; gap: 6px; max-height: 265px; overflow-y: auto;"></div>
    </div>
  `;

  const urlInput = document.getElementById("ttg-url-input") as HTMLInputElement;
  const importBtn = document.getElementById("import-btn") as HTMLButtonElement;
  const searchInput = document.getElementById("search-input") as HTMLInputElement;
  const listContainer = document.getElementById("monster-list")!;

  function renderItems() {
    const filtered = monsters.filter((m) =>
      m.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (filtered.length === 0) {
      listContainer.innerHTML = `<div style="color: #94a3b8; text-align: center; padding: 20px 0;">Список пуст. Вставьте ссылку или нажмите «+ Вручную».</div>`;
      return;
    }

    listContainer.innerHTML = filtered
      .map(
        (m) => `
        <div style="${STYLES.card}">
          <div style="overflow: hidden;">
            <div style="font-weight: bold; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${m.name}</div>
            <div style="font-size: 11px; color: #cbd5e1;">
              КД: <b>${m.ac}</b> | ХП: <b>${m.hp}</b> | Иниц: <b>${m.initiativeBonus >= 0 ? "+" + m.initiativeBonus : m.initiativeBonus}</b>
            </div>
          </div>
          <div style="display: flex; gap: 4px; flex-shrink: 0;">
            <button data-id="${m.id}" class="spawn-btn" style="background: #3b82f6; color: white; border: none; padding: 5px 7px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 11px;">На стол</button>
            <button data-id="${m.id}" class="edit-btn" style="background: #f59e0b; color: white; border: none; padding: 5px 7px; border-radius: 4px; cursor: pointer; font-size: 11px;">✎</button>
            <button data-id="${m.id}" class="del-btn" style="background: #ef4444; color: white; border: none; padding: 5px 6px; border-radius: 4px; cursor: pointer; font-size: 11px;">✕</button>
          </div>
        </div>`
      )
      .join("");

    listContainer.querySelectorAll(".spawn-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = monsters.find((m) => m.id === btn.getAttribute("data-id"));
        if (found) spawnMonsterOnScene(found);
      });
    });

    listContainer.querySelectorAll(".edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = monsters.find((m) => m.id === btn.getAttribute("data-id"));
        if (found) handlers.onEdit({ ...found });
      });
    });

    listContainer.querySelectorAll(".del-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-id");
        monsters = monsters.filter((m) => m.id !== id);
        await handlers.onUpdateList(monsters);
        renderItems();
      });
    });
  }

  document.getElementById("create-custom-btn")!.addEventListener("click", handlers.onCreateNew);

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
      await handlers.onUpdateList(monsters);
      renderItems();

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
    searchQuery = (e.target as HTMLInputElement).value;
    renderItems();
  });

  renderItems();
}

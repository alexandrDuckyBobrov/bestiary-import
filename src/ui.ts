import OBR from "@owlbear-rodeo/sdk";
import { parseMonsterFromTtgUrl, type ParsedMonster } from "./ttgParser";
import { saveRoomMonsters } from "./storage";
import { compressUploadedImage, spawnMonsterOnScene } from "./tokenSpawner";

export function initPluginUI(app: HTMLDivElement, initialMonsters: ParsedMonster[]) {
  let monsters: ParsedMonster[] = [...initialMonsters];
  let editingMonster: ParsedMonster | null = null;
  let searchQuery = "";

  function renderMainView() {
    app.innerHTML = `
      <div style="padding: 12px; font-family: sans-serif; color: #f1f5f9; background: #1e293b; min-height: 100vh; box-sizing: border-box;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
          <h3 style="margin: 0; font-size: 15px;">Бестиарий TTG Club</h3>
          <button 
            id="create-custom-btn" 
            style="background: #475569; color: #f8fafc; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; font-size: 11px;"
          >
            + Вручную
          </button>
        </div>
        
        <div style="display: flex; gap: 6px; margin-bottom: 8px;">
          <input 
            type="text" 
            id="ttg-url-input" 
            placeholder="Ссылка на TTG Club..." 
            style="flex: 1; padding: 7px; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; font-size: 12px;" 
          />
          <button 
            id="import-btn" 
            style="background: #10b981; color: white; border: none; padding: 0 10px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 12px;"
          >
            + Импорт
          </button>
        </div>

        <input 
          type="text" 
          id="search-input" 
          value="${searchQuery}"
          placeholder="🔍 Поиск по сохранённым..." 
          style="width: 100%; padding: 7px; margin-bottom: 10px; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box; font-size: 12px;" 
        />
        
        <div id="monster-list" style="display: flex; flex-direction: column; gap: 6px; max-height: 265px; overflow-y: auto;"></div>
      </div>
    `;

    const urlInput = document.getElementById("ttg-url-input") as HTMLInputElement;
    const importBtn = document.getElementById("import-btn") as HTMLButtonElement;
    const searchInput = document.getElementById("search-input") as HTMLInputElement;
    const createCustomBtn = document.getElementById("create-custom-btn") as HTMLButtonElement;
    const listContainer = document.getElementById("monster-list")!;

    function renderItems() {
      const filtered = monsters.filter((m) =>
        m.name.toLowerCase().includes(searchQuery.toLowerCase())
      );

      if (filtered.length === 0) {
        listContainer.innerHTML = `<div style="color: #94a3b8; font-size: 12px; text-align: center; padding: 20px 0;">Список пуст. Вставьте ссылку с TTG Club или нажмите «+ Вручную».</div>`;
        return;
      }

      listContainer.innerHTML = filtered
        .map(
          (m) => `
          <div style="background: #334155; padding: 7px 8px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; gap: 6px;">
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
                style="background: #3b82f6; color: white; border: none; padding: 5px 7px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 11px;"
              >
                На стол
              </button>
              <button 
                data-id="${m.id}" 
                class="edit-btn" 
                title="Редактировать"
                style="background: #f59e0b; color: white; border: none; padding: 5px 7px; border-radius: 4px; cursor: pointer; font-size: 11px;"
              >
                ✎
              </button>
              <button 
                data-id="${m.id}" 
                class="del-btn" 
                title="Удалить"
                style="background: #ef4444; color: white; border: none; padding: 5px 6px; border-radius: 4px; cursor: pointer; font-size: 11px;"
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
          const found = monsters.find((m) => m.id === btn.getAttribute("data-id"));
          if (found) spawnMonsterOnScene(found);
        });
      });

      listContainer.querySelectorAll(".edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const found = monsters.find((m) => m.id === btn.getAttribute("data-id"));
          if (found) {
            editingMonster = { ...found };
            renderEditView();
          }
        });
      });

      listContainer.querySelectorAll(".del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.getAttribute("data-id");
          monsters = monsters.filter((m) => m.id !== id);
          await saveRoomMonsters(monsters);
          renderItems();
        });
      });
    }

    createCustomBtn.addEventListener("click", () => {
      editingMonster = {
        id: crypto.randomUUID(),
        name: "Новое существо",
        engName: "",
        hp: 10,
        hitDice: "",
        ac: 10,
        armorType: "",
        dexMod: 0,
        initiativeBonus: 0,
        cr: "0",
        size: "Средний",
        gridSize: 1,
        type: "монстр",
        speed: "30 фт.",
        stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        tokenUrl: "",
        sourceUrl: "",
      };
      renderEditView();
    });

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

  function renderEditView() {
    if (!editingMonster) return;
    const m = editingMonster;

    app.innerHTML = `
      <div style="padding: 12px; font-family: sans-serif; color: #f1f5f9; background: #1e293b; min-height: 100vh; box-sizing: border-box; font-size: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
          <h3 style="margin: 0; font-size: 15px;">Редактирование</h3>
          <button id="cancel-edit-btn" style="background: #475569; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; font-size: 11px;">← Назад</button>
        </div>

        <label style="display: block; margin-bottom: 3px; color: #cbd5e1;">Имя существа</label>
        <input id="edit-name" type="text" value="${m.name}" style="width: 100%; padding: 6px; margin-bottom: 8px; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box;" />

        <div style="display: flex; gap: 6px; margin-bottom: 8px;">
          <div style="flex: 1;">
            <label style="display: block; margin-bottom: 3px; color: #cbd5e1;">КД (AC)</label>
            <input id="edit-ac" type="number" value="${m.ac}" style="width: 100%; padding: 6px; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box;" />
          </div>
          <div style="flex: 1;">
            <label style="display: block; margin-bottom: 3px; color: #cbd5e1;">Макс. ХП</label>
            <input id="edit-hp" type="number" value="${m.hp}" style="width: 100%; padding: 6px; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box;" />
          </div>
          <div style="flex: 1;">
            <label style="display: block; margin-bottom: 3px; color: #cbd5e1;">Инициатива</label>
            <input id="edit-init" type="number" value="${m.initiativeBonus}" style="width: 100%; padding: 6px; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box;" />
          </div>
        </div>

        <label style="display: block; margin-bottom: 3px; color: #cbd5e1;">Размер на сетке</label>
        <select id="edit-size" style="width: 100%; padding: 6px; margin-bottom: 8px; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box;">
          <option value="1" ${m.gridSize === 1 ? "selected" : ""}>1x1 (Средний / Маленький)</option>
          <option value="2" ${m.gridSize === 2 ? "selected" : ""}>2x2 (Большой)</option>
          <option value="3" ${m.gridSize === 3 ? "selected" : ""}>3x3 (Огромный)</option>
<option value="4" ${m.gridSize === 4 ? "selected" : ""}>4x4 (Громадный)
Ссылка на картинку токена
<input id="edit-img-url" type="text" value="${m.tokenUrl.startsWith("data:") ? "" : m.tokenUrl}" placeholder="https://... или загрузите файл ниже" style="width: 100%; padding: 6px; margin-bottom: 6px; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box;" />
📁 Загрузить картинку с ПК
Сохранить карточку


`;
const nameInput = document.getElementById("edit-name") as HTMLInputElement;
const acInput = document.getElementById("edit-ac") as HTMLInputElement;
const hpInput = document.getElementById("edit-hp") as HTMLInputElement;
const initInput = document.getElementById("edit-init") as HTMLInputElement;
const sizeSelect = document.getElementById("edit-size") as HTMLSelectElement;
const imgUrlInput = document.getElementById("edit-img-url") as HTMLInputElement;
const imgFileInput = document.getElementById("edit-img-file") as HTMLInputElement;
let uploadedDataUrl: string | null = m.tokenUrl.startsWith("data:") ? m.tokenUrl : null;
imgFileInput.addEventListener("change", async (e) => {
const file = (e.target as HTMLInputElement).files?.[0];
if (!file) return;
try {
uploadedDataUrl = await compressUploadedImage(file);
imgUrlInput.value = "";
imgUrlInput.placeholder = "✓ Локальный файл загружен";
OBR.notification.show("Картинка сжата и готова к сохранению");
} catch (err: any) {
OBR.notification.show(err.message, "ERROR");
}
});
document.getElementById("cancel-edit-btn")!.addEventListener("click", () => {
editingMonster = null;
renderMainView();
});
document.getElementById("save-edit-btn")!.addEventListener("click", async () => {
const finalUrl = imgUrlInput.value.trim() || uploadedDataUrl || "";
const updated: ParsedMonster = {
...m,
name: nameInput.value.trim() || "Без имени",
ac: parseInt(acInput.value, 10) || 10,
hp: Math.max(1, parseInt(hpInput.value, 10) || 10),
initiativeBonus: parseInt(initInput.value, 10) || 0,
gridSize: parseInt(sizeSelect.value, 10) || 1,
tokenUrl: finalUrl,
};
const exists = monsters.some((item) => item.id === updated.id);
monsters = exists
? monsters.map((item) => (item.id === updated.id ? updated : item))
: [updated, ...monsters];
await saveRoomMonsters(monsters);
editingMonster = null;
OBR.notification.show(Карточка «${updated.name}» сохранена);
renderMainView();
});
}
renderMainView();
}
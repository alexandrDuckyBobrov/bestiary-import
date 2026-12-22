import OBR from "@owlbear-rodeo/sdk";
import type { ParsedMonster } from "./ttgParser";
import { compressUploadedImage } from "./tokenSpawner";
import { STYLES } from "./styles";

export function renderEditView(
  app: HTMLDivElement,
  monster: ParsedMonster,
  onSave: (updated: ParsedMonster) => Promise<void>,
  onCancel: () => void
) {
  const isDataUrl = monster.tokenUrl.startsWith("data:");

  app.innerHTML = `
    <div style="${STYLES.container}">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
        <h3 style="margin: 0; font-size: 15px;">Редактирование</h3>
        <button id="cancel-edit-btn" style="${STYLES.btnSecondary}">← Назад</button>
      </div>

      <label style="${STYLES.label}">Имя существа</label>
      <input id="edit-name" type="text" value="${monster.name}" style="${STYLES.input} margin-bottom: 8px;" />

      <div style="display: flex; gap: 6px; margin-bottom: 8px;">
        <div style="flex: 1;">
          <label style="${STYLES.label}">КД (AC)</label>
          <input id="edit-ac" type="number" value="${monster.ac}" style="${STYLES.input}" />
        </div>
        <div style="flex: 1;">
          <label style="${STYLES.label}">Макс. ХП</label>
          <input id="edit-hp" type="number" value="${monster.hp}" style="${STYLES.input}" />
        </div>
        <div style="flex: 1;">
          <label style="${STYLES.label}">Инициатива</label>
          <input id="edit-init" type="number" value="${monster.initiativeBonus}" style="${STYLES.input}" />
        </div>
      </div>

      <label style="${STYLES.label}">Размер на сетке</label>
      <select id="edit-size" style="${STYLES.input} margin-bottom: 8px;">
        <option value="1" ${monster.gridSize === 1 ? "selected" : ""}>1x1 (Средний / Маленький)</option>
        <option value="2" ${monster.gridSize === 2 ? "selected" : ""}>2x2 (Большой)</option>
        <option value="3" ${monster.gridSize === 3 ? "selected" : ""}>3x3 (Огромный)</option>
        <option value="4" ${monster.gridSize === 4 ? "selected" : ""}>4x4 (Громадный)</option>
      </select>

      <label style="${STYLES.label}">Картинка токена</label>
      <input id="edit-img-url" type="text" value="${isDataUrl ? "" : monster.tokenUrl}" placeholder="https://... или выберите ниже" style="${STYLES.input} margin-bottom: 6px;" />

      <div style="display: flex; gap: 6px; margin-bottom: 10px;">
        <button id="obr-library-btn" type="button" style="flex: 1; background: #6366f1; color: white; border: none; padding: 6px; border-radius: 4px; cursor: pointer; font-size: 11px; font-weight: bold;">
          🦉 Библиотека OBR
        </button>
        <label style="flex: 1; cursor: pointer; background: #334155; padding: 6px; border-radius: 4px; text-align: center; font-size: 11px;">
          📁 С компьютера
          <input id="edit-img-file" type="file" accept="image/*" style="display: none;" />
        </label>
      </div>

      <button id="save-edit-btn" style="${STYLES.btnPrimary} width: 100%; padding: 8px;">
        Сохранить карточку
      </button>
    </div>
  `;

  let uploadedDataUrl: string | null = isDataUrl ? monster.tokenUrl : null;

  const imgUrlInput = document.getElementById("edit-img-url") as HTMLInputElement;
  const imgFileInput = document.getElementById("edit-img-file") as HTMLInputElement;
  const obrLibraryBtn = document.getElementById("obr-library-btn") as HTMLButtonElement;

  // Выбор токена напрямую из облачной библиотеки Owlbear Rodeo
  obrLibraryBtn.addEventListener("click", async () => {
    try {
      const images = await OBR.assets.downloadImages(false);
      if (images && images.length > 0) {
        const selected = images[0];
        imgUrlInput.value = selected.image.url;
        uploadedDataUrl = null;
        OBR.notification.show(`Выбран токен: ${selected.name}`);
      }
    } catch (err) {
      console.error("Ошибка выбора из библиотеки OBR:", err);
    }
  });

  // Загрузка с компьютера
  imgFileInput.addEventListener("change", async (e) => {
    const files = (e.target as HTMLInputElement).files;
    const file = files ? files[0] : null;
    if (!file) return;

    try {
      uploadedDataUrl = await compressUploadedImage(file);
      imgUrlInput.value = "";
      imgUrlInput.placeholder = "✓ Файл загружен";
      OBR.notification.show("Картинка сжата и готова");
    } catch (err: any) {
      OBR.notification.show(err.message, "ERROR");
    }
  });

  document.getElementById("cancel-edit-btn")!.addEventListener("click", onCancel);

  document.getElementById("save-edit-btn")!.addEventListener("click", async () => {
    const nameInput = document.getElementById("edit-name") as HTMLInputElement;
    const acInput = document.getElementById("edit-ac") as HTMLInputElement;
    const hpInput = document.getElementById("edit-hp") as HTMLInputElement;
    const initInput = document.getElementById("edit-init") as HTMLInputElement;
    const sizeSelect = document.getElementById("edit-size") as HTMLSelectElement;

    const updated: ParsedMonster = {
      ...monster,
      name: nameInput.value.trim() || "Без имени",
      ac: parseInt(acInput.value, 10) || 10,
      hp: Math.max(1, parseInt(hpInput.value, 10) || 10),
      initiativeBonus: parseInt(initInput.value, 10) || 0,
      gridSize: parseInt(sizeSelect.value, 10) || 1,
      tokenUrl: imgUrlInput.value.trim() || uploadedDataUrl || "",
    };

    await onSave(updated);
  });
}

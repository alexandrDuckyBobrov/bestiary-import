import OBR from "@owlbear-rodeo/sdk";
import type { ParsedMonster } from "./ttgParser";
import { saveRoomMonsters } from "./storage";
import { renderMainView } from "./mainView";
import { renderEditView } from "./editView";

export function initPluginUI(app: HTMLDivElement, initialMonsters: ParsedMonster[]) {
  let monsters: ParsedMonster[] = [...initialMonsters];

  const showMain = () => {
    renderMainView(app, monsters, {
      onUpdateList: async (newList) => {
        monsters = newList;
        await saveRoomMonsters(monsters);
      },
      onEdit: (monster) => showEdit(monster),
      onCreateNew: () =>
        showEdit({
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
        }),
    });
  };

  const showEdit = (monster: ParsedMonster) => {
    renderEditView(
      app,
      monster,
      async (updated) => {
        const exists = monsters.some((item) => item.id === updated.id);
        monsters = exists
          ? monsters.map((item) => (item.id === updated.id ? updated : item))
          : [updated, ...monsters];

        await saveRoomMonsters(monsters);
        OBR.notification.show(`Карточка «${updated.name}» сохранена`);
        showMain();
      },
      showMain
    );
  };

  showMain();
}

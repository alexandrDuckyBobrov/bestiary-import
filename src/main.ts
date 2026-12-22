import OBR from "@owlbear-rodeo/sdk";
import { loadRoomMonsters } from "./storage";
import { initPluginUI } from "./ui";

OBR.onReady(async () => {
  const app = document.querySelector<HTMLDivElement>("#app")!;

  const role = await OBR.player.getRole();
  if (role !== "GM") {
    app.innerHTML = `
      <div style="padding: 16px; font-family: sans-serif; color: #94a3b8; background: #1e293b; min-height: 100vh; box-sizing: border-box; text-align: center;">
        Этот инструмент доступен только мастеру (GM).
      </div>
    `;
    await OBR.action.close();
    return;
  }

  const monsters = await loadRoomMonsters();
  initPluginUI(app, monsters);
});
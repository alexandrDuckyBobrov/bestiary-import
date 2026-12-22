import OBR from "@owlbear-rodeo/sdk";
import type { ParsedMonster } from "./ttgParser";

const ROOM_BESTIARY_KEY = "com.ttg-import/bestiary";

export async function loadRoomMonsters(): Promise<ParsedMonster[]> {
  try {
    const metadata = await OBR.room.getMetadata();
    const list = metadata[ROOM_BESTIARY_KEY];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function saveRoomMonsters(list: ParsedMonster[]): Promise<void> {
  await OBR.room.setMetadata({
    [ROOM_BESTIARY_KEY]: list,
  });
}

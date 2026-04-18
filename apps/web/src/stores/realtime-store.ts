import { create } from "zustand";
import type {
  ActionItem,
  Flag,
  ServerMessage,
  Sprint,
} from "@retroscope/protocol";

type RealtimeState = {
  flags: Flag[];
  actionItems: ActionItem[];
  sprint: Sprint | null;
  setFlags: (f: Flag[]) => void;
  setActionItems: (a: ActionItem[]) => void;
  setSprint: (s: Sprint | null) => void;
  apply: (msg: ServerMessage) => void;
  reset: () => void;
};

function upsert<T extends { id: string }>(arr: T[], item: T): T[] {
  const idx = arr.findIndex((x) => x.id === item.id);
  if (idx === -1) return [item, ...arr];
  const copy = arr.slice();
  copy[idx] = item;
  return copy;
}

export const useRealtimeStore = create<RealtimeState>((set) => ({
  flags: [],
  actionItems: [],
  sprint: null,
  setFlags: (flags) => set({ flags }),
  setActionItems: (actionItems) => set({ actionItems }),
  setSprint: (sprint) => set({ sprint }),
  reset: () => set({ flags: [], actionItems: [], sprint: null }),
  apply: (msg) =>
    set((s) => {
      switch (msg.type) {
        case "flag:created":
          return { flags: upsert(s.flags, msg.payload.flag) };
        case "flag:updated":
          return { flags: upsert(s.flags, msg.payload.flag) };
        case "flag:deleted":
          return {
            flags: s.flags.filter((f) => f.id !== msg.payload.flag_id),
          };
        case "action-item:created":
          return {
            actionItems: upsert(s.actionItems, msg.payload.action_item),
          };
        case "action-item:updated":
          return {
            actionItems: upsert(s.actionItems, msg.payload.action_item),
          };
        case "sprint:updated":
          return { sprint: msg.payload.sprint };
        default:
          return s;
      }
    }),
}));

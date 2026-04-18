// In-memory presence map. Single-process only — if the backend scales
// horizontally, this should be replaced with a Redis set per team.
import type { WebSocket } from "ws";

interface Entry {
  userId: string;
  socket: WebSocket;
}

const byTeam = new Map<string, Set<Entry>>();

export function join(teamId: string, entry: Entry): void {
  let set = byTeam.get(teamId);
  if (!set) {
    set = new Set();
    byTeam.set(teamId, set);
  }
  set.add(entry);
}

export function leave(teamId: string, entry: Entry): void {
  const set = byTeam.get(teamId);
  if (!set) return;
  set.delete(entry);
  if (set.size === 0) byTeam.delete(teamId);
}

export function membersOf(teamId: string): Entry[] {
  const s = byTeam.get(teamId);
  return s ? Array.from(s) : [];
}

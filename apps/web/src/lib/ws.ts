import type { ClientMessage, ServerMessage } from "@retroscope/protocol";
import { parseServerMessage } from "@retroscope/protocol";

export type WsStatus = "idle" | "connecting" | "open" | "closed" | "error";

type Listener = (msg: ServerMessage) => void;
type StatusListener = (s: WsStatus) => void;

const BACKEND_URL =
  (import.meta.env.VITE_BACKEND_URL as string | undefined) ?? "";

function wsUrl(token: string): string {
  // Empty BACKEND_URL → use current origin (Vite proxies /ws to backend).
  // Non-empty → explicit host (deployed envs).
  const base = BACKEND_URL || window.location.origin;
  const u = new URL(base);
  const proto = u.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${u.host}/ws?token=${encodeURIComponent(token)}`;
}

class RetroWs {
  private socket: WebSocket | null = null;
  private token: string | null = null;
  private listeners = new Set<Listener>();
  private statusListeners = new Set<StatusListener>();
  private status: WsStatus = "idle";
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private subscribedTeams = new Set<string>();
  private explicitlyClosed = false;

  connect(token: string): void {
    if (this.token === token && (this.status === "open" || this.status === "connecting"))
      return;
    this.token = token;
    this.explicitlyClosed = false;
    this.open();
  }

  disconnect(): void {
    this.explicitlyClosed = true;
    this.reconnectAttempt = 0;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        /* ignore */
      }
    }
    this.socket = null;
    this.setStatus("closed");
  }

  subscribe(teamId: string): void {
    this.subscribedTeams.add(teamId);
    this.send({
      type: "subscribe",
      payload: { team_id: teamId },
      ts: new Date().toISOString(),
    });
  }

  unsubscribe(teamId: string): void {
    this.subscribedTeams.delete(teamId);
    this.send({
      type: "unsubscribe",
      payload: { team_id: teamId },
      ts: new Date().toISOString(),
    });
  }

  send(msg: ClientMessage): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(msg));
    }
  }

  onMessage(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onStatus(fn: StatusListener): () => void {
    this.statusListeners.add(fn);
    fn(this.status);
    return () => this.statusListeners.delete(fn);
  }

  getStatus(): WsStatus {
    return this.status;
  }

  private setStatus(s: WsStatus) {
    this.status = s;
    for (const l of this.statusListeners) l(s);
  }

  private open() {
    if (!this.token) return;
    this.setStatus("connecting");
    try {
      this.socket = new WebSocket(wsUrl(this.token));
    } catch {
      this.setStatus("error");
      this.scheduleReconnect();
      return;
    }

    this.socket.addEventListener("open", () => {
      this.setStatus("open");
      this.reconnectAttempt = 0;
      // Re-subscribe
      for (const t of this.subscribedTeams) {
        this.send({
          type: "subscribe",
          payload: { team_id: t },
          ts: new Date().toISOString(),
        });
      }
    });

    this.socket.addEventListener("message", (ev) => {
      try {
        const data = JSON.parse(typeof ev.data === "string" ? ev.data : "");
        const parsed = parseServerMessage(data);
        for (const l of this.listeners) l(parsed);
      } catch {
        // ignore malformed frames
      }
    });

    this.socket.addEventListener("close", () => {
      this.setStatus("closed");
      if (!this.explicitlyClosed) this.scheduleReconnect();
    });

    this.socket.addEventListener("error", () => {
      this.setStatus("error");
    });
  }

  private scheduleReconnect() {
    if (this.explicitlyClosed) return;
    if (this.reconnectTimer) return;
    const delay = Math.min(30_000, 1000 * 2 ** this.reconnectAttempt);
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.open();
    }, delay);
  }
}

export const retroWs = new RetroWs();

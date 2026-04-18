import { useEffect, useState } from "react";
import { retroWs, type WsStatus } from "@/lib/ws";
import { useAuthStore } from "@/stores/auth-store";
import { useRealtimeStore } from "@/stores/realtime-store";
import { useTeamStore } from "@/stores/team-store";
import { toast } from "sonner";

export function useRealtime(): WsStatus {
  const [status, setStatus] = useState<WsStatus>(retroWs.getStatus());
  const jwt = useAuthStore((s) => s.session?.jwt);
  const teamId = useTeamStore((s) => s.currentTeamId);
  const apply = useRealtimeStore((s) => s.apply);

  useEffect(() => {
    if (!jwt) return;
    retroWs.connect(jwt);
    const off = retroWs.onStatus(setStatus);
    return () => {
      off();
    };
  }, [jwt]);

  useEffect(() => {
    if (!teamId) return;
    retroWs.subscribe(teamId);
    return () => {
      retroWs.unsubscribe(teamId);
    };
  }, [teamId, status]);

  useEffect(() => {
    const off = retroWs.onMessage((msg) => {
      apply(msg);
      if (msg.type === "flag:created") {
        toast.message("New flag", {
          description: `${msg.payload.flag.label}`,
        });
      }
      if (msg.type === "error") {
        toast.error(msg.payload.message);
      }
    });
    return () => {
      off();
    };
  }, [apply]);

  return status;
}

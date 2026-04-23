import { Routes, Route, Navigate } from "react-router-dom";
import { Landing } from "@/pages/landing";
import { AuthCallback } from "@/pages/auth-callback";
import { DeviceApprove } from "@/pages/device-approve";
import { AppShell } from "@/components/layout/app-shell";
import { Dashboard } from "@/pages/dashboard";
import { DailyReports } from "@/pages/daily-reports";
import { Retro } from "@/pages/retro";
import { RetroRedirect } from "@/pages/retro-redirect";
import { Settings } from "@/pages/settings";
import { AdminTeam } from "@/pages/admin/team";
import { AdminVocabulary } from "@/pages/admin/vocabulary";
import { AdminSprints } from "@/pages/admin/sprints";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/device" element={<DeviceApprove />} />

      <Route path="/app" element={<AppShell />}>
        <Route index element={<Dashboard />} />
        <Route path="daily-reports" element={<DailyReports />} />
        <Route path="retro" element={<RetroRedirect />} />
        <Route path="retro/:sprintId" element={<Retro />} />
        <Route path="admin/team" element={<AdminTeam />} />
        <Route path="admin/vocabulary" element={<AdminVocabulary />} />
        <Route path="admin/sprints" element={<AdminSprints />} />
        <Route path="settings" element={<Settings />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

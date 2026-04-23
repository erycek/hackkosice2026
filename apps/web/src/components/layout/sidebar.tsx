import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Sparkles,
  Settings,
  Users,
  Languages,
  CalendarRange,
  ClipboardList,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useState, useEffect } from "react";

const nav = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/app/daily-reports", label: "Daily Reports", icon: ClipboardList },
  { to: "/app/retro", label: "Retrospective", icon: Sparkles },
];

const admin = [
  { to: "/app/admin/team", label: "Team", icon: Users },
  { to: "/app/admin/vocabulary", label: "Vocabulary", icon: Languages },
  { to: "/app/admin/sprints", label: "Sprints", icon: CalendarRange },
];

function Item({
  to,
  label,
  icon: Icon,
  end,
}: {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-primary/15 text-primary"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )
      }
    >
      <Icon className="h-4 w-4" />
      {label}
    </NavLink>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      <div className="flex items-center gap-2 px-2 py-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/20 text-primary">
          <Sparkles className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-bold tracking-tight">RetroScope</p>
          <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            v0.1 · Preview
          </p>
        </div>
      </div>

      <nav className="mt-4 space-y-1" onClick={onNavigate}>
        {nav.map((i) => (
          <Item key={i.to} {...i} />
        ))}
      </nav>

      <p className="mt-8 px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Admin
      </p>
      <nav className="mt-2 space-y-1" onClick={onNavigate}>
        {admin.map((i) => (
          <Item key={i.to} {...i} />
        ))}
      </nav>

      <div className="mt-auto pt-8" onClick={onNavigate}>
        <NavLink
          to="/app/settings"
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )
          }
        >
          <Settings className="h-4 w-4" />
          Settings
        </NavLink>
      </div>
    </>
  );
}

export function Sidebar({
  mobileOpen,
  onMobileClose,
}: {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}) {
  const location = useLocation();

  // Close mobile menu on route change
  useEffect(() => {
    onMobileClose?.();
  }, [location.pathname]);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-card/30 p-4 lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
            onClick={onMobileClose}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 border-r border-border bg-card p-4 shadow-xl lg:hidden">
            <SidebarContent onNavigate={onMobileClose} />
          </aside>
        </>
      )}
    </>
  );
}

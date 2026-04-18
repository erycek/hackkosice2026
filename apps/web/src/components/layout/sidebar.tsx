import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Sparkles,
  Settings,
  Users,
  Languages,
  CalendarRange,
} from "lucide-react";
import { cn } from "@/lib/cn";

const nav = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard, end: true },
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

export function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-border bg-card/30 p-4 lg:block">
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

      <nav className="mt-4 space-y-1">
        {nav.map((i) => (
          <Item key={i.to} {...i} />
        ))}
      </nav>

      <p className="mt-8 px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Admin
      </p>
      <nav className="mt-2 space-y-1">
        {admin.map((i) => (
          <Item key={i.to} {...i} />
        ))}
      </nav>

      <div className="mt-auto pt-8">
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
    </aside>
  );
}

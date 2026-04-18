import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";

import { useAuth } from "@/hooks/use-auth";
import { Activity, Code2, LineChart, Sparkles, Mail } from "lucide-react";
import { motion } from "framer-motion";
import { Navigate, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAuthStore } from "@/stores/auth-store";
import { toast } from "sonner";
import type { SessionResponse } from "@retroscope/protocol";

export function Landing() {
  const { isAuthed } = useAuth();
  const [search] = useSearchParams();
  const next = search.get("next") ?? "/app";

  if (isAuthed) return <Navigate to={next} replace />;

  return (
    <div className="relative min-h-screen overflow-hidden grain-bg">
      <nav className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-8 py-6">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/20 text-primary">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="text-base font-bold tracking-tight">RetroScope</span>
        </div>
        <div className="flex items-center gap-2" />
      </nav>

      <div className="container relative mx-auto flex min-h-screen max-w-6xl flex-col items-center justify-center px-6 pt-20 text-center">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        >
          <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-positive animate-pulse" />
            JetBrains Plugin Track · Hack Košice 2026
          </div>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.05 }}
          className="max-w-4xl text-balance text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl"
        >
          Data-driven retrospectives{" "}
          <span className="bg-gradient-to-br from-primary to-learning bg-clip-text text-transparent">
            that live where the work happens.
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.1 }}
          className="mt-6 max-w-2xl text-lg text-muted-foreground"
        >
          Flag moments in your IDE as they happen. Turn them into structured,
          code-anchored retrospectives — then measure whether your team's
          decisions actually improved anything.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.15 }}
          className="mt-10 flex flex-col items-center gap-4"
        >
          <GoogleSignInButton size="xl" next={next} />

          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <div className="h-px w-12 bg-border" />
            or
            <div className="h-px w-12 bg-border" />
          </div>

          <QuickLoginForm next={next} />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.25 }}
          className="mt-20 grid w-full grid-cols-1 gap-4 md:grid-cols-3"
        >
          <FeatureCard
            icon={Code2}
            title="IDE-native capture"
            body="Alt+Enter in IntelliJ flags the exact PSI element — class, method, or file. No context switch."
          />
          <FeatureCard
            icon={Activity}
            title="Live dashboard"
            body="Flags appear on the web board within ~100ms. Facilitate retros without copy-paste."
          />
          <FeatureCard
            icon={LineChart}
            title="Outcome-tracked"
            body="Every action item links back to the code it targets. Next sprint's data tells you if it worked."
          />
        </motion.div>

        <footer className="mt-24 pb-10 text-xs text-muted-foreground">
          <span className="opacity-70">
            JetBrains Marketplace · YouTrack-adjacent · Kotlin + TypeScript
          </span>
        </footer>
      </div>
    </div>
  );
}

function QuickLoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const setSession = useAuthStore((s) => s.setSession);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) return;
    setLoading(true);
    try {
      const data = await api<SessionResponse>("/auth/quick-login", {
        method: "POST",
        body: { email: email.trim(), password },
        anonymous: true,
      });
      setSession(data);
      window.location.href = next;
    } catch (err) {
      toast.error((err as Error).message || "Sign in failed");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full max-w-sm flex-col gap-2">
      <input
        type="email"
        placeholder="Email address"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="h-10 rounded-lg border border-border bg-card/60 px-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        required
      />
      <input
        type="password"
        placeholder="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="h-10 rounded-lg border border-border bg-card/60 px-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        required
      />
      <Button type="submit" disabled={loading} variant="outline" className="h-10">
        <Mail className="h-4 w-4" />
        {loading ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  body,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card/60 p-6 text-left backdrop-blur-sm">
      <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-base font-semibold tracking-tight">{title}</h3>
      <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
        {body}
      </p>
    </div>
  );
}

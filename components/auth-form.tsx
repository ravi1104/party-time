"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { KeyRound, Mail, UserRound } from "lucide-react";
import { AnimatedEntryButton } from "@/components/AnimatedEntryButton";
import RandomLoader from "@/components/RandomLoader";

type Mode = "sign-in" | "sign-up";

const AUTH_THEMES = [
  {
    id: "violet",
    label: "Violet",
    accent: "#a855f7",
    glow1: "rgba(168,85,247,.45)",
    glow2: "rgba(236,72,153,.3)",
    gradient: "linear-gradient(135deg,#a855f7,#ec4899)",
  },
  {
    id: "blue",
    label: "Blue",
    accent: "#3b82f6",
    glow1: "rgba(59,130,246,.4)",
    glow2: "rgba(6,182,212,.28)",
    gradient: "linear-gradient(135deg,#3b82f6,#06b6d4)",
  },
  {
    id: "rose",
    label: "Rose",
    accent: "#f43f5e",
    glow1: "rgba(244,63,94,.38)",
    glow2: "rgba(251,146,60,.25)",
    gradient: "linear-gradient(135deg,#f43f5e,#fb923c)",
  },
  {
    id: "amber",
    label: "Amber",
    accent: "#f59e0b",
    glow1: "rgba(245,158,11,.38)",
    glow2: "rgba(249,115,22,.28)",
    gradient: "linear-gradient(135deg,#f59e0b,#f97316)",
  },
  {
    id: "emerald",
    label: "Emerald",
    accent: "#10b981",
    glow1: "rgba(16,185,129,.38)",
    glow2: "rgba(6,182,212,.25)",
    gradient: "linear-gradient(135deg,#10b981,#06b6d4)",
  },
] as const;

type ThemeId = (typeof AUTH_THEMES)[number]["id"];

const FEATURES = [
  {
    icon: "🎵",
    title: "Music Together",
    desc: "Sync YouTube playlists in real time. Everyone hears the same beat at the exact same second.",
    colorClass: "from-purple-500/[0.15] to-pink-500/[0.08] border-purple-500/20",
  },
  {
    icon: "🎬",
    title: "Movie Nights",
    desc: "Drop any YouTube or video link. Synchronized playback for the whole room, zero lag.",
    colorClass: "from-blue-500/[0.15] to-cyan-500/[0.08] border-blue-500/20",
  },
  {
    icon: "🎮",
    title: "Party Games",
    desc: "Built-in Quick Draw and Snake & Ladder. No downloads — just tap Play and jump in.",
    colorClass: "from-emerald-500/[0.15] to-teal-500/[0.08] border-emerald-500/20",
  },
  {
    icon: "💬",
    title: "Live Reactions",
    desc: "Real-time chat, GIFs, emoji bursts, voice calls, and video — all in one private room.",
    colorClass: "from-rose-500/[0.15] to-orange-500/[0.08] border-rose-500/20",
  },
] as const;

const AUDIENCE_PILLS = [
  "👨‍👩‍👧 Families",
  "👫 Couples",
  "👯 Friend Groups",
  "🌍 All Ages",
  "📱 All Devices",
];

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [themeId, setThemeId] = useState<ThemeId>("violet");
  const [form, setForm] = useState({ username: "", password: "", name: "", email: "" });

  useEffect(() => {
    const saved = localStorage.getItem("auth-theme") as ThemeId | null;
    if (saved && AUTH_THEMES.some((t) => t.id === saved)) setThemeId(saved as ThemeId);
  }, []);

  function pickTheme(id: ThemeId) {
    setThemeId(id);
    localStorage.setItem("auth-theme", id);
  }

  function updateField(key: keyof typeof form, value: string) {
    setForm((c) => ({ ...c, [key]: value }));
    setError("");
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
  }

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const result = await signIn("credentials", { username: form.username, password: form.password, redirect: false });
      if (result?.error) throw new Error("Username or password is incorrect.");
      router.push("/rooms");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  async function handleSignUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: form.username, password: form.password, name: form.name, email: form.email }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Registration failed.");
      const result = await signIn("credentials", { username: form.username, password: form.password, redirect: false });
      if (result?.error) throw new Error("Account created but sign-in failed. Please sign in manually.");
      router.push("/rooms");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  const isSignIn = mode === "sign-in";
  const theme = AUTH_THEMES.find((t) => t.id === themeId) ?? AUTH_THEMES[0];

  return (
    <main
      className="relative min-h-screen overflow-x-hidden bg-[#040812] text-white lg:h-screen lg:overflow-hidden"
      style={{ "--theme-accent": theme.accent } as React.CSSProperties}
    >
      {/* ── Ambient background glows ── */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -left-48 -top-48 h-[700px] w-[700px] rounded-full blur-[140px] transition-all duration-1000"
          style={{ background: theme.glow1, opacity: 0.55 }}
        />
        <div
          className="absolute -bottom-40 -right-40 h-[600px] w-[600px] rounded-full blur-[120px] transition-all duration-1000"
          style={{ background: theme.glow2, opacity: 0.45 }}
        />
        <div
          className="absolute left-1/2 top-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[100px] opacity-[0.07] transition-all duration-1000"
          style={{ background: theme.accent }}
        />
      </div>

      {/* ── Subtle dot grid ── */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.18]"
        aria-hidden="true"
        style={{
          backgroundImage:
            "radial-gradient(circle,rgba(255,255,255,0.35) 1px,transparent 1px)",
          backgroundSize: "36px 36px",
          maskImage: "radial-gradient(ellipse 90% 70% at 50% 40%, black 30%, transparent 100%)",
        }}
      />

      {/* ── Page content ── */}
      <div className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 px-5 py-10 lg:h-full lg:grid-cols-[1fr_440px] lg:gap-10 lg:px-10 lg:py-0 xl:px-16">

        {/* ════════════════════════════════════════
            LEFT — Feature showcase
        ════════════════════════════════════════ */}
        <section
          className="flex flex-col justify-center pb-10 lg:h-full lg:overflow-y-auto lg:no-scrollbar lg:py-8"
          aria-label="Platform features"
        >
          {/* Brand mark */}
          <div className="mb-5 flex items-center gap-3 lg:mb-4">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl shadow-2xl ring-1 ring-white/10"
              style={{ background: `linear-gradient(135deg, ${theme.accent} 0%, #0f172a 100%)` }}
              aria-hidden="true"
            >
              🎉
            </div>
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-white/30">Party Time</p>
              <p className="text-[11px] font-semibold text-white/20">Private Entertainment Rooms</p>
            </div>
          </div>

          {/* Headline */}
          <h1 className="mb-4 text-[clamp(2.2rem,4.5vw,3.8rem)] font-black leading-[1.02] tracking-tight lg:mb-3">
            Watch. Listen.{" "}
            <br className="hidden sm:block" />
            Play.{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{
                backgroundImage: `linear-gradient(135deg, ${theme.accent} 0%, #ec4899 50%, #3b82f6 100%)`,
              }}
            >
              Together.
            </span>
          </h1>

          <p className="mb-7 max-w-lg text-base leading-relaxed text-white/55 lg:mb-5 sm:text-lg">
            Private rooms for{" "}
            <strong className="font-bold text-white/85">movies</strong>,{" "}
            <strong className="font-bold text-white/85">music</strong>,{" "}
            <strong className="font-bold text-white/85">games</strong> &amp;{" "}
            <strong className="font-bold text-white/85">live chat</strong> — all in perfect sync.
            Built for families, friends &amp; couples of every age.
          </p>

          {/* Feature cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="list" aria-label="Features">
            {FEATURES.map((f) => (
              <article
                key={f.title}
                role="listitem"
                className={`flex items-start gap-3.5 rounded-2xl border bg-gradient-to-br p-4 transition-all duration-300 hover:scale-[1.025] hover:brightness-110 ${f.colorClass}`}
              >
                <span className="mt-0.5 shrink-0 text-2xl leading-none" aria-hidden="true">
                  {f.icon}
                </span>
                <div className="min-w-0">
                  <h2 className="mb-1 text-sm font-black text-white">{f.title}</h2>
                  <p className="text-xs leading-relaxed text-white/50">{f.desc}</p>
                </div>
              </article>
            ))}
          </div>

          {/* Audience pills */}
          <div
            className="mt-5 flex flex-wrap items-center gap-2 lg:mt-4"
            aria-label="Who Party Time is for"
          >
            {AUDIENCE_PILLS.map((pill) => (
              <span
                key={pill}
                className="rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-xs font-semibold text-white/45 backdrop-blur-sm"
              >
                {pill}
              </span>
            ))}
          </div>

          {/* Floating decorative emojis — visible only on large screens */}
          <div className="pointer-events-none absolute right-[45%] top-24 hidden select-none text-4xl opacity-10 lg:block" aria-hidden="true">
            🎶
          </div>
          <div className="pointer-events-none absolute bottom-32 left-[40%] hidden select-none text-3xl opacity-[0.07] lg:block" aria-hidden="true">
            🎲
          </div>
        </section>

        {/* ════════════════════════════════════════
            RIGHT — Auth form
        ════════════════════════════════════════ */}
        <section
          className="flex items-center justify-center lg:h-full lg:overflow-y-auto lg:no-scrollbar lg:py-8"
          aria-label={isSignIn ? "Sign in to Party Time" : "Create your Party Time account"}
        >
          <div className="w-full max-w-sm">

            {/* Mode toggle */}
            <div
              className="mb-4 flex rounded-2xl border border-white/[0.08] bg-white/[0.04] p-1 backdrop-blur-sm"
              role="tablist"
              aria-label="Authentication mode"
            >
              {(["sign-in", "sign-up"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => switchMode(m)}
                  className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-black transition-all duration-200 ${
                    mode === m
                      ? "bg-white text-slate-950 shadow-lg"
                      : "text-white/40 hover:text-white/70"
                  }`}
                >
                  {m === "sign-in" ? "Sign In" : "Sign Up"}
                </button>
              ))}
            </div>

            {/* Auth card */}
            <div className="rounded-3xl border border-white/[0.08] bg-white/[0.04] p-5 shadow-2xl backdrop-blur-2xl lg:p-6">
              <header className="mb-4">
                <h2 className="text-xl font-black text-white">
                  {isSignIn ? "Welcome back 👋" : "Join the party 🎉"}
                </h2>
                <p className="mt-1 text-xs text-white/38">
                  {isSignIn
                    ? "Sign in to enter your entertainment room"
                    : "Free account — takes 30 seconds"}
                </p>
              </header>

              <form
                onSubmit={isSignIn ? handleSignIn : handleSignUp}
                className="space-y-3"
                noValidate
              >
                {!isSignIn && (
                  <>
                    <label className="block">
                      <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-white/45">
                        Full name
                      </span>
                      <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.05] px-3 py-2.5 transition-all duration-150 focus-within:border-white/20 focus-within:bg-white/[0.08]">
                        <UserRound size={14} className="shrink-0 text-white/25" aria-hidden="true" />
                        <input
                          required
                          value={form.name}
                          onChange={(e) => updateField("name", e.target.value)}
                          placeholder="Your name"
                          autoComplete="name"
                          minLength={2}
                          maxLength={60}
                          className="w-full bg-transparent text-sm text-white placeholder-white/[0.2] outline-none"
                        />
                      </div>
                    </label>

                    <label className="block">
                      <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-white/45">
                        Email
                      </span>
                      <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.05] px-3 py-2.5 transition-all duration-150 focus-within:border-white/20 focus-within:bg-white/[0.08]">
                        <Mail size={14} className="shrink-0 text-white/25" aria-hidden="true" />
                        <input
                          required
                          type="email"
                          value={form.email}
                          onChange={(e) => updateField("email", e.target.value)}
                          placeholder="you@example.com"
                          autoComplete="email"
                          className="w-full bg-transparent text-sm text-white placeholder-white/[0.2] outline-none"
                        />
                      </div>
                    </label>
                  </>
                )}

                <label className="block">
                  <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-white/45">
                    Username
                  </span>
                  <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.05] px-3 py-2.5 transition-all duration-150 focus-within:border-white/20 focus-within:bg-white/[0.08]">
                    <UserRound size={14} className="shrink-0 text-white/25" aria-hidden="true" />
                    <input
                      required
                      value={form.username}
                      onChange={(e) => updateField("username", e.target.value)}
                      placeholder="your_username"
                      autoComplete="username"
                      minLength={2}
                      maxLength={32}
                      className="w-full bg-transparent text-sm text-white placeholder-white/[0.2] outline-none"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-white/45">
                    Password
                  </span>
                  <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.05] px-3 py-2.5 transition-all duration-150 focus-within:border-white/20 focus-within:bg-white/[0.08]">
                    <KeyRound size={14} className="shrink-0 text-white/25" aria-hidden="true" />
                    <input
                      required
                      type="password"
                      value={form.password}
                      onChange={(e) => updateField("password", e.target.value)}
                      placeholder={isSignIn ? "Enter your password" : "Choose a strong password"}
                      autoComplete={isSignIn ? "current-password" : "new-password"}
                      minLength={6}
                      maxLength={72}
                      className="w-full bg-transparent text-sm text-white placeholder-white/[0.2] outline-none"
                    />
                  </div>
                </label>

                {error ? (
                  <p
                    role="alert"
                    className="rounded-xl border border-red-500/20 bg-red-500/[0.1] px-3 py-2 text-xs font-semibold text-red-300"
                  >
                    {error}
                  </p>
                ) : null}

                <AnimatedEntryButton
                  type="submit"
                  disabled={pending}
                  full
                  className="aeb-dark mt-2"
                >
                  {pending ? (
                    <><RandomLoader size={18} label="Working" /> Please wait…</>
                  ) : isSignIn ? "Enter Room" : "Create Account"}
                </AnimatedEntryButton>
              </form>

              <p className="mt-4 text-center text-xs text-white/30">
                {isSignIn ? (
                  <>
                    New here?{" "}
                    <button
                      type="button"
                      onClick={() => switchMode("sign-up")}
                      className="font-bold text-white/60 transition-colors hover:text-white"
                    >
                      Create a free account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{" "}
                    <button
                      type="button"
                      onClick={() => switchMode("sign-in")}
                      className="font-bold text-white/60 transition-colors hover:text-white"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </p>
            </div>

            {/* Theme picker */}
            <div className="mt-4 flex items-center justify-center gap-2.5">
              <span className="text-[9px] font-black uppercase tracking-[0.2em] text-white/20">
                Theme
              </span>
              {AUTH_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  title={t.label}
                  aria-label={`${t.label} theme`}
                  aria-pressed={themeId === t.id}
                  className="h-[18px] w-[18px] rounded-full transition-all duration-200"
                  style={{
                    background: t.accent,
                    boxShadow:
                      themeId === t.id
                        ? `0 0 0 2px #040812, 0 0 0 3.5px ${t.accent}`
                        : "none",
                    transform: themeId === t.id ? "scale(1.25)" : "scale(1)",
                  }}
                  onClick={() => pickTheme(t.id)}
                />
              ))}
            </div>

            {/* Trust line */}
            <p className="mt-4 text-center text-[11px] text-white/18">
              Free forever &middot; Private rooms &middot; No ads &middot; All ages welcome
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

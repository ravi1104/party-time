"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { ArrowRight, KeyRound, Mail, Sparkles, UserRound, Users } from "lucide-react";

type Mode = "sign-in" | "sign-up";

const AUTH_THEMES = [
  {
    id: "amber",
    label: "Amber",
    accent: "#f97316",
    bg: "radial-gradient(circle at top left,rgba(251,146,60,.24),transparent 22%),radial-gradient(circle at bottom right,rgba(37,99,235,.22),transparent 28%),linear-gradient(180deg,#fff9f2 0%,#f3efe8 100%)",
    orbOne: "rgba(249,115,22,.2)",
    orbTwo: "rgba(37,99,235,.16)",
    glowOne: "rgba(249,115,22,.28)",
    glowTwo: "rgba(59,130,246,.22)",
  },
  {
    id: "violet",
    label: "Violet",
    accent: "#7c3aed",
    bg: "radial-gradient(circle at top left,rgba(124,58,237,.22),transparent 22%),radial-gradient(circle at bottom right,rgba(236,72,153,.18),transparent 28%),linear-gradient(180deg,#faf5ff 0%,#f3e8ff 100%)",
    orbOne: "rgba(124,58,237,.2)",
    orbTwo: "rgba(236,72,153,.16)",
    glowOne: "rgba(124,58,237,.28)",
    glowTwo: "rgba(236,72,153,.22)",
  },
  {
    id: "cyan",
    label: "Cyan",
    accent: "#0891b2",
    bg: "radial-gradient(circle at top left,rgba(8,145,178,.22),transparent 22%),radial-gradient(circle at bottom right,rgba(99,102,241,.18),transparent 28%),linear-gradient(180deg,#f0f9ff 0%,#e0f2fe 100%)",
    orbOne: "rgba(8,145,178,.2)",
    orbTwo: "rgba(99,102,241,.14)",
    glowOne: "rgba(8,145,178,.28)",
    glowTwo: "rgba(99,102,241,.22)",
  },
  {
    id: "rose",
    label: "Rose",
    accent: "#e11d48",
    bg: "radial-gradient(circle at top left,rgba(225,29,72,.18),transparent 22%),radial-gradient(circle at bottom right,rgba(251,207,232,.44),transparent 28%),linear-gradient(180deg,#fff0f4 0%,#fce7f3 100%)",
    orbOne: "rgba(244,63,94,.18)",
    orbTwo: "rgba(251,113,133,.14)",
    glowOne: "rgba(244,63,94,.28)",
    glowTwo: "rgba(251,113,133,.22)",
  },
  {
    id: "emerald",
    label: "Emerald",
    accent: "#059669",
    bg: "radial-gradient(circle at top left,rgba(5,150,105,.2),transparent 22%),radial-gradient(circle at bottom right,rgba(16,185,129,.14),transparent 28%),linear-gradient(180deg,#f0fdf4 0%,#ecfdf5 100%)",
    orbOne: "rgba(5,150,105,.18)",
    orbTwo: "rgba(16,185,129,.14)",
    glowOne: "rgba(5,150,105,.28)",
    glowTwo: "rgba(16,185,129,.22)",
  },
] as const;

type ThemeId = (typeof AUTH_THEMES)[number]["id"];

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [themeId, setThemeId] = useState<ThemeId>("amber");
  const [form, setForm] = useState({ username: "", password: "", name: "", email: "" });

  useEffect(() => {
    const saved = localStorage.getItem("auth-theme") as ThemeId | null;
    if (saved && AUTH_THEMES.some((t) => t.id === saved)) setThemeId(saved);
  }, []);

  function pickTheme(id: ThemeId) {
    setThemeId(id);
    localStorage.setItem("auth-theme", id);
  }

  function updateField(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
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
      if (result?.error) throw new Error("Account created but automatic sign-in failed. Please sign in manually.");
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
      className="auth-shell"
      data-auth-mode={mode}
      style={{ "--theme-accent": theme.accent, background: theme.bg } as React.CSSProperties}
    >
      <div className="auth-orb auth-orb-one" style={{ background: theme.orbOne }} />
      <div className="auth-orb auth-orb-two" style={{ background: theme.orbTwo }} />
      <div className="auth-grid-glow auth-grid-glow-one" style={{ background: theme.glowOne }} />
      <div className="auth-grid-glow auth-grid-glow-two" style={{ background: theme.glowTwo }} />

      <section className="auth-grid">
        <div className="auth-showcase">
          <div className="auth-showcase-panel">
            <div className="auth-showcase-grid" />
            <p className="eyebrow">{isSignIn ? "Welcome" : "Join Party Time"}</p>
            <h1>{isSignIn ? "Enter your private movie room." : "Create your account and join a room."}</h1>
            <p className="auth-copy">
              {isSignIn
                ? "A private space for synchronized music, movies, and cozy chat — made for family and friends."
                : "Choose a name, email, and username to join. Rooms are shared, private, and always yours."}
            </p>

            <div className="auth-preview-strip" aria-label="Room features">
              <article className="auth-preview-card">
                <Sparkles size={18} />
                <div>
                  <strong>Private rooms</strong>
                  <span>Create or join any room with a name you choose.</span>
                </div>
              </article>
              <article className="auth-preview-card">
                <Users size={18} />
                <div>
                  <strong>Family friendly</strong>
                  <span>Guardian accounts can manage kids with safe access.</span>
                </div>
              </article>
            </div>
          </div>
        </div>

        <section className="auth-card auth-card-elevated">
          <div className="auth-card-beam" />
          <div className="auth-card-head">
            <div>
              <p className="eyebrow">{isSignIn ? "Login" : "Register"}</p>
              <h2>{isSignIn ? "Enter your username" : "Create your account"}</h2>
            </div>
            <span className="card-status">{isSignIn ? "Sign in" : "Sign up"}</span>
          </div>

          <form className="auth-form" onSubmit={isSignIn ? handleSignIn : handleSignUp}>
            {!isSignIn && (
              <>
                <label className="field">
                  <span>Full name</span>
                  <div className="field-shell">
                    <span className="field-icon"><UserRound size={16} /></span>
                    <input required value={form.name} onChange={(e) => updateField("name", e.target.value)} placeholder="Your name" autoComplete="name" minLength={2} maxLength={60} />
                  </div>
                </label>

                <label className="field">
                  <span>Email</span>
                  <div className="field-shell">
                    <span className="field-icon"><Mail size={16} /></span>
                    <input required type="email" value={form.email} onChange={(e) => updateField("email", e.target.value)} placeholder="you@example.com" autoComplete="email" />
                  </div>
                </label>
              </>
            )}

            <label className="field">
              <span>Username</span>
              <div className="field-shell">
                <span className="field-icon"><UserRound size={16} /></span>
                <input required value={form.username} onChange={(e) => updateField("username", e.target.value)} placeholder="you" autoComplete="username" minLength={2} maxLength={32} />
              </div>
            </label>

            <label className="field">
              <span>Password</span>
              <div className="field-shell">
                <span className="field-icon"><KeyRound size={16} /></span>
                <input required type="password" value={form.password} onChange={(e) => updateField("password", e.target.value)} placeholder={isSignIn ? "Enter your password" : "Choose a password"} autoComplete={isSignIn ? "current-password" : "new-password"} minLength={6} maxLength={72} />
              </div>
            </label>

            {error ? <p className="auth-error">{error}</p> : null}

            <button className="primary-button auth-submit" type="submit" disabled={pending}>
              {pending ? "Please wait…" : isSignIn ? "Enter Room" : "Create Account"}
              {!pending ? <ArrowRight size={16} /> : null}
            </button>
          </form>

          <p className="auth-switch">
            {isSignIn ? (
              <>New here?{" "}<button type="button" onClick={() => switchMode("sign-up")}>Create an account</button></>
            ) : (
              <>Already have an account?{" "}<button type="button" onClick={() => switchMode("sign-in")}>Sign in</button></>
            )}
          </p>

          <div className="auth-theme-row">
            <span className="auth-theme-label">Theme</span>
            {AUTH_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.label}
                aria-label={`${t.label} theme`}
                aria-pressed={themeId === t.id}
                className="auth-theme-swatch"
                style={{ background: t.accent, boxShadow: themeId === t.id ? `0 0 0 2px white, 0 0 0 4px ${t.accent}` : "none" }}
                onClick={() => pickTheme(t.id)}
              />
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}

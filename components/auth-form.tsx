"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import { ArrowRight, KeyRound, Mail, Sparkles, UserRound, Users } from "lucide-react";

type Mode = "sign-in" | "sign-up";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState({
    username: "",
    password: "",
    name: "",
    email: "",
  });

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
      const result = await signIn("credentials", {
        username: form.username,
        password: form.password,
        redirect: false,
      });
      if (result?.error) throw new Error("Username or password is incorrect.");
      router.push("/room/private");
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
        body: JSON.stringify({
          username: form.username,
          password: form.password,
          name: form.name,
          email: form.email,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Registration failed.");

      const result = await signIn("credentials", {
        username: form.username,
        password: form.password,
        redirect: false,
      });
      if (result?.error) throw new Error("Account created but automatic sign-in failed. Please sign in manually.");
      router.push("/room/private");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  const isSignIn = mode === "sign-in";

  return (
    <main className="auth-shell" data-auth-mode={mode}>
      <div className="auth-orb auth-orb-one" />
      <div className="auth-orb auth-orb-two" />
      <div className="auth-grid-glow auth-grid-glow-one" />
      <div className="auth-grid-glow auth-grid-glow-two" />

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
                    <input
                      required
                      value={form.name}
                      onChange={(e) => updateField("name", e.target.value)}
                      placeholder="Your name"
                      autoComplete="name"
                      minLength={2}
                      maxLength={60}
                    />
                  </div>
                </label>

                <label className="field">
                  <span>Email</span>
                  <div className="field-shell">
                    <span className="field-icon"><Mail size={16} /></span>
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(e) => updateField("email", e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                    />
                  </div>
                </label>
              </>
            )}

            <label className="field">
              <span>Username</span>
              <div className="field-shell">
                <span className="field-icon"><UserRound size={16} /></span>
                <input
                  required
                  value={form.username}
                  onChange={(e) => updateField("username", e.target.value)}
                  placeholder="you"
                  autoComplete="username"
                  minLength={2}
                  maxLength={32}
                />
              </div>
            </label>

            <label className="field">
              <span>Password</span>
              <div className="field-shell">
                <span className="field-icon"><KeyRound size={16} /></span>
                <input
                  required
                  type="password"
                  value={form.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  placeholder={isSignIn ? "Enter your password" : "Choose a password"}
                  autoComplete={isSignIn ? "current-password" : "new-password"}
                  minLength={6}
                  maxLength={72}
                />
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
              <>
                New here?{" "}
                <button type="button" onClick={() => switchMode("sign-up")}>
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button type="button" onClick={() => switchMode("sign-in")}>
                  Sign in
                </button>
              </>
            )}
          </p>
        </section>
      </section>
    </main>
  );
}

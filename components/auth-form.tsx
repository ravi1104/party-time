"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import { ArrowRight, KeyRound, Sparkles, UserRound } from "lucide-react";

export function AuthForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState({ username: "", password: "" });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    try {
      const result = await signIn("credentials", {
        username: form.username,
        password: form.password,
        redirect: false,
      });

      if (result?.error) {
        throw new Error("Username or password is incorrect.");
      }

      router.push("/room/private");
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  function updateField(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return (
    <main className="auth-shell" data-auth-mode="sign-in">
      <div className="auth-orb auth-orb-one" />
      <div className="auth-orb auth-orb-two" />
      <div className="auth-grid-glow auth-grid-glow-one" />
      <div className="auth-grid-glow auth-grid-glow-two" />

      <section className="auth-grid">
        <div className="auth-showcase">
          <div className="auth-showcase-panel">
            <div className="auth-showcase-grid" />
            <p className="eyebrow">Welcome</p>
            <h1>Enter your private movie room.</h1>
            <p className="auth-copy">
              A private movie night for two — synchronized playback and cozy chat. No signup, no public access.
            </p>

            <div className="auth-preview-strip" aria-label="Room features">
              <article className="auth-preview-card">
                <Sparkles size={18} />
                <div>
                  <strong>Private room</strong>
                  <span>Only two manually managed accounts can enter.</span>
                </div>
              </article>
              <article className="auth-preview-card">
                <UserRound size={18} />
                <div>
                  <strong>Movie sync</strong>
                  <span>Synchronized playback and shared controls for both users.</span>
                </div>
              </article>
            </div>
          </div>
        </div>

        <section className="auth-card auth-card-elevated">
          <div className="auth-card-beam" />
          <div className="auth-card-head">
            <div>
              <p className="eyebrow">Login</p>
              <h2>Username & password</h2>
            </div>
            <span className="card-status">Private access only</span>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="field">
              <span>Username</span>
              <div className="field-shell">
                <span className="field-icon">
                  <UserRound size={16} />
                </span>
                <input
                  required
                  value={form.username}
                  onChange={(event) => updateField("username", event.target.value)}
                  placeholder="you"
                  autoComplete="username"
                />
              </div>
            </label>

            <label className="field">
              <span>Password</span>
              <div className="field-shell">
                <span className="field-icon">
                  <KeyRound size={16} />
                </span>
                <input
                  required
                  type="password"
                  value={form.password}
                  onChange={(event) => updateField("password", event.target.value)}
                  placeholder="Enter your secret"
                  autoComplete="current-password"
                />
              </div>
            </label>

            {error ? <p className="auth-error">{error}</p> : null}

            <button className="primary-button auth-submit" type="submit" disabled={pending}>
              {pending ? "Please wait..." : "Enter Room"}
              {!pending ? <ArrowRight size={16} /> : null}
            </button>
          </form>

          <p className="auth-switch">
            Only two accounts are allowed. User management is handled manually in the database.
          </p>
        </section>
      </section>
    </main>
  );
}

import React from "react";
import { Field } from "./Ui.jsx";

export function LoginPage({ onSubmit, feedback, busy }) {
  return (
    <div className="login-screen">
      <section className="login-intro">
        <Brand />
        <div className="intro-copy">
          <p className="eyebrow">Laboratory operations</p>
          <h1>
            Keep every
            <br />
            <em>borrowed thing</em>
            <br />
            accountable.
          </h1>
          <p>
            Sign in with your LabTrack account to access live laboratory
            inventory and borrowing records.
          </p>
        </div>
        <div className="mini-signal">
          <span>
            <i /> Live inventory
          </span>
          <span>
            <i /> Supabase connected
          </span>
        </div>
      </section>
      <section className="login-panel">
        <div className="login-card">
          <p className="eyebrow" style={{ color: "var(--teal)" }}>
            LabTrack workspace
          </p>
          <h2>Sign in to your lab.</h2>
          <p className="subcopy">
            Use your account credentials. Your role and access are managed by
            your institution.
          </p>
          {feedback && (
            <div
              className="auth-feedback"
              data-type={feedback.type}
              role="status"
            >
              {feedback.message}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit(
                "login",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
            }}
          >
            <Field label="Email">
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </Field>
            <Field label="Password">
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </Field>
            <button className="primary-btn full" disabled={busy}>
              Sign in <span>→</span>
            </button>
          </form>
          <div className="login-divider">New to LabTrack?</div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit(
                "signup",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
            }}
          >
            <Field label="Full name">
              <input name="name" autoComplete="name" required />
            </Field>
            <Field label="Email">
              <input name="email" type="email" autoComplete="email" required />
            </Field>
            <Field label="Password">
              <input
                name="password"
                type="password"
                minLength="8"
                autoComplete="new-password"
                required
              />
            </Field>
            <Field label="Account access">
              <select name="requestedRole">
                <option>Student</option>
                <option value="Faculty">Request Faculty access</option>
                <option value="Laboratory Personnel">
                  Request Laboratory Personnel access
                </option>
              </select>
            </Field>
            <button className="secondary-btn full" disabled={busy}>
              Create account
            </button>
          </form>
          <p className="login-footnote">
            Staff access is assigned by an administrator. Data access is
            protected by Supabase RLS.
          </p>
        </div>
      </section>
    </div>
  );
}
function Brand() {
  return (
    <div className="brand-lockup">
      <div className="brand-mark">LT</div>
      <div className="brand-name">
        Lab<span>Track</span>
      </div>
    </div>
  );
}

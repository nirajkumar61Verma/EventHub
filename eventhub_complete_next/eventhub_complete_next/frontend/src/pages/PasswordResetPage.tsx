import { useState, type FormEvent } from "react";
import { Alert } from "@mui/material";
import { api } from "../api/client";
import TurnstileCaptcha from "../components/TurnstileCaptcha";

type PasswordResetPageProps = {
  token: string;
  onLogin: () => void;
};

export default function PasswordResetPage({
  token,
  onLogin,
}: PasswordResetPageProps) {
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaError, setCaptchaError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [captchaEpoch, setCaptchaEpoch] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);
    try {
      if (token) {
        const result = await api("/auth/password-reset/confirm", {
          method: "POST",
          body: JSON.stringify({ token, new_password: newPassword }),
        });
        window.history.replaceState({}, "", window.location.pathname);
        setMessage(result.message);
      } else {
        const result = await api("/auth/password-reset/request", {
          method: "POST",
          body: JSON.stringify({ email, captcha_token: captchaToken }),
        });
        setMessage(result.message);
        setCaptchaToken("");
        setCaptchaEpoch((current) => current + 1);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to process the password reset request.",
      );
      if (!token) {
        setCaptchaToken("");
        setCaptchaEpoch((current) => current + 1);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth">
      <form className="card password-reset-form" onSubmit={submit}>
        <h1>{token ? "Choose a new password" : "Reset your password"}</h1>
        {token ? (
          <>
            <p>Choose a new password for your EventHub account.</p>
            <input
              required
              type="password"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              placeholder="New password (at least 8 characters)"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
            <button className="primary" type="submit" disabled={submitting}>
              {submitting ? "Updating password..." : "Update password"}
            </button>
          </>
        ) : (
          <>
            <p>
              Enter the email address linked to your account. If it exists,
              we&apos;ll email you a one-time reset link.
            </p>
            <input
              required
              type="email"
              maxLength={255}
              autoComplete="email"
              placeholder="Email address"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <TurnstileCaptcha
              key={captchaEpoch}
              onToken={setCaptchaToken}
              onError={setCaptchaError}
            />
            {captchaError && <p className="error">{captchaError}</p>}
            <button
              className="primary"
              type="submit"
              disabled={submitting || !captchaToken || Boolean(captchaError)}
            >
              {submitting ? "Sending reset link..." : "Send reset link"}
            </button>
          </>
        )}
        {message && <Alert severity="success">{message}</Alert>}
        {error && <Alert severity="error">{error}</Alert>}
        <button className="link" type="button" onClick={onLogin}>
          Back to login
        </button>
      </form>
    </section>
  );
}

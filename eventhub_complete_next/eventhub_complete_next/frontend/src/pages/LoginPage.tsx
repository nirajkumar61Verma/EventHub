import { useState, type FormEvent } from "react";
import { api } from "../api/client";
import GoogleSignInButton from "../components/GoogleSignInButton";
import PlatformTermsDialog from "../components/PlatformTermsDialog";

type LoginPageProps = {
  onDone: () => void;
  onGoogleLogin: (credential: string, termsAccepted: boolean) => Promise<void>;
  onSignup: () => void;
  onPasswordReset: () => void;
};

export default function LoginPage({
  onDone,
  onGoogleLogin,
  onSignup,
  onPasswordReset,
}: LoginPageProps) {
  const [values, setValues] = useState({ identifier: "", password: "" });
  const [error, setError] = useState("");
  const [termsOpen, setTermsOpen] = useState(false);
  const [googleTermsAccepted, setGoogleTermsAccepted] = useState(false);
  const [googleTermsRequired, setGoogleTermsRequired] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      const data = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });
      localStorage.setItem("eh_token", data.access_token);
      localStorage.setItem("eh_user", JSON.stringify(data.user));
      onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to sign in.");
    }
  }

  async function submitGoogleCredential(credential: string) {
    setError("");
    setGoogleLoading(true);
    try {
      await onGoogleLogin(credential, googleTermsAccepted);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to sign in with Google.";
      if (message.includes("Terms and Platform Disclaimer")) {
        setGoogleTermsRequired(true);
      }
      setError(message);
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <section className="auth">
      <form className="card" onSubmit={submit}>
        <h1>Welcome back</h1>
        <GoogleSignInButton onCredential={submitGoogleCredential} />
        {googleLoading && <p role="status">Signing in with Google...</p>}
        {googleTermsRequired && (
          <label className="google-terms-consent">
            <input
              type="checkbox"
              checked={googleTermsAccepted}
              onChange={(event) => setGoogleTermsAccepted(event.target.checked)}
            />
            <span>
              I agree to the current Terms and Platform Disclaimer.{" "}
              <button type="button" className="link" onClick={() => setTermsOpen(true)}>
                Review terms
              </button>
            </span>
          </label>
        )}
        <div className="auth-divider" aria-hidden="true"><span>or sign in with email</span></div>
        <input
          required
            type="text"
            placeholder="Email or mobile number"
            autoComplete="username"
            value={values.identifier}
          onChange={(event) =>
              setValues((current) => ({ ...current, identifier: event.target.value }))
          }
        />
        <input
          required
          type="password"
          placeholder="Password"
          autoComplete="current-password"
          value={values.password}
          onChange={(event) =>
            setValues((current) => ({ ...current, password: event.target.value }))
          }
        />
        <button className="primary" type="submit">
          Login
        </button>
        <button className="link" type="button" onClick={onPasswordReset}>
          Forgot password?
        </button>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="link" type="button" onClick={onSignup}>
          Create account
        </button>
        <button
          className="link"
          type="button"
          onClick={() => setTermsOpen(true)}
        >
          Review Terms and Platform Disclaimer
        </button>
      </form>
      <PlatformTermsDialog
        open={termsOpen}
        onClose={() => setTermsOpen(false)}
      />
    </section>
  );
}

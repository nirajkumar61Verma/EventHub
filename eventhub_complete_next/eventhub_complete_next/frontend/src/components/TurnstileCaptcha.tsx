import { useEffect, useRef } from "react";

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      callback: (token: string) => void;
      "error-callback": () => void;
      "expired-callback": () => void;
      theme: "light";
    },
  ) => string;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

type TurnstileCaptchaProps = {
  onToken: (token: string) => void;
  onError: (message: string) => void;
};

const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY || "";
const scriptId = "eventhub-cloudflare-turnstile";

export default function TurnstileCaptcha({
  onToken,
  onError,
}: TurnstileCaptchaProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbacksRef = useRef({ onToken, onError });
  callbacksRef.current = { onToken, onError };

  useEffect(() => {
    if (!siteKey) {
      callbacksRef.current.onError(
        "CAPTCHA is not configured. Please contact EventHub support.",
      );
      return;
    }

    let active = true;
    let widgetId: string | undefined;
    const container = containerRef.current;
    const script = document.getElementById(scriptId) as HTMLScriptElement | null;
    const renderWidget = () => {
      if (!active || !container || !window.turnstile || widgetId) return;
      callbacksRef.current.onError("");
      widgetId = window.turnstile.render(container, {
        sitekey: siteKey,
        action: "password_reset",
        theme: "light",
        callback: (token) => callbacksRef.current.onToken(token),
        "error-callback": () => {
          callbacksRef.current.onToken("");
          callbacksRef.current.onError(
            "CAPTCHA could not be verified. Please try again.",
          );
        },
        "expired-callback": () => callbacksRef.current.onToken(""),
      });
    };
    const handleScriptError = () => {
      callbacksRef.current.onError(
        "CAPTCHA could not be loaded. Check your connection and try again.",
      );
    };

    let turnstileScript = script;
    if (!turnstileScript) {
      turnstileScript = document.createElement("script");
      turnstileScript.id = scriptId;
      turnstileScript.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      turnstileScript.async = true;
      turnstileScript.defer = true;
      document.head.appendChild(turnstileScript);
    }
    turnstileScript.addEventListener("load", renderWidget);
    turnstileScript.addEventListener("error", handleScriptError);
    renderWidget();

    return () => {
      active = false;
      turnstileScript?.removeEventListener("load", renderWidget);
      turnstileScript?.removeEventListener("error", handleScriptError);
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, []);

  return <div ref={containerRef} className="turnstile-captcha" />;
}

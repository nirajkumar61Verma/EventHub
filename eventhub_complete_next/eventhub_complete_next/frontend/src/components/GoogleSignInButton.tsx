/// <reference types="vite/client" />

import { useEffect, useRef, useState } from "react";

type GoogleCredentialResponse = {
  credential: string;
};

type GoogleIdentity = {
  accounts: {
    id: {
      initialize: (options: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
      }) => void;
      renderButton: (
        element: HTMLElement,
        options: Record<string, string | number | boolean>,
      ) => void;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

type GoogleSignInButtonProps = {
  onCredential: (credential: string) => void;
};

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || "";
const scriptUrl = "https://accounts.google.com/gsi/client";

export default function GoogleSignInButton({
  onCredential,
}: GoogleSignInButtonProps) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const credentialHandlerRef = useRef(onCredential);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    credentialHandlerRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    const container = buttonRef.current;
    if (!clientId || !container) return;

    let active = true;
    const renderGoogleButton = () => {
      if (!active || !window.google || !buttonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response.credential) credentialHandlerRef.current(response.credential);
        },
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "pill",
        width: Math.min(container.clientWidth || 320, 320),
      });
    };

    let script = document.querySelector<HTMLScriptElement>(`script[src="${scriptUrl}"]`);
    if (window.google) {
      renderGoogleButton();
    } else {
      if (!script) {
        script = document.createElement("script");
        script.src = scriptUrl;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", renderGoogleButton);
      script.addEventListener("error", () => {
        if (active) setLoadError("Google sign-in could not be loaded. Check your connection and try again.");
      }, { once: true });
    }

    return () => {
      active = false;
      script?.removeEventListener("load", renderGoogleButton);
    };
  }, []);

  if (!clientId) {
    return (
      <p role="status" className="google-signin-unavailable">
        Google sign-in is not configured yet.
      </p>
    );
  }

  return (
    <div className="google-signin">
      <div ref={buttonRef} />
      {loadError && <p role="alert" className="error">{loadError}</p>}
    </div>
  );
}

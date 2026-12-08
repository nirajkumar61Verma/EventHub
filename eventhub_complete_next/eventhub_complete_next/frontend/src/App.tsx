import { useCallback, useEffect, useState } from "react";
import { Alert, Backdrop, Box, CircularProgress, Snackbar } from "@mui/material";
import { api, subscribeApiFeedback } from "./api/client";
import AppNavigation from "./components/AppNavigation";
import GoogleProfileCompletionDialog from "./components/GoogleProfileCompletionDialog";
import LocationDialog, {
  type PostalLocation,
} from "./components/LocationDialog";
import { PLATFORM_TERMS_VERSION } from "./components/PlatformTermsDialog";
import AdminDashboard from "./features/admin/AdminDashboard";
import PlannerShortlist from "./features/customer/PlannerShortlist";
import ProviderMarketplace from "./features/marketplace/ProviderMarketplace";
import ProviderProfile from "./features/marketplace/ProviderProfile";
import ProviderDashboard from "./features/provider/ProviderDashboard";
import BecomeProviderPage from "./features/provider/BecomeProviderPage";
import EventRequestPage from "./pages/EventRequestPage";
import ProfilePage, { type ProfileValues } from "./pages/ProfilePage";
import SettingsPage from "./pages/SettingsPage";
import SignupPage, { type SignupValues } from "./pages/SignupPage";
import LoginPage from "./pages/LoginPage";
import PasswordResetPage from "./pages/PasswordResetPage";
import HelpPage from "./pages/HelpPage";
import AboutPage from "./pages/AboutPage";
import ContactPage from "./pages/ContactPage";
import HomePage from "./pages/HomePage";
import PublicEventGalleryPage from "./pages/PublicEventGalleryPage";
import AppFooter from "./components/AppFooter";
import SupportChatWidget from "./components/SupportChatWidget";

const DEFAULT_LOCATION: PostalLocation = {
  pincode: "834001",
  city: "Ranchi",
  district: "Ranchi",
  state: "Jharkhand",
};

export default function App() {
  const publicGalleryMatch = window.location.pathname.match(/^\/gallery\/([^/]+)\/?$/);
  const publicGalleryId = publicGalleryMatch?.[1] || "";
  const isProviderSignupLink = /^\/provider-signup\/?$/.test(window.location.pathname);
  const resetToken = new URLSearchParams(window.location.search).get("reset_token") || "";
  const isReferralSignup =
    new URLSearchParams(window.location.search).has("ref") &&
    !localStorage.getItem("eh_token");
  const [selectedLocation, setSelectedLocation] = useState<PostalLocation>(() => {
    const saved = localStorage.getItem("eh_location");
    if (saved) {
      try {
        const location = JSON.parse(saved) as PostalLocation;
        if (/^[1-9][0-9]{5}$/.test(location.pincode)) return location;
      } catch {
        localStorage.removeItem("eh_location");
      }
    }
    const pincode = localStorage.getItem("eh_location_pincode") || "";
    return /^[1-9][0-9]{5}$/.test(pincode)
      ? { pincode, city: "", district: "", state: "" }
      : DEFAULT_LOCATION;
  });
  const [locationDialogOpen, setLocationDialogOpen] = useState(false);
  const selectedPincode = selectedLocation.pincode;

  const [user, setUser] = useState<any>(() =>
    JSON.parse(localStorage.getItem("eh_user") || "null"),
  );
  const [googleProfileOpen, setGoogleProfileOpen] = useState(false);
  const [signupRole, setSignupRole] = useState<SignupValues["role"]>(() =>
    isProviderSignupLink ? "PROVIDER" : "CUSTOMER",
  );
  const [initialEventType, setInitialEventType] = useState<string>();
  const [page, setPage] = useState(() =>
    publicGalleryId
      ? "public-event-gallery"
      : resetToken
        ? "password-reset"
        : isProviderSignupLink
          ? "signup"
        : isReferralSignup
          ? "signup"
          : "home",
  );
  const [marketplaceSearch, setMarketplaceSearch] = useState({
    query: "",
    service: "",
  });
  const [providerId, setProviderId] = useState(0);
  const [pendingProviderId, setPendingProviderId] = useState(0);
  const [requestProviderId, setRequestProviderId] = useState(0);
  const [editingEventId, setEditingEventId] = useState<number | undefined>();
  const [pendingRequests, setPendingRequests] = useState(0);
  const [showLoading, setShowLoading] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    severity: "success" | "error";
  } | null>(null);

  useEffect(() => {
    if (!selectedPincode || selectedLocation.city) return;
    api(`/postal-locations/${selectedPincode}`)
      .then((location: PostalLocation) => {
        localStorage.setItem("eh_location", JSON.stringify(location));
        setSelectedLocation(location);
      })
      .catch((cause: Error) => {
        setToast({
          message: cause.message || "Unable to resolve the saved location.",
          severity: "error",
        });
      });
  }, [selectedLocation.city, selectedPincode]);

  useEffect(() => {
    if (!selectedLocation.pincode || !selectedLocation.city) return;
    localStorage.setItem("eh_location", JSON.stringify(selectedLocation));
    localStorage.setItem("eh_location_pincode", selectedLocation.pincode);
  }, [selectedLocation]);

  useEffect(
    () =>
      subscribeApiFeedback((event) => {
        if (event.type === "pending") {
          setPendingRequests(event.count);
        } else {
          setToast({ message: event.message, severity: event.severity });
        }
      }),
    [],
  );

  useEffect(() => {
    if (pendingRequests === 0) {
      setShowLoading(false);
      return;
    }
    const timeout = window.setTimeout(() => setShowLoading(true), 250);
    return () => window.clearTimeout(timeout);
  }, [pendingRequests]);

  if (page === "public-event-gallery") {
    return <PublicEventGalleryPage publicId={publicGalleryId} />;
  }

  function startEventRequest(initialProviderId = 0) {
    setRequestProviderId(initialProviderId);
    setPage("event-request");
  }

  function logout() {
    const savedLocation = localStorage.getItem("eh_location");
    const savedPincode = localStorage.getItem("eh_location_pincode");
    localStorage.clear();
    if (savedLocation) localStorage.setItem("eh_location", savedLocation);
    if (savedPincode) localStorage.setItem("eh_location_pincode", savedPincode);
    setUser(null);
    setPage("home");
  }

  function saveLocation(location: PostalLocation) {
    localStorage.setItem("eh_location", JSON.stringify(location));
    localStorage.setItem("eh_location_pincode", location.pincode);
    setSelectedLocation(location);
    setLocationDialogOpen(false);
  }

  async function signup(values: SignupValues) {
    const data = await api("/auth/signup", {
      method: "POST",
      body: JSON.stringify(values),
    });
    localStorage.setItem("eh_token", data.access_token);
    localStorage.setItem("eh_user", JSON.stringify(data.user));
    setUser(data.user);
    setPage(
      pendingProviderId
        ? "provider-profile"
        : initialEventType
          ? "event-request"
          : "home",
    );
    setPendingProviderId(0);
  }

  async function googleLogin(credential: string, termsAccepted: boolean) {
    const data = await api("/auth/google", {
      method: "POST",
      body: JSON.stringify({
        credential,
        terms_accepted: termsAccepted,
        terms_version: PLATFORM_TERMS_VERSION,
      }),
    });
    localStorage.setItem("eh_token", data.access_token);
    localStorage.setItem("eh_user", JSON.stringify(data.user));
    setUser(data.user);
    setPage(
      pendingProviderId
        ? "provider-profile"
        : initialEventType
          ? "event-request"
          : "home",
    );
    setPendingProviderId(0);
    if (data.is_new_user) setGoogleProfileOpen(true);
  }

  function updateGoogleProfile(profile: Record<string, unknown>) {
    const storedUser = JSON.parse(localStorage.getItem("eh_user") || "null");
    const updatedUser = {
      ...storedUser,
      ...profile,
      name:
        typeof profile.full_name === "string"
          ? profile.full_name
          : storedUser?.name,
    };
    localStorage.setItem("eh_user", JSON.stringify(updatedUser));
    setUser(updatedUser);
  }

  const loadProfile = useCallback(
    async (): Promise<ProfileValues> => {
      const profile = await api("/profile");
      const nextUser = { ...profile, name: profile.full_name };
      localStorage.setItem("eh_user", JSON.stringify(nextUser));
      setUser(nextUser);
      return profile;
    },
    [],
  );

  async function saveProfile(values: Omit<ProfileValues, "referral_code">) {
    const updated = await api("/profile", {
      method: "PUT",
      body: JSON.stringify(values),
    });
    const nextUser = { ...user, ...updated, name: updated.full_name };
    localStorage.setItem("eh_user", JSON.stringify(nextUser));
    setUser(nextUser);
  }

  return (
    <>
      <AppNavigation
        user={user}
        onLogout={logout}
        onPage={setPage}
        selectedPincode={selectedPincode}
        selectedCity={selectedLocation.city}
        onChangeLocation={() => setLocationDialogOpen(true)}
      />
      <LocationDialog
        open={locationDialogOpen}
        selectedPincode={selectedPincode}
        onClose={() => setLocationDialogOpen(false)}
        onSave={saveLocation}
      />
      <GoogleProfileCompletionDialog
        open={googleProfileOpen}
        email={user?.email || ""}
        onClose={() => setGoogleProfileOpen(false)}
        onSaved={updateGoogleProfile}
      />
      {page === "home" && (
        <HomePage
          user={user}
          selectedPincode={selectedPincode}
          selectedCity={selectedLocation.city}
          onSignup={(role) => {
            if (!user) {
              setSignupRole(role);
              setPage("signup");
            } else if (role === "CUSTOMER") {
              setPage(
                ["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user.role)
                  ? "event-request"
                  : "providers",
              );
            } else if (user.role === "CUSTOMER") {
              setPage("become-provider");
            } else if (["PROVIDER", "CUSTOMER_PROVIDER"].includes(user.role)) {
              setPage("provider");
            } else {
              setSignupRole(role);
              setPage("signup");
            }
          }}
          onStartPlanning={(eventType) => {
            setInitialEventType(eventType);
            if (["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role)) {
              setPage("event-request");
            } else if (!user) {
              setSignupRole("CUSTOMER");
              setPage("signup");
            } else {
              setPage("providers");
            }
          }}
          onLogin={() => setPage("login")}
          onBrowse={() => {
            setMarketplaceSearch({ query: "", service: "" });
            setPage("providers");
          }}
          onHelp={() => setPage("help")}
          onAbout={() => setPage("about")}
          onChangeLocation={() => setLocationDialogOpen(true)}
        />
      )}
      {page === "help" && (
        <HelpPage
          onBrowse={() => setPage("providers")}
          onSignup={() => setPage("signup")}
        />
      )}
      {page === "about" && (
        <AboutPage
          user={user}
          onBrowse={() => setPage("providers")}
          onHelp={() => setPage("help")}
        />
      )}
      {page === "contact" && <ContactPage />}
      {page === "providers" && (
        <ProviderMarketplace
          user={user}
          selectedLocation={selectedLocation}
          initialQuery={marketplaceSearch.query}
          initialService={marketplaceSearch.service}
          onOpen={(id) => {
            setProviderId(id);
            setPage("provider-profile");
          }}
          onLogin={(id) => {
            setPendingProviderId(id);
            setPage("login");
          }}
          onSignup={(id) => {
            setPendingProviderId(id);
            setPage("signup");
          }}
        />
      )}
      {page === "provider-profile" && (
        user ? (
        <ProviderProfile
          id={providerId}
          user={user}
          onLogin={() => setPage("login")}
          onRequest={startEventRequest}
          onOpen={(id) => {
            setProviderId(id);
            setPage("provider-profile");
          }}
        />
        ) : (
          <ProviderMarketplace
            user={user}
            selectedLocation={selectedLocation}
            onOpen={(id) => {
              setProviderId(id);
              setPendingProviderId(id);
              setPage("login");
            }}
            onLogin={(id) => {
              setPendingProviderId(id);
              setPage("login");
            }}
            onSignup={(id) => {
              setPendingProviderId(id);
              setPage("signup");
            }}
          />
        )
      )}
      {page === "event-request" &&
        ["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role) && (
        <EventRequestPage
          api={api}
          initialProviderId={requestProviderId || undefined}
          initialEventType={initialEventType}
          selectedPincode={selectedPincode}
          initialCity={selectedLocation.city}
          initialState={selectedLocation.state}
          onBrowse={() => setPage("providers")}
        />
      )}
      {page === "event-edit" &&
        ["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role) && editingEventId && (
        <EventRequestPage
          api={api}
          selectedPincode={selectedPincode}
          eventId={editingEventId}
          onBrowse={() => setPage("customer-dashboard")}
        />
      )}
      {page === "customer-dashboard" &&
        ["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role) && (
        <PlannerShortlist
          onOpen={(id) => {
            setProviderId(id);
            setPage("provider-profile");
          }}
          onBrowse={() => setPage("providers")}
          onPlan={() => startEventRequest()}
          onEditEvent={(id) => {
            setEditingEventId(id);
            setPage("event-edit");
          }}
        />
      )}
      {page === "become-provider" && user?.role === "CUSTOMER" && (
        <BecomeProviderPage
          onComplete={(updatedUser) => {
            setUser(updatedUser);
            setPage("provider");
          }}
        />
      )}
      {page === "login" && (
        <LoginPage
          onDone={() => {
            setUser(JSON.parse(localStorage.getItem("eh_user") || "null"));
            setPage(pendingProviderId ? "provider-profile" : "home");
            setPendingProviderId(0);
          }}
          onGoogleLogin={googleLogin}
          onSignup={() => setPage("signup")}
          onPasswordReset={() => setPage("password-reset")}
        />
      )}
      {(page === "password-reset" || page === "forgot-password") && (
        <PasswordResetPage
          token={page === "password-reset" ? resetToken : ""}
          onLogin={() => setPage("login")}
        />
      )}
      {page === "signup" && (
        <SignupPage
          initialRole={signupRole}
          onSignup={signup}
          onGoogleLogin={googleLogin}
          onLogin={() => setPage("login")}
        />
      )}
      {page === "profile" && user && (
        <ProfilePage onLoad={loadProfile} onSave={saveProfile} />
      )}
      {page === "settings" && user && (
        <SettingsPage
          user={user}
          onProfileLoad={loadProfile}
          onProfileSave={saveProfile}
        />
      )}
      {(page === "provider" || page === "provider-edit") &&
        ["PROVIDER", "CUSTOMER_PROVIDER"].includes(user?.role) && (
        <ProviderDashboard
          key={page}
          initialTab={page === "provider-edit" ? "profile" : "enquiries"}
        />
      )}
      {page === "admin" && user?.role === "ADMIN" && <AdminDashboard />}
      <AppFooter onPage={setPage} />
      <SupportChatWidget
        user={user}
      />
      <Backdrop
        className="app-loading-backdrop"
        open={showLoading}
        aria-label="Loading"
      >
        <Box className="app-loading-indicator">
          <strong className="app-loading-brand">EventHub</strong>
          <CircularProgress
            aria-label="Loading"
            size={42}
            thickness={4}
            sx={{ color: "#137c82" }}
          />
          <span>One moment, please...</span>
        </Box>
      </Backdrop>
      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={4500}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ zIndex: 1600 }}
        onClose={(_, reason) => {
          if (reason !== "clickaway") setToast(null);
        }}
      >
        {toast ? (
          <Alert
            onClose={() => setToast(null)}
            severity={toast.severity}
            variant="filled"
            className="app-toast"
          >
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}

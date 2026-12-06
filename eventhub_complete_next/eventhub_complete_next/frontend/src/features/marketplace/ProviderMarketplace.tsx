import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material";
import { api } from "../../api/client";
import { indiaLocations, indianStates } from "../../indiaLocations";
import ImageLightboxTile from "../../components/ImageLightboxTile";
import { getProviderServicePincodes } from "./providerPincodes";

const cityAliases: Record<string, string> = {
  bangalore: "bengaluru",
  "bangalore north": "bengaluru",
  bengaluru: "bengaluru",
  hazaribag: "hazaribagh",
  hazaribagh: "hazaribagh",
};

const defaultPortfolioImages = [
  { src: "/images/gallery-inspiration-florals.svg", label: "Floral event styling inspiration" },
  { src: "/images/gallery-inspiration-stage.svg", label: "Celebration stage inspiration" },
  { src: "/images/gallery-inspiration-celebration.svg", label: "Celebration detail inspiration" },
];

function normalizeCity(cityName: string) {
  const normalized = cityName.trim().toLowerCase();
  return cityAliases[normalized] || normalized;
}

function sameCity(first: string, second: string) {
  return normalizeCity(first) === normalizeCity(second);
}

function ProviderCardGallery({
  providerId,
  providerName,
  imageCount,
}: {
  providerId: number;
  providerName: string;
  imageCount: number;
}) {
  const galleryRef = useRef<HTMLDivElement>(null);
  const [images, setImages] = useState<{ id: number; file_name: string; image_data: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (imageCount <= 0 || !galleryRef.current) return;
    const element = galleryRef.current;
    let active = true;
    let requested = false;
    const loadImages = () => {
      if (requested) return;
      requested = true;
      setLoading(true);
      api(`/providers/${providerId}/portfolio-images`)
        .then((result) => {
          if (active) setImages(result.images);
        })
        .catch((cause: unknown) => {
          if (active) {
            setError(cause instanceof Error ? cause.message : "Unable to load provider work photos.");
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    if (typeof IntersectionObserver === "undefined") {
      loadImages();
      return () => {
        active = false;
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadImages();
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [imageCount, providerId]);

  return (
    <div
      className="provider-card-gallery"
      ref={galleryRef}
      aria-label={`${providerName} work samples`}
      onClick={(event) => event.stopPropagation()}
    >
      <strong>Work samples</strong>
      {imageCount > 0 ? (
        loading ? (
          <span role="status">Loading {imageCount} work photos...</span>
        ) : error ? (
          <span role="alert" className="provider-card-gallery-error">{error}</span>
        ) : images.length > 0 ? (
          <div className="provider-card-gallery-grid">
            {images.map((image) => (
              <ImageLightboxTile
                key={image.id}
                src={image.image_data}
                alt={`${providerName}: ${image.file_name}`}
              />
            ))}
          </div>
        ) : (
          <span>No work photos uploaded yet.</span>
        )
      ) : (
        <>
          <span className="provider-card-gallery-note">EventHub examples for inspiration</span>
          <div className="provider-card-gallery-grid">
            {defaultPortfolioImages.map((image) => (
              <ImageLightboxTile key={image.src} src={image.src} alt={image.label} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

type ProviderMarketplaceProps = {
  user: any;
  selectedLocation: {
    pincode: string;
    city: string;
    state: string;
  };
  initialQuery?: string;
  initialService?: string;
  onOpen: (id: number) => void;
  onLogin: (providerId: number) => void;
  onSignup: (providerId: number) => void;
};

export default function ProviderMarketplace({
  user,
  selectedLocation,
  initialQuery = "",
  initialService = "",
  onOpen,
  onLogin,
  onSignup,
}: ProviderMarketplaceProps) {
  const [rows, setRows] = useState<any[]>([]);
  const [shortlisted, setShortlisted] = useState<number[]>([]);
  const [query, setQuery] = useState(initialQuery);
  const [service, setService] = useState(initialService);
  const [locationFilterEnabled, setLocationFilterEnabled] = useState(true);
  const [state, setState] = useState(selectedLocation.state);
  const [city, setCity] = useState(selectedLocation.city);
  const [pincode, setPincode] = useState(selectedLocation.pincode);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [shortlistError, setShortlistError] = useState("");
  const [loginPromptOpen, setLoginPromptOpen] = useState(false);
  const [requestedProviderId, setRequestedProviderId] = useState(0);

  function viewProvider(providerId: number) {
    if (!user) {
      setRequestedProviderId(providerId);
      setLoginPromptOpen(true);
      return;
    }
    onOpen(providerId);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const location = new URLSearchParams();
    if (locationFilterEnabled && state) {
      location.set("state", state);
    }
    if (locationFilterEnabled && city) {
      location.set("city", city);
    }
    if (locationFilterEnabled && /^[1-9][0-9]{5}$/.test(pincode)) {
      location.set("pincode", pincode);
    }
    const queryString = location.toString();
    api(queryString ? `/providers?${queryString}` : "/providers")
      .then((providers: any[]) => {
        if (active) setRows(providers);
      })
      .catch((cause: any) => {
        if (active) setError(cause.message || "Unable to load service providers.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [city, locationFilterEnabled, pincode, state]);

  useEffect(() => {
    if (["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role)) {
      api("/customer/shortlist")
        .then((entries: any[]) =>
          setShortlisted(entries.map((entry) => entry.provider_id)),
        )
        .catch(() => setShortlisted([]));
    } else {
      setShortlisted([]);
    }
  }, [user?.role]);

  async function addToShortlist(providerId: number, event?: MouseEvent) {
    event?.stopPropagation();
    if (!["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role)) {
      onLogin();
      return;
    }
    try {
      setShortlistError("");
      await api("/customer/shortlist", {
        method: "POST",
        body: JSON.stringify({ provider_id: providerId, note: "" }),
      });
      setShortlisted((current) =>
        current.includes(providerId) ? current : [...current, providerId],
      );
    } catch (cause: any) {
      setShortlistError(
        cause.message || "Unable to add planner to your shortlist.",
      );
    }
  }

  const rowsForLocation = rows;
  const services = [
    ...new Set(
      rowsForLocation.flatMap((provider) => [
        provider.provider_type || provider.category,
        ...(provider.offerings || []).map((offering: { category: string }) => offering.category),
      ]).filter((type) => type && type.toLowerCase() !== "service"),
    ),
  ].sort((first, second) => first.localeCompare(second));
  const cityLocations = new Map<string, { city: string; state: string; country: string }>();
  const addCityLocation = (cityName: string, stateName: string) => {
    const normalizedCity = cityName.trim();
    const normalizedState = stateName.trim();
    if (!normalizedCity || !normalizedState) return;
    const key = `${normalizedCity.toLowerCase()}|${normalizedState.toLowerCase()}`;
    if (!cityLocations.has(key)) {
      cityLocations.set(key, {
        city: normalizedCity,
        state: normalizedState,
        country: "India",
      });
    }
  };
  rowsForLocation.forEach((provider) => {
    (provider.service_areas || [])
      .filter((area: { pincode: string; enabled: boolean }) =>
        area.enabled && (!state || area.state === state)
      )
      .forEach((area: { city: string; state: string }) =>
        addCityLocation(area.city, area.state),
      );
  });
  addCityLocation(selectedLocation.city, selectedLocation.state);
  if (state) {
    (indiaLocations[state] || []).forEach((cityName) =>
      addCityLocation(cityName, state),
    );
  }
  const availableCities = [...cityLocations.entries()].sort(([, first], [, second]) =>
    first.city.localeCompare(second.city) || first.state.localeCompare(second.state),
  );
  const normalizedQuery = query.trim().toLowerCase();
  const locationDescription = !locationFilterEnabled
    ? "Showing service providers across all locations."
    : city && state
      ? `Showing providers serving ${city}, ${state}${/^[1-9][0-9]{5}$/.test(pincode) ? ` · PIN ${pincode}` : ""}.`
      : state
        ? `Showing providers serving ${state}, India. Choose a city below to narrow results.`
        : "Choose a location to find nearby service providers.";
  const filtered = rowsForLocation.filter((provider) => {
    const type = provider.provider_type || provider.category || "";
    const offerings = provider.offerings || [];
    const hasLocationMatch = !locationFilterEnabled || (!state && !city && !/^[1-9][0-9]{5}$/.test(pincode)) || (provider.service_areas || []).some(
      (area: { enabled: boolean; city: string; state: string; pincode: string }) =>
        area.enabled
        && (!state || area.state === state)
        && (!city || sameCity(area.city, city))
        && (!/^[1-9][0-9]{5}$/.test(pincode) || area.pincode === pincode),
    );
    const matchesService = !service || type === service || offerings.some(
      (offering: { category: string }) => offering.category === service,
    );
    const matchesQuery =
      !normalizedQuery ||
      [
        provider.business_name,
        type,
        ...offerings.map((offering: { title: string; category: string }) =>
          `${offering.title} ${offering.category}`,
        ),
        provider.city,
        provider.state,
        provider.description,
      ].some((value) => String(value || "").toLowerCase().includes(normalizedQuery));
    return hasLocationMatch && matchesService && matchesQuery;
  });

  function clearFilters() {
    setQuery("");
    setService("");
    setLocationFilterEnabled(true);
    setState(selectedLocation.state);
    setCity(selectedLocation.city);
    setPincode(selectedLocation.pincode);
  }

  return (
    <main className="provider-marketplace">
      <section className="provider-marketplace-hero">
        <div className="marketplace-hero-copy">
          <p className="eyebrow">THE CELEBRATION STARTS HERE</p>
          <h1>Find the right team for any event.</h1>
          <p>
            From office parties and conferences to weddings and community
            gatherings, find event professionals by service and location.
          </p>
          {locationDescription && (
            <p className="provider-location-context">{locationDescription}</p>
          )}
        </div>
        <div className="provider-marketplace-decoration" aria-hidden="true">
          <span className="marketplace-decoration-sparkle">✦</span>
          <span className="marketplace-decoration-flower">✿</span>
          <span className="marketplace-decoration-ring" />
          <span className="marketplace-decoration-tag">MADE FOR YOUR MOMENT</span>
        </div>
        <div className="provider-filters">
          <div className="provider-filter-heading">
            <strong>Refine your search</strong>
            <p className="provider-filter-hint">
              Start with your saved location, or turn off location filtering to
              browse every provider.
            </p>
            <label className="provider-location-filter-toggle">
              <input
                type="checkbox"
                checked={locationFilterEnabled}
                onChange={(event) => setLocationFilterEnabled(event.target.checked)}
              />
              Use location filter
            </label>
          </div>
          <label className="provider-filter-field provider-filter-search">
            <span>Search</span>
            <input
              aria-label="Search providers"
              placeholder="Service or business"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="provider-search-input"
            />
          </label>
          <label className="provider-filter-field">
            <span>Service</span>
            <select
              aria-label="Filter by service"
              value={service}
              onChange={(event) => setService(event.target.value)}
              className="provider-filter-select"
            >
              <option value="">All services</option>
              {services.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label className="provider-filter-field">
            <span>State / UT</span>
            <select
              aria-label="Filter by state or union territory"
              value={state}
              disabled={!locationFilterEnabled}
              onChange={(event) => {
                setState(event.target.value);
                setCity("");
                setPincode("");
              }}
              className="provider-filter-select"
            >
              <option value="">All states / UTs</option>
              {indianStates.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="provider-filter-field">
            <span>City</span>
            <select
              aria-label="Filter by city, state, and country"
              value={city ? `${city.toLowerCase()}|${state.toLowerCase()}` : ""}
              disabled={!locationFilterEnabled || availableCities.length === 0}
              onChange={(event) => {
                const location = cityLocations.get(event.target.value);
                setCity(location?.city || "");
                if (location) setState(location.state);
                setPincode("");
              }}
              className="provider-filter-select"
            >
              <option value="">All cities</option>
              {availableCities
                .filter(([, location]) => !state || location.state === state)
                .map(([key, location]) => (
                  <option key={key} value={key}>
                    {location.city}, {location.state}
                  </option>
                ))}
            </select>
          </label>
          <label className="provider-filter-field">
            <span>PIN code</span>
            <input
              aria-label="Filter by PIN code"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={6}
              placeholder="6-digit PIN"
              value={pincode}
              disabled={!locationFilterEnabled}
              aria-invalid={Boolean(pincode && !/^[1-9][0-9]{5}$/.test(pincode))}
              onChange={(event) => setPincode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              className="provider-filter-select"
            />
            {pincode && !/^[1-9][0-9]{5}$/.test(pincode) && (
              <span className="provider-filter-hint">Enter all 6 digits to filter by PIN.</span>
            )}
          </label>
          {(query || service || state !== selectedLocation.state || city !== selectedLocation.city || pincode !== selectedLocation.pincode || !locationFilterEnabled) && (
            <button
              type="button"
              className="provider-clear-filters"
              onClick={clearFilters}
              aria-label="Reset all provider filters"
            >
              Reset
            </button>
          )}
        </div>
      </section>
      {error && (
        <p role="alert" className="error provider-marketplace-message">
          {error}
        </p>
      )}
      {shortlistError && (
        <p role="alert" className="error provider-marketplace-message">
          {shortlistError}
        </p>
      )}
      {loading ? (
        <p className="provider-marketplace-message">Finding your event professionals...</p>
      ) : !error && filtered.length === 0 ? (
        <section className="provider-empty-state">
          <span aria-hidden="true">✿</span>
          {rowsForLocation.length === 0 ? (
            <>
              <h2>{state ? "No providers match this location yet" : "No providers available yet"}</h2>
              <p>
                {state
                  ? `No event professionals have confirmed active service coverage in ${city ? `${city}, ` : ""}${state}, India. Providers must add service areas they serve before appearing here.`
                  : "No event professionals are available to show right now."}
              </p>
            </>
          ) : (
            <>
              <h2>No matches just yet</h2>
              <p>Try another service or city to find more event professionals.</p>
              <button type="button" className="provider-clear-filters" onClick={clearFilters}>
                Clear filters
              </button>
            </>
          )}
        </section>
      ) : (
        <div className="grid provider-card-grid">
          {filtered.map((provider) => {
            const type =
              provider.provider_type || provider.category || "Event services";
            const serviceArea = (provider.service_areas || []).find(
              (area: { pincode: string; enabled?: boolean; city: string; state: string }) =>
                area.enabled !== false
                && (!state || area.state === state)
                && (!city || sameCity(area.city, city)),
            );
            const additionalServices = [...new Set((provider.offerings || [])
              .map((offering: { category: string }) => offering.category)
              .filter((category: string) => category && category.toLowerCase() !== type.toLowerCase()))];
            const servicePincodes = getProviderServicePincodes(provider);
            const isVerified = Boolean(provider.verified);
            return (
              <article
                className="card provider-card"
                key={provider.id}
                onClick={() => viewProvider(provider.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    viewProvider(provider.id);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={`View ${provider.business_name} profile`}
              >
                <div className="provider-card-topline">
                  <div className="avatar provider-card-avatar">
                    <img src="/images/default-provider-icon.svg" alt="" aria-hidden="true" />
                  </div>
                  <span className={`provider-verification ${isVerified ? "is-verified" : "is-pending"}`}>
                    <span aria-hidden="true">{isVerified ? "✓" : "✦"}</span>
                    {isVerified
                      ? "Verified"
                      : provider.verification_status || "Pending review"}
                  </span>
                </div>
                <div className="provider-card-heading">
                  <h2>{provider.business_name}</h2>
                  {provider.business_title && (
                    <p className="provider-card-title">{provider.business_title}</p>
                  )}
                </div>
                <div className="provider-card-location">
                  <span>{type}</span>
                  <span aria-hidden="true">·</span>
                  <span>{serviceArea?.city || provider.city}</span>
                </div>
                {additionalServices.length > 0 && (
                  <div className="provider-card-details">
                    <span>Also offers: {additionalServices.join(", ")}</span>
                  </div>
                )}
                <div className="provider-card-details">
                  <span>{provider.years_experience || 0} years experience</span>
                  <span>
                    {servicePincodes.length > 0
                      ? `PIN codes served: ${servicePincodes.join(", ")}`
                      : "PIN coverage not confirmed"}
                  </span>
                </div>
                <div className="provider-card-rating">
                  <span aria-label={`${provider.rating || "New"} star rating`}>★</span>
                  <strong>{provider.rating || "New"}</strong>
                  <span>· {provider.review_count || 0} reviews</span>
                </div>
                <ProviderCardGallery
                  providerId={provider.id}
                  providerName={provider.business_name}
                  imageCount={Number(provider.portfolio_image_count) || 0}
                />
                <div className="provider-card-footer">
                  <strong>
                    {Number(provider.starting_price) > 0 ? (
                      <>
                        <span>Starting from</span>
                        ₹{Number(provider.starting_price).toLocaleString("en-IN")}
                        <small> / {provider.price_unit || "event"}</small>
                      </>
                    ) : (
                      <>
                        <span>Pricing</span>
                        Contact for price
                      </>
                    )}
                  </strong>
                  <span className="provider-view-profile">View profile <span aria-hidden="true">→</span></span>
                </div>
                {["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role) && (
                  <div className="provider-card-actions">
                    <button
                      className="provider-shortlist-button"
                      type="button"
                      aria-label={
                        shortlisted.includes(provider.id)
                          ? `${provider.business_name} is shortlisted`
                          : `Shortlist ${provider.business_name}`
                      }
                      onClick={(event) => addToShortlist(provider.id, event)}
                      disabled={shortlisted.includes(provider.id)}
                    >
                      {shortlisted.includes(provider.id)
                        ? "Added to shortlist"
                        : "Shortlist planner"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      <Dialog
        open={loginPromptOpen}
        onClose={() => setLoginPromptOpen(false)}
        aria-labelledby="provider-login-prompt-title"
      >
        <DialogTitle id="provider-login-prompt-title">
          Sign in to view provider details
        </DialogTitle>
        <DialogContent>
          <Typography>
            You can browse providers here. Sign in or create an account to see a
            provider’s full profile, offerings, reviews, and contact options.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setLoginPromptOpen(false)}>Keep browsing</Button>
          <Button
            onClick={() => {
              setLoginPromptOpen(false);
              onSignup(requestedProviderId);
            }}
          >
            Sign up
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              setLoginPromptOpen(false);
              onLogin(requestedProviderId);
            }}
          >
            Log in
          </Button>
        </DialogActions>
      </Dialog>
    </main>
  );
}

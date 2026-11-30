import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  EmailOutlined,
  Facebook,
  ChatOutlined,
  Instagram,
  Language,
  LinkedIn,
  PhoneOutlined,
  StorefrontOutlined,
  YouTube,
  WhatsApp,
} from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { api } from "../../api/client";
import { getProviderServicePincodes } from "./providerPincodes";
import { eventHubSupportPhone } from "../../contactDetails";
import { serviceCategories } from "../../serviceCategories";
import {
  isChatSoundEnabled,
  playChatNotification,
  setChatSoundEnabled,
} from "../../chatNotifications";
import CustomerProviderChat from "./CustomerProviderChat";
import ImageLightboxTile from "../../components/ImageLightboxTile";

type ProviderProfileProps = {
  id: number;
  user: any;
  onLogin: () => void;
  onRequest: (providerId: number) => void;
  onOpen: (providerId: number) => void;
};

type ReferralNetwork = {
  chain: { provider_id: number | null; name: string; kind: "provider" | "community" }[];
  referred_providers: { id: number; business_name: string; category: string }[];
};

type ReviewImage = {
  file_name: string;
  image_data: string;
};

const maxReviewImages = 5;
const defaultPortfolioImages = [
  { src: "/images/gallery-inspiration-florals.svg", label: "Floral event styling inspiration" },
  { src: "/images/gallery-inspiration-stage.svg", label: "Celebration stage inspiration" },
  { src: "/images/gallery-inspiration-celebration.svg", label: "Celebration detail inspiration" },
];

export default function ProviderProfile({
  id,
  user,
  onLogin,
  onRequest,
  onOpen,
}: ProviderProfileProps) {
  const [provider, setProvider] = useState<any>();
  const [portfolioImages, setPortfolioImages] = useState<any[]>([]);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioLoaded, setPortfolioLoaded] = useState(false);
  const [portfolioError, setPortfolioError] = useState("");
  const [offerings, setOfferings] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [referralNetwork, setReferralNetwork] = useState<ReferralNetwork>({
    chain: [],
    referred_providers: [],
  });
  const [referralError, setReferralError] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [reviewImages, setReviewImages] = useState<ReviewImage[]>([]);
  const [isReviewFormOpen, setIsReviewFormOpen] = useState(false);
  const [isSupportChatOpen, setIsSupportChatOpen] = useState(false);
  const [supportMessages, setSupportMessages] = useState<any[]>([]);
  const [supportDraft, setSupportDraft] = useState("");
  const [supportError, setSupportError] = useState("");
  const [loadingSupportMessages, setLoadingSupportMessages] = useState(false);
  const [sendingSupportMessage, setSendingSupportMessage] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(isChatSoundEnabled);
  const [supportNotice, setSupportNotice] = useState("");
  const supportMessagesRef = useRef<HTMLDivElement>(null);
  const lastSupportMessageIdRef = useRef(0);
  const initializedSupportRef = useRef(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [details, providerReviews, providerOfferings, referralResult] = await Promise.all([
      api(`/providers/${id}`),
      api(`/providers/${id}/reviews`),
      api(`/providers/${id}/offerings`),
      api(`/providers/${id}/referrals`)
        .then((data: ReferralNetwork) => ({ data, error: "" }))
        .catch((cause: unknown) => ({
          data: null,
          error:
            cause instanceof Error
              ? cause.message
              : "Unable to load referral connections.",
        })),
    ]);
    setProvider(details);
    setReviews(providerReviews);
    setOfferings(providerOfferings);
    if (referralResult.data) setReferralNetwork(referralResult.data);
    setReferralError(referralResult.error);
  }, [id]);

  async function loadPortfolio() {
    if (portfolioLoaded || portfolioLoading) return;
    setPortfolioLoading(true);
    setPortfolioError("");
    try {
      const result = await api(`/providers/${id}/portfolio-images`);
      setPortfolioImages(result.images);
      setPortfolioLoaded(true);
    } catch (cause: any) {
      setPortfolioError(cause.message || "Unable to load this provider's work photos.");
    } finally {
      setPortfolioLoading(false);
    }
  }

  useEffect(() => {
    load().catch((cause: any) =>
      setError(cause.message || "Unable to load provider."),
    );
  }, [load]);

  useEffect(() => {
    if (!provider || provider.portfolio_image_count <= 0 || portfolioLoaded || portfolioLoading) {
      return;
    }
    void loadPortfolio();
  }, [portfolioLoaded, portfolioLoading, provider]);

  const loadSupportMessages = useCallback(async () => {
    const messages = await api(`/support/messages?provider_id=${id}`);
    const newestId = messages.reduce(
      (highest: number, entry: { id: number }) => Math.max(highest, entry.id),
      0,
    );
    if (initializedSupportRef.current) {
      const incoming = messages.filter(
        (entry: { id: number; sender_role: string }) =>
          entry.id > lastSupportMessageIdRef.current &&
          entry.sender_role === "ADMIN",
      );
      if (incoming.length > 0) {
        setSupportNotice("New message from EventHub support");
        playChatNotification();
      }
    } else {
      initializedSupportRef.current = true;
    }
    lastSupportMessageIdRef.current = Math.max(
      lastSupportMessageIdRef.current,
      newestId,
    );
    setSupportMessages(messages);
    setSupportError("");
  }, [id]);

  useEffect(() => {
    initializedSupportRef.current = false;
    lastSupportMessageIdRef.current = 0;
  }, [id]);

  useEffect(() => {
    if (isSupportChatOpen && supportMessagesRef.current) {
      supportMessagesRef.current.scrollTop =
        supportMessagesRef.current.scrollHeight;
    }
  }, [isSupportChatOpen, supportMessages]);

  function toggleSupportSound() {
    const enabled = !soundEnabled;
    setChatSoundEnabled(enabled);
    setSoundEnabled(enabled);
    if (enabled) playChatNotification();
  }

  useEffect(() => {
    if (!isSupportChatOpen) return;
    setLoadingSupportMessages(true);
    loadSupportMessages()
      .catch((cause: unknown) =>
        setSupportError(
          cause instanceof Error
            ? cause.message
            : "Unable to load EventHub support chat.",
        ),
      )
      .finally(() => setLoadingSupportMessages(false));
    const interval = window.setInterval(() => {
      loadSupportMessages().catch((cause: unknown) =>
        setSupportError(
          cause instanceof Error
            ? cause.message
            : "Unable to refresh EventHub support chat.",
        ),
      );
    }, 5000);
    return () => window.clearInterval(interval);
  }, [isSupportChatOpen, loadSupportMessages]);

  async function sendSupportMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSendingSupportMessage(true);
    setSupportError("");
    try {
      await api("/support/messages", {
        method: "POST",
        body: JSON.stringify({ message: supportDraft, provider_id: id }),
      });
      setSupportDraft("");
      await loadSupportMessages();
    } catch (cause: unknown) {
      setSupportError(
        cause instanceof Error
          ? cause.message
          : "Unable to send your message to EventHub support.",
      );
    } finally {
      setSendingSupportMessage(false);
    }
  }

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await api(`/providers/${id}/reviews`, {
        method: "POST",
        body: JSON.stringify({ rating: Number(rating), comment, images: reviewImages }),
      });
      setMessage("Your rating and comment have been saved.");
      await load();
      setReviewImages([]);
      setIsReviewFormOpen(false);
    } catch (cause: any) {
      setError(cause.message || "Unable to save your review.");
    } finally {
      setSaving(false);
    }
  }

  async function addReviewImages(files?: FileList | null) {
    const selectedFiles = Array.from(files || []);
    if (!selectedFiles.length) return;
    if (reviewImages.length + selectedFiles.length > maxReviewImages) {
      setError(`Add up to ${maxReviewImages} photos to your review.`);
      return;
    }
    if (selectedFiles.some((file) => !["image/png", "image/jpeg", "image/webp"].includes(file.type))) {
      setError("Choose PNG, JPEG, or WebP review photos.");
      return;
    }
    if (selectedFiles.some((file) => file.size > 2 * 1024 * 1024)) {
      setError("Each review photo must be 2 MB or smaller.");
      return;
    }
    const existingSize = reviewImages.reduce((total, image) => {
      const encoded = image.image_data.split(",", 2)[1] || "";
      const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
      return total + Math.floor((encoded.length * 3) / 4) - padding;
    }, 0);
    if (existingSize + selectedFiles.reduce((total, file) => total + file.size, 0) > 8 * 1024 * 1024) {
      setError("Review photos must total 8 MB or less.");
      return;
    }
    setError("");
    try {
      const images = await Promise.all(selectedFiles.map((file) => new Promise<ReviewImage>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            resolve({ file_name: file.name, image_data: reader.result });
          } else {
            reject(new Error(`Unable to read ${file.name}.`));
          }
        };
        reader.onerror = () => reject(new Error(`Unable to read ${file.name}.`));
        reader.readAsDataURL(file);
      })));
      setReviewImages((current) => [...current, ...images]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to read selected review photos.");
    }
  }

  if (!provider) {
    return (
      <main>
        {error ? (
          <p role="alert" className="error">
            {error}
          </p>
        ) : (
          "Loading provider..."
        )}
      </main>
    );
  }

  const socialLinks = [
    { label: "Instagram", url: provider.instagram_url, sampleUrl: "https://www.instagram.com/", icon: <Instagram /> },
    { label: "Facebook", url: provider.facebook_url, sampleUrl: "https://www.facebook.com/", icon: <Facebook /> },
    { label: "YouTube", url: provider.youtube_url, sampleUrl: "https://www.youtube.com/", icon: <YouTube /> },
    { label: "LinkedIn", url: provider.linkedin_url, sampleUrl: "https://www.linkedin.com/", icon: <LinkedIn /> },
    { label: "Website", url: provider.website_url, sampleUrl: "", icon: <Language /> },
  ]
    .map((item) => ({
      ...item,
      isSample: !item.url && Boolean(item.sampleUrl),
      destination: item.url || item.sampleUrl,
    }))
    .filter((item) => item.destination);
  const ratingBreakdown = [5, 4, 3, 2, 1].map((value) => ({
    value,
    count: reviews.filter(
      (review) => Math.round(Number(review.rating)) === value,
    ).length,
  }));
  const reviewTotal = reviews.length;
  const averageRating = Number(provider.rating || 0);
  const servicePincodes = getProviderServicePincodes(provider);
  const contactNumbers = provider.alternate_contact_phone
    ? [{ label: "Public contact number", number: provider.alternate_contact_phone }]
    : [];
  const providerContactEmail =
    typeof provider.contact_email === "string" &&
    !provider.contact_email.toLowerCase().endsWith(".local")
      ? provider.contact_email
      : "";
  const hasPublicContactDetails = Boolean(
    providerContactEmail || contactNumbers.length > 0,
  );
  const whatsappMessage = `Hi ${provider.business_name}, I found your profile on EventHub and would like to know more about your services.`;
  const hasReferralNetwork =
    referralNetwork.chain.length > 1 ||
    referralNetwork.referred_providers.length > 0;

  return (
    <main className="provider-profile-page">
      <div className="profile card provider-profile-hero">
        {provider.logo_data ? (
          <img
            className="provider-logo-public"
            src={provider.logo_data}
            alt={`${provider.business_name} logo`}
          />
        ) : (
          <img
            className="provider-logo-public provider-profile-default-image"
            src="/images/default-provider-icon.svg"
            alt="Default provider icon"
          />
        )}
        <div>
          <h1>
            {provider.business_name}{" "}
            {provider.verified && <span className="badge">Verified</span>}
          </h1>
          {provider.business_title && (
            <h2 className="provider-business-title">{provider.business_title}</h2>
          )}
          <p>
            {provider.category} · {provider.city} · {provider.years_experience} years
            experience
          </p>
          <p className="provider-profile-service-pincodes">
            <strong>PIN codes served:</strong>{" "}
            {servicePincodes.length > 0 ? servicePincodes.join(", ") : "Not provided"}
          </p>
          <p>{provider.description || "Professional event service provider."}</p>
          <h3>
            {Number(provider.starting_price) > 0
              ? `₹${Number(provider.starting_price).toLocaleString("en-IN")} / ${provider.price_unit}`
              : "Contact for price"}
          </h3>
          <p className="provider-profile-rating" aria-label={`${averageRating} out of 5 stars`}>
            <span aria-hidden="true">★</span> {averageRating.toFixed(1)} ·{" "}
            {provider.review_count || 0} reviews
          </p>
          {socialLinks.length > 0 && (
            <div
              className="provider-social-links"
              aria-label="Provider social media links and sample destinations"
            >
              {socialLinks.map((item) => (
                <a
                  key={item.label}
                  href={item.destination}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={item.isSample ? `${item.label} sample destination; provider link not provided` : item.label}
                  title={item.isSample ? `${item.label} sample destination; provider link not provided` : item.label}
                  onClick={(event) => event.stopPropagation()}
                >
                  {item.icon}
                  <span>{item.isSample ? `${item.label} (sample)` : item.label}</span>
                </a>
              ))}
            </div>
          )}
          {socialLinks.some((item) => item.isSample) && (
            <p className="provider-social-sample-note">
              Sample links open the social platforms; the provider has not supplied account URLs.
            </p>
          )}
          <a
            className="provider-portfolio-link"
            href="#provider-work-gallery"
            onClick={() => void loadPortfolio()}
          >
            {provider.portfolio_image_count > 0
              ? `View ${provider.portfolio_image_count} work photo${provider.portfolio_image_count === 1 ? "" : "s"}`
              : "View gallery examples"}
          </a>
        </div>
      </div>
      <section
        id="provider-work-gallery"
        className="provider-work-gallery"
        aria-labelledby="provider-work-gallery-title"
      >
        <div className="provider-reviews-heading">
          <div>
            <p className="provider-profile-eyebrow">WORK SAMPLES</p>
            <a className="provider-work-gallery-title-link" href="#provider-work-gallery-images">
              <h2 id="provider-work-gallery-title">See the quality of their work</h2>
            </a>
          </div>
          <span>
            {portfolioImages.length > 0
              ? `${portfolioImages.length} photos`
              : Number(provider.portfolio_image_count) > 0 ? "Loading photos" : "Examples"}
          </span>
        </div>
        {portfolioLoading && <p role="status">Loading work photos...</p>}
        {portfolioError && <p role="alert" className="provider-portfolio-error">{portfolioError}</p>}
        {portfolioImages.length > 0 ? (
        <div id="provider-work-gallery-images" className="provider-portfolio-grid">
            {portfolioImages.map((image) => (
              <figure key={image.id} className="provider-portfolio-image">
              <ImageLightboxTile src={image.image_data} alt={image.file_name} />
                <figcaption>{image.file_name}</figcaption>
              </figure>
            ))}
          </div>
        ) : Number(provider.portfolio_image_count) <= 0 || !Number.isFinite(Number(provider.portfolio_image_count)) ? (
          <>
            <p className="provider-gallery-inspiration-note">
              These EventHub examples are for inspiration only, not this provider&apos;s own work.
            </p>
            <div id="provider-work-gallery-images" className="provider-portfolio-grid provider-portfolio-default-grid">
              {defaultPortfolioImages.map((image) => (
                <figure key={image.src} className="provider-portfolio-image">
                  <ImageLightboxTile src={image.src} alt={image.label} />
                  <figcaption>{image.label}</figcaption>
                </figure>
              ))}
            </div>
          </>
        ) : null}
      </section>
      {offerings.length > 0 && (
        <section className="provider-offerings" aria-labelledby="provider-offerings-title">
          <div className="provider-reviews-heading">
            <div>
              <p className="provider-profile-eyebrow">SERVICES & PRICING</p>
              <h2 id="provider-offerings-title">What this provider offers</h2>
            </div>
            <span>{offerings.length} {offerings.length === 1 ? "offering" : "offerings"}</span>
          </div>
          <div className="provider-offerings-grid">
            {offerings.map((offer) => (
              <article className="card provider-offering-card" key={offer.id}>
                <div className="provider-offering-heading">
                  <span>
                    {serviceCategories.some((category) => category === offer.category)
                      ? offer.category
                      : `Other service: ${offer.category}`}
                  </span>
                  {offer.minimum_quantity && <small>Minimum {Number(offer.minimum_quantity).toLocaleString("en-IN")} {offer.price_unit === "person" ? "people" : `${offer.price_unit}s`}</small>}
                </div>
                <h3>{offer.title}</h3>
                <div className="provider-offering-events" aria-label="Suitable for events">
                  <strong>Suitable for</strong>
                  <div>
                    {offer.all_events
                      ? <span>All event types</span>
                      : offer.event_types?.length
                        ? offer.event_types.map((eventType: string) => <span key={eventType}>{eventType}</span>)
                        : <span>Event types not listed</span>}
                  </div>
                </div>
                {offer.description && <p>{offer.description}</p>}
                {offer.inclusions && (
                  <div className="provider-offering-inclusions">
                    <strong>Included</strong>
                    <p>{offer.inclusions}</p>
                  </div>
                )}
                <div className="provider-offering-price">
                  <strong>₹{Number(offer.price).toLocaleString("en-IN")}</strong>
                  <span>per {offer.price_unit}</span>
                </div>
              </article>
            ))}
          </div>
          <p className="provider-offerings-disclaimer">Prices are indicative. Confirm availability, final quantities, travel or setup charges, and the final quote directly with the provider.</p>
        </section>
      )}
      {hasPublicContactDetails && (
      <section className="card provider-contact-card" aria-label="Contact provider directly">
          <div className="provider-contact-heading">
            <p className="provider-profile-eyebrow">LET'S TALK DETAILS</p>
            <h2>Contact this provider directly</h2>
            <p>Reach out with questions about availability, services, or pricing.</p>
          </div>
          <div className="provider-contact-links">
            {contactNumbers.map(({ label, number }) => {
              const rawNumber = String(number).replace(/\D/g, "");
              const whatsappNumber =
                rawNumber.length === 10
                  ? `91${rawNumber}`
                  : rawNumber.length === 11 && rawNumber.startsWith("0")
                    ? `91${rawNumber.slice(1)}`
                    : rawNumber;
              return (
                <div className="provider-contact-number" key={label}>
                  <a href={`tel:${String(number).replace(/[^\d+]/g, "")}`}>
                    <PhoneOutlined aria-hidden="true" />
                    <span><small>{label}</small><strong>{number}</strong></span>
                  </a>
                  {whatsappNumber.length >= 7 && (
                    <a
                      className="provider-whatsapp-link"
                      href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappMessage)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Message ${provider.business_name} using ${label} on WhatsApp`}
                    >
                      <WhatsApp aria-hidden="true" />
                      <span><small>Message on</small><strong>WhatsApp</strong></span>
                    </a>
                  )}
                </div>
              );
            })}
            {providerContactEmail && (
              <a href={`mailto:${providerContactEmail}`}>
                <EmailOutlined aria-hidden="true" />
                <span><small>Email</small><strong>{providerContactEmail}</strong></span>
              </a>
            )}
          </div>
      </section>
      )}
      <section className="card provider-contact-card" aria-label="EventHub support">
        <div className="provider-contact-heading">
          <p className="provider-profile-eyebrow">NEED A HAND?</p>
          <h2>Contact EventHub support</h2>
          <p>
            {hasPublicContactDetails
              ? "Need help with this listing? Contact our support team."
              : "This provider has not shared public contact details. Our support team can help you."}
          </p>
        </div>
        <div className="provider-contact-links">
          <a href={`tel:${eventHubSupportPhone}`}>
            <PhoneOutlined aria-hidden="true" />
            <span>
              <small>Call EventHub support</small>
              <strong>{eventHubSupportPhone}</strong>
            </span>
          </a>
          <a
            className="provider-whatsapp-link"
            href={`https://wa.me/91${eventHubSupportPhone}?text=${encodeURIComponent(`Hi EventHub support, I need help with ${provider.business_name}.`)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsApp aria-hidden="true" />
            <span>
              <small>Chat with us on</small>
              <strong>WhatsApp support</strong>
            </span>
          </a>
          {["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role) && (
            <Button
              variant="outlined"
              startIcon={<ChatOutlined />}
              onClick={() => setIsSupportChatOpen(true)}
              sx={{ alignSelf: "flex-start", textTransform: "none" }}
            >
              Chat in EventHub
            </Button>
          )}
        </div>
        <p className="provider-contact-privacy">
          These are shared EventHub support contacts, not the provider’s direct details.
          WhatsApp chat requires this number to be WhatsApp-enabled.
        </p>
      </section>
      <Dialog
        open={isSupportChatOpen}
        onClose={() => setIsSupportChatOpen(false)}
        fullWidth
        maxWidth="sm"
        aria-labelledby="eventhub-support-chat-title"
      >
        <DialogTitle id="eventhub-support-chat-title">
          Chat with EventHub support
          <Typography component="span" display="block" variant="body2" color="text.secondary">
            About {provider.business_name}
          </Typography>
          <Button
            size="small"
            onClick={toggleSupportSound}
            sx={{ mt: 0.5, textTransform: "none" }}
          >
            Sound notifications: {soundEnabled ? "On" : "Off"}
          </Button>
        </DialogTitle>
        <DialogContent dividers>
          <Stack ref={supportMessagesRef} spacing={1.5} sx={{ minHeight: 180, maxHeight: 360, overflowY: "auto", py: 1 }}>
            {loadingSupportMessages && supportMessages.length === 0 && (
              <Typography color="text.secondary">Loading conversation…</Typography>
            )}
            {!loadingSupportMessages && supportMessages.length === 0 && (
              <Typography color="text.secondary">
                Start a chat with EventHub support about this provider. Our team
                will see your message in the support inbox.
              </Typography>
            )}
            {supportMessages.map((entry) => (
              <Box
                key={entry.id}
                sx={{
                  alignSelf: entry.sender_role === "ADMIN" ? "flex-start" : "flex-end",
                  maxWidth: "90%",
                  p: 1.5,
                  borderRadius: 2,
                  bgcolor: entry.sender_role === "ADMIN" ? "#f5f1eb" : "#fcecf1",
                }}
              >
                <Typography variant="caption" color="text.secondary">
                  {entry.sender_role === "ADMIN" ? "EventHub support" : "You"}
                </Typography>
                <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {entry.message}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {new Date(entry.created_at).toLocaleString()}
                </Typography>
              </Box>
            ))}
          </Stack>
          {supportNotice && <Alert severity="info" onClose={() => setSupportNotice("")} sx={{ mt: 1 }}>{supportNotice}</Alert>}
          {supportError && <Alert severity="error" sx={{ mt: 1 }}>{supportError}</Alert>}
          <Box component="form" onSubmit={sendSupportMessage} sx={{ display: "flex", gap: 1, mt: 2 }}>
            <TextField
              fullWidth
              size="small"
              label="Your message"
              value={supportDraft}
              onChange={(event) => setSupportDraft(event.target.value)}
              inputProps={{ maxLength: 2000 }}
              required
              multiline
              maxRows={4}
            />
            <Button type="submit" variant="contained" disabled={sendingSupportMessage}>
              {sendingSupportMessage ? "Sending…" : "Send"}
            </Button>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIsSupportChatOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
      {(hasReferralNetwork || referralError) && (
        <section className="provider-referral-network card" aria-labelledby="provider-referral-title">
          <div className="provider-referral-heading">
            <p className="provider-profile-eyebrow">COMMUNITY CONNECTIONS</p>
            <h2 id="provider-referral-title">Provider referral network</h2>
            <p>See how providers are connected through EventHub referrals.</p>
          </div>
          {referralError ? (
            <p role="alert" className="provider-referral-error">
              Referral connections could not be loaded: {referralError}
            </p>
          ) : (
            <>
              {referralNetwork.chain.length > 1 && (
                <ol className="provider-referral-chain" aria-label="Referral chain">
                  {referralNetwork.chain.map((entry, index) => {
                    const isCurrentProvider = index === referralNetwork.chain.length - 1;
                    return (
                      <li
                        className={`provider-referral-node${isCurrentProvider ? " is-current" : ""}`}
                        key={`${entry.kind}-${entry.provider_id ?? index}-${index}`}
                      >
                        <span className="provider-referral-marker" aria-hidden="true">
                          {entry.kind === "provider" ? entry.name[0]?.toUpperCase() : "•"}
                        </span>
                        <span className="provider-referral-copy">
                          <small>
                            {isCurrentProvider
                              ? "This provider"
                              : entry.kind === "provider"
                                ? "Referred through"
                                : "Referred by an EventHub community member"}
                          </small>
                          {entry.kind === "provider" && entry.provider_id && !isCurrentProvider ? (
                            <button
                              type="button"
                              className="provider-referral-link"
                              onClick={() => onOpen(entry.provider_id!)}
                            >
                              {entry.name}
                            </button>
                          ) : (
                            <strong>{entry.name}</strong>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
              {referralNetwork.referred_providers.length > 0 && (
                <div className="provider-referral-children">
                  <h3>Providers referred by this provider</h3>
                  <div className="provider-referral-list">
                    {referralNetwork.referred_providers.map((referred) => (
                      <button
                        type="button"
                        key={referred.id}
                        onClick={() => onOpen(referred.id)}
                      >
                        <span className="provider-referral-avatar" aria-hidden="true">
                          <StorefrontOutlined />
                        </span>
                        <span>
                          <strong>{referred.business_name}</strong>
                          <small>{referred.category}</small>
                        </span>
                        <span className="provider-referral-arrow" aria-hidden="true">→</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p className="provider-referral-disclaimer">
                Referral connections show who introduced providers to EventHub; they are not a guarantee or endorsement. Community members’ names are kept private. Please review each provider’s details and feedback before booking.
              </p>
            </>
          )}
        </section>
      )}
      <section className="card provider-request-card">
        <div>
          <p className="provider-profile-eyebrow">LET'S MAKE IT MEMORABLE</p>
          <h2>Contact this provider</h2>
        </div>
        <p>
          Design your event with dates, functions, and selected services to request a quote, or chat directly with this provider.
        </p>
        {["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role) ? (
          <div className="provider-request-actions">
            <button
              type="button"
              className="primary"
              onClick={() => onRequest(provider.id)}
            >
              Design event & request quote
            </button>
            <CustomerProviderChat
              providerId={id}
              customerId={user.id}
              providerName={provider.business_name}
            />
          </div>
        ) : user ? (
          <p>Event requests are available to customer accounts.</p>
        ) : (
          <div className="provider-request-actions">
            <button type="button" className="primary" onClick={onLogin}>Login as a customer to contact this provider</button>
          </div>
        )}
      </section>
      <section className="provider-reviews">
        <div className="provider-reviews-heading">
          <div>
            <p className="provider-profile-eyebrow">KIND WORDS</p>
            <h2>Customer ratings and comments</h2>
          </div>
          <span>{provider.review_count || 0} reviews</span>
        </div>
        <div className="card provider-rating-summary">
          <div className="provider-rating-overall">
            <strong>{averageRating.toFixed(1)}</strong>
            <span className="provider-rating-stars" aria-label={`${averageRating} out of 5 stars`}>
              {"★".repeat(Math.round(averageRating))}
              {"☆".repeat(5 - Math.round(averageRating))}
            </span>
            <small>Based on {provider.review_count || 0} reviews</small>
          </div>
          <div className="provider-rating-breakdown" aria-label="Rating breakdown">
            {ratingBreakdown.map(({ value, count }) => {
              const percentage = reviewTotal
                ? Math.round((count / reviewTotal) * 100)
                : 0;
              return (
                <div className="provider-rating-row" key={value}>
                  <span>{value} <span aria-hidden="true">★</span></span>
                  <div
                    className="provider-rating-progress"
                    role="progressbar"
                    aria-label={`${value} star reviews`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percentage}
                  >
                    <span style={{ width: `${percentage}%` }} />
                  </div>
                  <small>{count}</small>
                </div>
              );
            })}
          </div>
        </div>
        {reviewTotal === 0 ? (
          <div className="provider-empty-reviews">
            <span aria-hidden="true">✦</span>
            <p>No reviews yet. Be the first to share your experience.</p>
          </div>
        ) : (
          <div className="list provider-review-list">
            {reviews.map((review) => (
              <article className="card provider-review-card" key={review.id}>
                <div className="provider-review-card-heading">
                  <div className="provider-review-avatar" aria-hidden="true">
                    {review.reviewer_name?.[0]?.toUpperCase() || "G"}
                  </div>
                  <div>
                    <strong>{review.reviewer_name || "Guest"}</strong>
                    <small>{new Date(review.created_at).toLocaleDateString()}</small>
                  </div>
                  <span
                    className="provider-review-score"
                    aria-label={`${review.rating} out of 5 stars`}
                  >
                    ★ {Number(review.rating).toFixed(1)}
                  </span>
                </div>
                <p>{review.comment || "No comment provided."}</p>
                {review.images?.length > 0 && (
                  <div className="provider-review-images" aria-label="Photos attached to review">
                    {review.images.map((image: ReviewImage, index: number) => (
                      <ImageLightboxTile
                        key={`${review.id}-${image.file_name}-${index}`}
                        src={image.image_data}
                        alt={image.file_name}
                      />
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
        {["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role) ? (
          <>
            <button
              className="primary"
              type="button"
              aria-expanded={isReviewFormOpen}
              aria-controls="provider-review-form"
              onClick={() => setIsReviewFormOpen((isOpen) => !isOpen)}
            >
              {isReviewFormOpen ? "Close review form" : "Leave a rating"}
            </button>
            {isReviewFormOpen && (
              <form
                id="provider-review-form"
                className="card form provider-review-form"
                onSubmit={submitReview}
              >
                <div>
                  <p className="provider-profile-eyebrow">YOUR EXPERIENCE MATTERS</p>
                  <h3>Leave a rating</h3>
                </div>
                <span id="provider-rating-label">Choose your star rating</span>
                <div
                  className="provider-star-picker"
                  role="group"
                  aria-labelledby="provider-rating-label"
                >
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      className={value <= rating ? "selected" : ""}
                      type="button"
                      aria-label={`${value} star${value === 1 ? "" : "s"}`}
                      aria-pressed={rating === value}
                      onClick={() => setRating(value)}
                    >
                      {value <= rating ? "★" : "☆"}
                    </button>
                  ))}
                </div>
                <label htmlFor="provider-comment">Comment (optional)</label>
                <textarea
                  id="provider-comment"
                  aria-label="Comment"
                  maxLength={2000}
                  rows={4}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="Share your experience with this provider"
                />
                <div className="provider-review-photo-upload">
                  <label htmlFor="provider-review-photos">
                    Add photos to your comment <span>({reviewImages.length}/{maxReviewImages})</span>
                  </label>
                  <small>PNG, JPEG, or WebP; up to 2 MB per photo and 8 MB total.</small>
                  <input
                    id="provider-review-photos"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    disabled={reviewImages.length >= maxReviewImages || saving}
                    onChange={(event) => {
                      void addReviewImages(event.target.files);
                      event.target.value = "";
                    }}
                  />
                  <div className="provider-review-image-previews">
                    {reviewImages.map((image, index) => (
                      <figure key={`${image.file_name}-${index}`}>
                        <img src={image.image_data} alt={`Review preview: ${image.file_name}`} />
                        <figcaption>{image.file_name}</figcaption>
                        <button
                          type="button"
                          aria-label={`Remove ${image.file_name}`}
                          onClick={() => setReviewImages((current) => current.filter((_, currentIndex) => currentIndex !== index))}
                        >
                          Remove
                        </button>
                      </figure>
                    ))}
                  </div>
                </div>
                <button
                  className="primary provider-review-submit"
                  type="submit"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Submit rating"}
                </button>
                {message && <p role="status">{message}</p>}
                {error && (
                  <p role="alert" className="error">
                    {error}
                  </p>
                )}
              </form>
            )}
          </>
        ) : user ? (
          <p>Only customer accounts can rate service providers.</p>
        ) : (
          <div className="card">
            <p>Log in as a customer to leave a rating and comment.</p>
            <button className="primary" onClick={onLogin}>
              Login
            </button>
          </div>
        )}
      </section>
    </main>
  );
}

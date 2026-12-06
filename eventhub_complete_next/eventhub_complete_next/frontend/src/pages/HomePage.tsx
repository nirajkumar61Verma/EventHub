import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import CameraAltOutlinedIcon from "@mui/icons-material/CameraAltOutlined";
import CelebrationOutlinedIcon from "@mui/icons-material/CelebrationOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import MusicNoteOutlinedIcon from "@mui/icons-material/MusicNoteOutlined";
import PersonOutlineOutlinedIcon from "@mui/icons-material/PersonOutlineOutlined";
import RestaurantOutlinedIcon from "@mui/icons-material/RestaurantOutlined";
import StorefrontOutlinedIcon from "@mui/icons-material/StorefrontOutlined";
import TvOutlinedIcon from "@mui/icons-material/TvOutlined";
import TravelExploreOutlinedIcon from "@mui/icons-material/TravelExploreOutlined";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import { eventCategories } from "../eventCategories";
import { api } from "../api/client";
import CelebrationImageStrip from "../components/CelebrationImageStrip";
import { useEffect, useState } from "react";

type HomePageProps = {
  onSignup: (role: "CUSTOMER" | "PROVIDER") => void;
  onStartPlanning: (eventType: string) => void;
  onLogin: () => void;
  onBrowse: () => void;
  onHelp: () => void;
  onAbout: () => void;
  onChangeLocation: () => void;
  user: { role?: string } | null;
  selectedPincode: string;
  selectedCity: string;
};

const services = [
  { label: "Photography", icon: <CameraAltOutlinedIcon /> },
  { label: "Catering", icon: <RestaurantOutlinedIcon /> },
  { label: "Venue & staging", icon: <StorefrontOutlinedIcon /> },
  { label: "AV & event tech", icon: <TvOutlinedIcon /> },
  { label: "Decoration", icon: <CelebrationOutlinedIcon /> },
  { label: "Music & entertainment", icon: <MusicNoteOutlinedIcon /> },
  { label: "More event services", icon: <TravelExploreOutlinedIcon /> },
];

const steps = [
  {
    number: "01",
    title: "Search and compare",
    description:
      "Find providers by service and location. Compare experience, customer reviews, and starting prices.",
  },
  {
    number: "02",
    title: "Build your shortlist",
    description:
      "Save promising providers and keep your notes together while you decide.",
  },
  {
    number: "03",
    title: "Discuss and compare quotes",
    description:
      "Share your event needs, review provider responses, and discuss quote details in one place.",
  },
  {
    number: "04",
    title: "Confirm and manage",
    description:
      "Track event and provider response statuses from your planner, then confirm final terms directly with your provider.",
  },
];

export default function HomePage({
  onSignup,
  onStartPlanning,
  onLogin,
  onBrowse,
  onHelp,
  onAbout,
  onChangeLocation,
  user,
  selectedPincode,
  selectedCity,
}: HomePageProps) {
  const [eventTypeDialogOpen, setEventTypeDialogOpen] = useState(false);
  const [eventSearch, setEventSearch] = useState("");
  const [showAllEvents, setShowAllEvents] = useState(false);
  const [availableProviderCount, setAvailableProviderCount] = useState<number | null>(null);
  const [availabilityError, setAvailabilityError] = useState("");
  const isCustomer = ["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role ?? "");
  const isProvider = ["PROVIDER", "CUSTOMER_PROVIDER"].includes(user?.role ?? "");
  const popularEvents = ["Office party", "Conference", "Team building", "Wedding", "Birthday"];
  const normalizedEventSearch = eventSearch.trim().toLowerCase();
  const matchingEventCategories = Object.entries(eventCategories)
    .filter(([category]) => category !== "Other")
    .map(([category, eventTypes]) => ({
      category,
      eventTypes: eventTypes.filter((eventType) =>
        eventType.toLowerCase().includes(normalizedEventSearch),
      ),
    }))
    .filter(({ eventTypes }) => eventTypes.length > 0);

  useEffect(() => {
    let active = true;
    setAvailableProviderCount(null);
    setAvailabilityError("");
    if (!selectedPincode && !selectedCity) {
      return () => {
        active = false;
      };
    }
    const location = new URLSearchParams();
    if (selectedCity) location.set("city", selectedCity);
    if (selectedPincode) location.set("pincode", selectedPincode);
    api(`/providers?${location.toString()}`)
      .then((providers: any[]) => {
        if (active) {
          setAvailableProviderCount(providers.length);
        }
      })
      .catch((cause: any) => {
        if (active) {
          setAvailabilityError(
            cause.message || "Unable to check service availability for this PIN code.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [selectedCity, selectedPincode]);

  function startPlanning(eventType: string) {
    setEventTypeDialogOpen(false);
    setEventSearch("");
    setShowAllEvents(false);
    onStartPlanning(eventType);
  }

  return (
    <Box className="home-page">
      <Box component="header" className="home-intro">
        <Box className="home-intro-copy">
          <Typography className="home-eyebrow">EVENTS, MADE EASIER</Typography>
          <Typography variant="h1" className="home-title">
            Bring people together. <span>We’ll help plan the rest.</span>
          </Typography>
          <Typography color="text.secondary" className="home-intro-description">
            From office parties, conferences, and team events to weddings,
            birthdays, and community gatherings, find the services and people
            that make it happen.
          </Typography>
          <Stack className="home-intro-actions" direction={{ xs: "column", sm: "row" }} spacing={1.25}>
            <Button variant="contained" color="secondary" onClick={() => setEventTypeDialogOpen(true)}>
              Plan an event
            </Button>
            <Button variant="outlined" onClick={onBrowse}>
              Explore event services
            </Button>
          </Stack>
          <div className="home-event-type-chips" aria-label="Popular event types">
            {["Office party", "Conference", "Team building", "Wedding", "Birthday", "Community event"].map((eventType) => (
              <Chip
                key={eventType}
                label={eventType}
                clickable
                onClick={() => onStartPlanning(eventType)}
              />
            ))}
          </div>
        </Box>
        <div className="home-intro-art" aria-hidden="true">
          <div className="home-intro-orbit" />
          <div className="home-intro-event-card">
            <EventAvailableOutlinedIcon />
            <span>MAKE IT HAPPEN</span>
            <strong>People. Places. Moments.</strong>
          </div>
          <span className="home-intro-art-tag home-intro-art-tag-one">TEAM EVENTS</span>
          <span className="home-intro-art-tag home-intro-art-tag-two">PERSONAL EVENTS</span>
          <span className="home-intro-art-tag home-intro-art-tag-three">COMMUNITY</span>
        </div>
      </Box>

      <CelebrationImageStrip />

      <Box id="home-discovery" className="home-discovery-layout">
        <Paper className="home-planner-banner" elevation={0}>
          <EventAvailableOutlinedIcon color="primary" fontSize="large" />
          <Box sx={{ flex: 1 }}>
            <Typography variant="h5" component="h2" sx={{ fontWeight: 700 }}>
              Planning an office party, conference, wedding, or birthday?
            </Typography>
            <Typography color="text.secondary">
              Keep event details, provider replies, your shortlist, and notes
              together in one place.
            </Typography>
          </Box>
          <Button variant="contained" onClick={() => setEventTypeDialogOpen(true)}>
            Get started
          </Button>
        </Paper>

        <Box component="section" className="home-section">
          <Box className="home-section-heading">
            <Box>
              <Typography className="home-eyebrow">FIND YOUR EVENT TEAM</Typography>
              <Typography variant="h4" component="h2" sx={{ fontWeight: 700 }}>
                Services for every kind of event
              </Typography>
            </Box>
            <Button endIcon={<TravelExploreOutlinedIcon />} onClick={onBrowse}>
              Browse all
            </Button>
          </Box>
          <Box className="home-service-grid">
            {services.map((service) => (
              <Paper
                key={service.label}
                component="button"
                type="button"
                className="home-service-card"
                elevation={0}
                onClick={onBrowse}
              >
                <span className="home-service-icon">{service.icon}</span>
                <Typography component="span" sx={{ fontWeight: 650 }}>
                  {service.label}
                </Typography>
              </Paper>
            ))}
          </Box>
        </Box>
      </Box>

      <Box component="section" className="home-section">
        <Box className="home-section-heading">
          <Box>
            <Typography className="home-eyebrow">YOUR EVENT, ALL IN ONE PLANNER</Typography>
            <Typography variant="h4" component="h2" sx={{ fontWeight: 700 }}>
              From first idea to event day, in one place
            </Typography>
            <Typography color="text.secondary">
              Bring your event details, service providers, quotes, and conversations together as your plans take shape.
            </Typography>
          </Box>
        </Box>
        <Box className="home-steps-grid">
          {steps.map((step) => (
            <Paper key={step.number} className="home-step-card" elevation={0}>
              <Typography className="home-step-number">{step.number}</Typography>
              <Typography variant="h6" component="h3" sx={{ fontWeight: 700 }}>
                {step.title}
              </Typography>
              <Typography color="text.secondary">{step.description}</Typography>
            </Paper>
          ))}
        </Box>
      </Box>

      <Box component="section" className="home-roles-grid" aria-label="Choose how to use EventHub">
        <Paper className="home-role-card" elevation={0}>
          <span className="home-role-icon"><EventAvailableOutlinedIcon /></span>
          <Typography variant="h5" component="h2" sx={{ fontWeight: 700 }}>
            I’m planning an event
          </Typography>
          <Typography color="text.secondary">
            Find photographers, caterers, decorators, and other event services.
            Save favorites and keep your event plans and provider conversations
            together.
          </Typography>
          <Button
            variant="contained"
            onClick={() => onSignup("CUSTOMER")}
          >
            {isCustomer
              ? "Plan an event"
              : user
                ? "Browse providers"
                : "Sign up as a customer"}
          </Button>
        </Paper>

        <Paper className="home-role-card home-role-provider-card" elevation={0}>
          <span className="home-role-icon"><StorefrontOutlinedIcon /></span>
          <Typography variant="h5" component="h2" sx={{ fontWeight: 700 }}>
            I provide event services
          </Typography>
          <Typography color="text.secondary">
            Create a business profile, show customers what you offer, and manage
            enquiries from people planning their events.
          </Typography>
          <Button
            variant="outlined"
            onClick={() => onSignup("PROVIDER")}
          >
            {isProvider
              ? "Open provider dashboard"
              : user?.role === "CUSTOMER"
                ? "Become a service provider"
                : "Sign up as a service provider"}
          </Button>
        </Paper>
      </Box>

      {/* <Box className="home-login-prompt">
        <PersonOutlineOutlinedIcon aria-hidden="true" />
        <Typography color="text.secondary">
          Already have an account? Sign in to continue as a customer or service provider.
        </Typography>
        <Button onClick={onLogin}>Sign in</Button>
      </Box> */}

      <Paper className="home-transparency-note" elevation={0}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          A note about listings and bookings
        </Typography>
        <Typography color="text.secondary">
          Some listings are synthetic demo profiles for testing and may be
          marked pending verification. An EventHub verification status reflects
          a platform review; it is not a guarantee of service quality. EventHub
          does not process payments in this version. Confirm availability,
          written terms, cancellation arrangements, and payment directly with a
          provider before committing.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
          <Button onClick={onAbout}>Learn about EventHub</Button>
          <Button onClick={onHelp}>Visit Help</Button>
        </Stack>
      </Paper>
      <Dialog
        open={eventTypeDialogOpen}
        onClose={() => {
          setEventTypeDialogOpen(false);
          setEventSearch("");
          setShowAllEvents(false);
        }}
        fullWidth
        maxWidth="md"
        aria-labelledby="home-event-type-title"
      >
        <DialogTitle id="home-event-type-title">Find services for your event</DialogTitle>
        <DialogContent dividers>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            Search for an event to see services and professionals that fit your occasion.
          </Typography>
          <Stack spacing={2.5}>
            <Box className="home-event-location">
              <Box className="home-event-location-summary">
                <LocationOnOutlinedIcon aria-hidden="true" />
                <Box>
                  <Typography variant="caption" color="text.secondary">SERVICES NEAR</Typography>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {selectedCity || "Choose your location"}
                    {selectedPincode ? ` · PIN ${selectedPincode}` : ""}
                  </Typography>
                </Box>
              </Box>
              <Button onClick={onChangeLocation}>
                {selectedPincode ? "Change location" : "Set location"}
              </Button>
            </Box>
            <TextField
              fullWidth
              label="Search events"
              placeholder="Try office party, conference, wedding, or birthday"
              value={eventSearch}
              onChange={(event) => {
                setEventSearch(event.target.value);
                setShowAllEvents(false);
              }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchOutlinedIcon />
                    </InputAdornment>
                  ),
                },
              }}
            />
            {normalizedEventSearch ? (
              <Box className="home-event-search-results">
                {matchingEventCategories.map(({ category, eventTypes }) => (
                  <Box key={category}>
                    <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>
                      {category}
                    </Typography>
                    <Box className="home-event-type-grid">
                      {eventTypes.map((eventType) => (
                        <Button
                          key={eventType}
                          variant="outlined"
                          onClick={() => startPlanning(eventType)}
                        >
                          {eventType}
                        </Button>
                      ))}
                    </Box>
                  </Box>
                ))}
                {matchingEventCategories.length === 0 && (
                  <Typography color="text.secondary">
                    No exact match yet. Choose Other to describe your event.
                  </Typography>
                )}
                <Button
                  className="home-event-other-option"
                  variant="outlined"
                  onClick={() => startPlanning("Other")}
                >
                  Other
                  <Typography component="span" variant="caption">
                    Can’t find your event? Describe it instead.
                  </Typography>
                </Button>
              </Box>
            ) : showAllEvents ? (
              <Stack spacing={2}>
                {Object.entries(eventCategories).map(([category, eventTypes]) => (
                  <Box key={category}>
                    <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>
                      {category}
                    </Typography>
                    <Box className="home-event-type-grid">
                      {eventTypes.map((eventType) => (
                        <Button
                          key={eventType}
                          variant="outlined"
                          onClick={() => startPlanning(eventType)}
                        >
                          {eventType}
                        </Button>
                      ))}
                    </Box>
                  </Box>
                ))}
              </Stack>
            ) : (
              <Box className="home-popular-events">
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  Popular events
                </Typography>
                <Box className="home-event-type-grid">
                  {popularEvents.map((eventType) => (
                    <Button
                      key={eventType}
                      variant="outlined"
                      onClick={() => startPlanning(eventType)}
                    >
                      {eventType}
                    </Button>
                  ))}
                </Box>
                <Button onClick={() => setShowAllEvents(true)}>
                  More event types
                </Button>
              </Box>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEventTypeDialogOpen(false)}>Cancel</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

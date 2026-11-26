import { Box, Button, Paper, Stack, Typography } from "@mui/material";
import CameraAltOutlinedIcon from "@mui/icons-material/CameraAltOutlined";
import CelebrationOutlinedIcon from "@mui/icons-material/CelebrationOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import MusicNoteOutlinedIcon from "@mui/icons-material/MusicNoteOutlined";
import PersonOutlineOutlinedIcon from "@mui/icons-material/PersonOutlineOutlined";
import RestaurantOutlinedIcon from "@mui/icons-material/RestaurantOutlined";
import SpaOutlinedIcon from "@mui/icons-material/SpaOutlined";
import StorefrontOutlinedIcon from "@mui/icons-material/StorefrontOutlined";
import TravelExploreOutlinedIcon from "@mui/icons-material/TravelExploreOutlined";

type HomePageProps = {
  onSignup: (role: "CUSTOMER" | "PROVIDER") => void;
  onLogin: () => void;
  onBrowse: () => void;
  onHelp: () => void;
  onAbout: () => void;
  user: { role?: string } | null;
};

const services = [
  { label: "Photography", icon: <CameraAltOutlinedIcon /> },
  { label: "Catering", icon: <RestaurantOutlinedIcon /> },
  { label: "Decoration", icon: <CelebrationOutlinedIcon /> },
  { label: "Music & DJ", icon: <MusicNoteOutlinedIcon /> },
  { label: "Makeup", icon: <SpaOutlinedIcon /> },
  { label: "More event services", icon: <TravelExploreOutlinedIcon /> },
];

const steps = [
  {
    number: "01",
    title: "Explore providers",
    description:
      "Discover event professionals and review their profiles, experience, and services.",
  },
  {
    number: "02",
    title: "Share your event brief",
    description:
      "Tell providers your event date, location, guest count, and service needs.",
  },
  {
    number: "03",
    title: "Compare and decide",
    description:
      "Track replies, save providers to your shortlist, and keep planning notes together.",
  },
];

export default function HomePage({
  onSignup,
  onLogin,
  onBrowse,
  onHelp,
  onAbout,
  user,
}: HomePageProps) {
  const isCustomer = ["CUSTOMER", "CUSTOMER_PROVIDER"].includes(user?.role ?? "");
  const isProvider = ["PROVIDER", "CUSTOMER_PROVIDER"].includes(user?.role ?? "");

  return (
    <Box className="home-page">
      <Box component="header" className="home-intro">
        <Typography className="home-eyebrow">WELCOME TO EVENTHUB</Typography>
        <Typography variant="h1" className="home-title">
          Your event, <span>your people.</span>
        </Typography>
        <Typography color="text.secondary" className="home-intro-description">
          EventHub brings people planning celebrations together with the local
          professionals who make them special. Join as a customer to plan an
          event, or as a service provider to showcase your business and connect
          with customers.
        </Typography>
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

      <Box className="home-login-prompt">
        <PersonOutlineOutlinedIcon aria-hidden="true" />
        <Typography color="text.secondary">
          Already have an account? Sign in to continue as a customer or service provider.
        </Typography>
        <Button onClick={onLogin}>Sign in</Button>
      </Box>

      <Box component="section" className="home-section">
        <Box className="home-section-heading">
          <Box>
            <Typography className="home-eyebrow">FIND YOUR EVENT TEAM</Typography>
            <Typography variant="h4" component="h2" sx={{ fontWeight: 700 }}>
              Services for every celebration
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

      <Box component="section" className="home-section">
        <Box className="home-section-heading">
          <Box>
            <Typography className="home-eyebrow">A SIMPLE WAY TO GET STARTED</Typography>
            <Typography variant="h4" component="h2" sx={{ fontWeight: 700 }}>
              From idea to event plan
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

      <Paper className="home-planner-banner" elevation={0}>
        <EventAvailableOutlinedIcon color="primary" fontSize="large" />
        <Box sx={{ flex: 1 }}>
          <Typography variant="h5" component="h2" sx={{ fontWeight: 700 }}>
            Planning a wedding, birthday, or special gathering?
          </Typography>
          <Typography color="text.secondary">
            Keep event details, provider replies, your shortlist, and notes
            together in one place.
          </Typography>
        </Box>
        <Button variant="contained" onClick={() => onSignup("CUSTOMER")}>
          Get started
        </Button>
      </Paper>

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
    </Box>
  );
}

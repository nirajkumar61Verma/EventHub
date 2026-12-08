import { useState, type FormEvent } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Divider,
  FormControl,
  FormControlLabel,
  FormHelperText,
  IconButton,
  InputLabel,
  InputAdornment,
  ListSubheader,
  ListItemText,
  MenuItem,
  Radio,
  RadioGroup,
  Select,
  Stack,
  TextField,
  Typography,
  type SelectChangeEvent,
} from "@mui/material";
import {
  ArrowForwardRounded,
  BusinessRounded,
  EmailOutlined,
  LockOutlined,
  PersonOutlineRounded,
  PhoneIphoneRounded,
  WorkOutlineRounded,
  Visibility,
  VisibilityOff,
} from "@mui/icons-material";
import { indiaLocations, indianStates } from "../indiaLocations";
import { comfortableLanguages } from "../contactPreferences";
import { otherServiceCategory, serviceCategories } from "../serviceCategories";
import ServiceAreaEditor, {
  type ServiceArea,
} from "../components/ServiceAreaEditor";
import GoogleSignInButton from "../components/GoogleSignInButton";
import PlatformTermsDialog, {
  PLATFORM_TERMS_VERSION,
} from "../components/PlatformTermsDialog";

export type SignupValues = {
  full_name: string;
  email: string;
  phone: string;
  alternate_contact_phone: string;
  preferred_contact_method: string;
  preferred_languages: string[];
  password: string;
  role: "CUSTOMER" | "PROVIDER";
  business_name: string;
  business_title: string;
  logo_data: string;
  instagram_url: string;
  facebook_url: string;
  youtube_url: string;
  linkedin_url: string;
  website_url: string;
  provider_type: string;
  description: string;
  state: string;
  city: string;
  service_radius: number;
  service_pincodes: string[];
  service_areas: ServiceArea[];
  years_experience: number;
  referral_source: string;
  referral_code: string;
  terms_accepted: boolean;
  terms_version: string;
};

type SignupPageProps = {
  initialRole?: SignupValues["role"];
  onSignup: (values: SignupValues) => Promise<void>;
  onGoogleLogin: (credential: string, termsAccepted: boolean) => Promise<void>;
  onLogin: () => void;
};

const initialValues: SignupValues = {
  full_name: "",
  email: "",
  phone: "",
  alternate_contact_phone: "",
  preferred_contact_method: "Call",
  preferred_languages: [],
  password: "",
  role: "CUSTOMER",
  business_name: "",
  business_title: "",
  logo_data: "",
  instagram_url: "",
  facebook_url: "",
  youtube_url: "",
  linkedin_url: "",
  website_url: "",
  provider_type: "",
  description: "",
  state: "",
  city: "",
  service_radius: 25,
  service_pincodes: [],
  service_areas: [],
  years_experience: 1,
  referral_source: "",
  referral_code: "",
  terms_accepted: false,
  terms_version: "",
};

const referralSources = [
  "Service provider",
  "Customer referral",
  "Social media",
  "Search engine",
  "EventHub website",
  "Friend or family",
  "Other",
];

const fieldSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: 2,
    backgroundColor: "#fff",
  },
};

export default function SignupPage({
  initialRole = "CUSTOMER",
  onSignup,
  onGoogleLogin,
  onLogin,
}: SignupPageProps) {
  const [values, setValues] = useState<SignupValues>(() => ({
    ...initialValues,
    role: initialRole,
    referral_code: new URLSearchParams(window.location.search)
      .get("ref")
      ?.trim()
      .toUpperCase() || "",
  }));
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const isProvider = values.role === "PROVIDER";
  const cities = values.state ? indiaLocations[values.state] ?? [] : [];

  function update<K extends keyof SignupValues>(
    key: K,
    value: SignupValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function uploadLogo(file?: File) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Choose a PNG, JPEG, or WebP logo image.");
      return;
    }
    if (file.size > 512 * 1024) {
      setError("Logo image must be 512 KB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setError("");
        update("logo_data", reader.result);
      } else {
        setError("Unable to read the selected logo image.");
      }
    };
    reader.onerror = () => setError("Unable to read the selected logo image.");
    reader.readAsDataURL(file);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (values.password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!termsAccepted) {
      setError("Review and accept the Terms and Platform Disclaimer to create an account.");
      return;
    }
    if (isProvider && !values.service_areas.some((area) => area.enabled)) {
      setError("Add at least one active service location.");
      return;
    }

    setSubmitting(true);
    try {
      await onSignup({
        ...values,
        terms_accepted: true,
        terms_version: PLATFORM_TERMS_VERSION,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create your account.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitGoogleCredential(credential: string) {
    setError("");
    setGoogleLoading(true);
    try {
      await onGoogleLogin(credential, termsAccepted);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to sign up with Google.",
      );
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <Box
      sx={{
        minHeight: "calc(100vh - 72px)",
        px: { xs: 2, sm: 3 },
        py: { xs: 3, md: 6 },
        background:
          "radial-gradient(circle at 8% 8%, #e1f1f0 0, transparent 34%), #f4f6f7",
      }}
    >
      <Box
        sx={{
          width: "min(1080px, 100%)",
          mx: "auto",
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "0.78fr 1.22fr" },
          overflow: "hidden",
          borderRadius: { xs: 3, md: 5 },
          boxShadow: "0 24px 80px rgba(45, 39, 29, 0.12)",
          bgcolor: "#fff",
        }}
      >
        <Box
          sx={{
            display: { xs: "none", md: "flex" },
            flexDirection: "column",
            justifyContent: "space-between",
            p: 5,
            color: "#fff",
            background:
              "radial-gradient(circle at 85% 12%, #286c78, transparent 50%), linear-gradient(155deg, #142c40, #1c4154)",
          }}
        >
          <Box>
            <Typography
              variant="h4"
              sx={{ fontFamily: "Georgia, serif", fontWeight: 700, mb: 1 }}
            >
              EventHub
            </Typography>
            <Typography
              variant="overline"
              sx={{ color: "#91d5ce", letterSpacing: 2.5 }}
            >
              MAKE IT A DAY TO REMEMBER
            </Typography>
          </Box>
          <Box>
            <Typography
              variant="h3"
              sx={{
                fontFamily: "Georgia, serif",
                fontWeight: 600,
                lineHeight: 1.08,
                mb: 2,
              }}
            >
              Great events start with great people.
            </Typography>
            <Typography sx={{ color: "rgba(255,255,255,.72)", lineHeight: 1.8 }}>
              Discover independent event professionals or bring your service
              to a community looking for event support. Review provider details
              and agree directly before booking.
            </Typography>
          </Box>
          <Typography variant="body2" sx={{ color: "rgba(255,255,255,.58)" }}>
            Your next memorable moment starts here.
          </Typography>
        </Box>

        <Box sx={{ p: { xs: 2.5, sm: 4, md: 5 } }}>
          <Stack spacing={0.7} sx={{ mb: 3 }}>
            <Typography
              variant="overline"
              sx={{ color: "#137c82", letterSpacing: 2, fontWeight: 700 }}
            >
              JOIN EVENTHUB
            </Typography>
            <Typography
              variant="h4"
              sx={{
                fontFamily: "Georgia, serif",
                fontWeight: 700,
                color: "#172d3d",
              }}
            >
              Create your account
            </Typography>
            <Typography color="text.secondary">
              {isProvider
                ? "Create your provider account and share clear business details with event planners."
                : "Sign up as a customer or event service provider."}
            </Typography>
          </Stack>

          <Box component="form" onSubmit={submit}>
            <Stack spacing={2.1}>
              {!isProvider ? (
                <>
                  <Divider>or sign up with Google</Divider>
                  <GoogleSignInButton onCredential={submitGoogleCredential} />
                  {googleLoading && (
                    <Typography role="status" align="center" color="text.secondary">
                      Signing in with Google...
                    </Typography>
                  )}
                  <FormHelperText sx={{ textAlign: "center", mx: 0 }}>
                    Google creates a customer account. Existing accounts with
                    this Google email will be signed in.
                  </FormHelperText>
                </>
              ) : (
                <Alert severity="info" sx={{ alignItems: "flex-start" }}>
                  <strong>For event service providers</strong>
                  <br />
                  Add a reliable phone number so EventHub can contact you.
                  Clients will use your business name, service, description,
                  and service locations to understand what you offer. New
                  provider profiles are reviewed before appearing in search.
                </Alert>
              )}
              {error && <Alert severity="error">{error}</Alert>}
              <FormControl>
                <Typography variant="subtitle2" sx={{ mb: 0.7, fontWeight: 700 }}>
                  I want to join as
                </Typography>
                <RadioGroup
                  row
                  value={values.role}
                  onChange={(event) =>
                    update("role", event.target.value as SignupValues["role"])
                  }
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 1,
                  }}
                >
                  {[
                    { value: "CUSTOMER", label: "Customer" },
                    { value: "PROVIDER", label: "Service provider" },
                  ].map((option) => (
                    <FormControlLabel
                      key={option.value}
                      value={option.value}
                      control={<Radio size="small" />}
                      label={option.label}
                      sx={{
                        m: 0,
                        px: 1.2,
                        py: 0.5,
                        border: "1px solid",
                        borderColor:
                          values.role === option.value ? "#137c82" : "#dfe6ea",
                        borderRadius: 2,
                        bgcolor:
                          values.role === option.value ? "#e8f4f2" : "#fff",
                        "& .MuiFormControlLabel-label": {
                          fontSize: 14,
                          fontWeight: 600,
                        },
                      }}
                    />
                  ))}
                </RadioGroup>
              </FormControl>

              <TextField
                label="Full name"
                autoComplete="name"
                required
                fullWidth
                value={values.full_name}
                onChange={(event) => update("full_name", event.target.value)}
                sx={fieldSx}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <PersonOutlineRounded fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                  gap: 2,
                }}
              >
                <TextField
                  label="Email address (optional)"
                  type="email"
                  autoComplete="email"
                  fullWidth
                  value={values.email}
                  onChange={(event) => update("email", event.target.value)}
                  helperText="Optional. You can sign in with your mobile number instead."
                  sx={fieldSx}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <EmailOutlined fontSize="small" />
                        </InputAdornment>
                      ),
                    },
                  }}
                />
                <TextField
                  label="Primary mobile number"
                  type="tel"
                  autoComplete="tel"
                  required
                  fullWidth
                  value={values.phone}
                  onChange={(event) => update("phone", event.target.value)}
                  sx={fieldSx}
                  slotProps={{
                    htmlInput: { minLength: 7, maxLength: 30 },
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <PhoneIphoneRounded fontSize="small" />
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </Box>
              <TextField
                label="Alternative contact mobile number (optional)"
                type="tel"
                autoComplete="tel"
                fullWidth
                value={values.alternate_contact_phone}
                onChange={(event) => update("alternate_contact_phone", event.target.value)}
                helperText="Your primary number is used to sign in. For providers, this alternative number is shown to customers on your public profile."
                sx={fieldSx}
                slotProps={{
                  htmlInput: { maxLength: 30 },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <PhoneIphoneRounded fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
              {!isProvider && (
                <>
                  <TextField
                    select
                    label="Preferred way to contact you"
                    fullWidth
                    value={values.preferred_contact_method}
                    onChange={(event) => update("preferred_contact_method", event.target.value)}
                    helperText="Phone call is selected by default; you can change this now or later in your profile."
                    sx={fieldSx}
                  >
                    <MenuItem value="">No preference</MenuItem>
                    <MenuItem value="Call">Phone call</MenuItem>
                    <MenuItem value="WhatsApp">WhatsApp</MenuItem>
                  </TextField>
                  <FormControl fullWidth sx={fieldSx}>
                    <InputLabel id="signup-languages-label">Languages you are comfortable with (optional)</InputLabel>
                    <Select
                      labelId="signup-languages-label"
                      multiple
                      open={languageMenuOpen}
                      onOpen={() => setLanguageMenuOpen(true)}
                      onClose={() => setLanguageMenuOpen(false)}
                      value={values.preferred_languages}
                      label="Languages you are comfortable with (optional)"
                      onChange={(event: SelectChangeEvent<string[]>) => {
                        const selected = event.target.value;
                        update("preferred_languages", typeof selected === "string" ? selected.split(",") : selected);
                      }}
                      renderValue={(selected) => selected.join(", ")}
                    >
                      {comfortableLanguages.map((language) => (
                        <MenuItem key={language} value={language}>
                          <Checkbox checked={values.preferred_languages.includes(language)} />
                          <ListItemText primary={language} />
                        </MenuItem>
                      ))}
                      {values.preferred_languages.length > 0 && (
                        <ListSubheader
                          disableSticky
                          component="div"
                          sx={{
                            display: "flex",
                            justifyContent: "flex-end",
                            borderTop: 1,
                            borderColor: "divider",
                            bgcolor: "background.paper",
                          }}
                        >
                          <Button
                            size="small"
                            onClick={(event) => {
                              event.stopPropagation();
                              setLanguageMenuOpen(false);
                            }}
                          >
                            Done
                          </Button>
                        </ListSubheader>
                      )}
                    </Select>
                    <FormHelperText>
                      Shared only with providers you contact about an event; you can edit this later.
                    </FormHelperText>
                  </FormControl>
                </>
              )}
              <TextField
                label="Password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                fullWidth
                value={values.password}
                onChange={(event) => update("password", event.target.value)}
                helperText="Use at least 6 characters."
                sx={fieldSx}
                slotProps={{
                  htmlInput: { minLength: 6 },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockOutlined fontSize="small" />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          onClick={() => setShowPassword((visible) => !visible)}
                          onMouseDown={(event) => event.preventDefault()}
                          edge="end"
                        >
                          {showPassword ? <VisibilityOff /> : <Visibility />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <TextField
                label="Confirm password"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                fullWidth
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                error={confirmPassword.length > 0 && values.password !== confirmPassword}
                helperText={
                  confirmPassword.length > 0 && values.password !== confirmPassword
                    ? "Passwords do not match."
                    : "Re-enter your password to confirm."
                }
                sx={fieldSx}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockOutlined fontSize="small" />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          aria-label={
                            showConfirmPassword
                              ? "Hide confirm password"
                              : "Show confirm password"
                          }
                          onClick={() =>
                            setShowConfirmPassword((visible) => !visible)
                          }
                          onMouseDown={(event) => event.preventDefault()}
                          edge="end"
                        >
                          {showConfirmPassword ? <VisibilityOff /> : <Visibility />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                  gap: 2,
                }}
              >
                <TextField
                  select
                  label="State / Union Territory"
                  required
                  fullWidth
                  value={values.state}
                  onChange={(event) => {
                    update("state", event.target.value);
                    update("city", "");
                  }}
                  sx={fieldSx}
                >
                  {indianStates.map((state) => (
                    <MenuItem key={state} value={state}>
                      {state}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  label="City"
                  required
                  fullWidth
                  disabled={!values.state}
                  value={values.city}
                  onChange={(event) => update("city", event.target.value)}
                  helperText={
                    values.state
                      ? "Select your city."
                      : "Choose a state or Union Territory first."
                  }
                  sx={fieldSx}
                >
                  {cities.map((city) => (
                    <MenuItem key={city} value={city}>
                      {city}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
              <Divider>
                <Typography variant="caption" sx={{ color: "text.secondary", px: 1 }}>
                  HELP US GROW
                </Typography>
              </Divider>
              <TextField
                select
                label="How did you hear about EventHub?"
                fullWidth
                value={values.referral_source}
                onChange={(event) => update("referral_source", event.target.value)}
                helperText="Optional — this helps us understand how people find EventHub."
                sx={fieldSx}
              >
                <MenuItem value="">Select an answer (optional)</MenuItem>
                {referralSources.map((source) => (
                  <MenuItem key={source} value={source}>
                    {source}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Referral code (optional)"
                fullWidth
                value={values.referral_code}
                onChange={(event) =>
                  update("referral_code", event.target.value.toUpperCase())
                }
                helperText="Enter a code shared by an EventHub customer or service provider."
                slotProps={{ htmlInput: { maxLength: 20, autoCapitalize: "characters" } }}
                sx={fieldSx}
              />

              {isProvider && (
                <>
                  <Divider>
                    <Typography
                      variant="caption"
                      sx={{ color: "text.secondary", px: 1 }}
                    >
                      PROVIDER PROFILE
                    </Typography>
                  </Divider>
                  <TextField
                    label="Business name"
                    required
                    fullWidth
                    value={values.business_name}
                    onChange={(event) =>
                      update("business_name", event.target.value)
                    }
                    sx={fieldSx}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <InputAdornment position="start">
                            <BusinessRounded fontSize="small" />
                          </InputAdornment>
                        ),
                      },
                    }}
                  />
                  <TextField
                    label="Business title or tagline"
                    fullWidth
                    value={values.business_title}
                    onChange={(event) => update("business_title", event.target.value)}
                    helperText="A short headline shown on your public provider profile."
                    sx={fieldSx}
                  />
                  <Box>
                    <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>Business logo</Typography>
                    <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
                      {values.logo_data && <Box component="img" src={values.logo_data} alt="Business logo preview" sx={{ width: 72, height: 72, objectFit: "cover", borderRadius: 2, border: "1px solid #dfe6ea" }} />}
                      <Button component="label" variant="outlined" sx={{ borderRadius: 2, textTransform: "none" }}>
                        {values.logo_data ? "Change logo" : "Upload logo"}
                        <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { void uploadLogo(event.target.files?.[0]); event.target.value = ""; }} />
                      </Button>
                      {values.logo_data && <Button type="button" onClick={() => update("logo_data", "")} sx={{ textTransform: "none" }}>Remove</Button>}
                    </Stack>
                    <FormHelperText>PNG, JPEG, or WebP; maximum 512 KB.</FormHelperText>
                  </Box>
                  <Divider>
                    <Typography variant="caption" sx={{ color: "text.secondary", px: 1 }}>SOCIAL LINKS</Typography>
                  </Divider>
                  <TextField label="Instagram URL" type="url" fullWidth value={values.instagram_url} onChange={(event) => update("instagram_url", event.target.value)} placeholder="https://instagram.com/yourbusiness" sx={fieldSx} />
                  <TextField label="Facebook URL" type="url" fullWidth value={values.facebook_url} onChange={(event) => update("facebook_url", event.target.value)} placeholder="https://facebook.com/yourbusiness" sx={fieldSx} />
                  <TextField label="YouTube URL" type="url" fullWidth value={values.youtube_url} onChange={(event) => update("youtube_url", event.target.value)} placeholder="https://youtube.com/@yourbusiness" sx={fieldSx} />
                  <TextField label="LinkedIn URL" type="url" fullWidth value={values.linkedin_url} onChange={(event) => update("linkedin_url", event.target.value)} placeholder="https://linkedin.com/company/yourbusiness" sx={fieldSx} />
                  <TextField label="Website URL" type="url" fullWidth value={values.website_url} onChange={(event) => update("website_url", event.target.value)} placeholder="https://yourbusiness.com" sx={fieldSx} />
                  <TextField
                    select
                    label="Primary service you provide"
                    required
                    fullWidth
                    value={serviceCategories.some((service) => service === values.provider_type) ? values.provider_type : values.provider_type ? otherServiceCategory : ""}
                    onChange={(event) => update("provider_type", event.target.value)}
                    helperText="Choose the service customers should use to find your profile."
                    sx={fieldSx}
                  >
                    <MenuItem value="">Select a service</MenuItem>
                    {serviceCategories.map((service) => (
                      <MenuItem key={service} value={service}>{service}</MenuItem>
                    ))}
                    <MenuItem value={otherServiceCategory}>{otherServiceCategory}</MenuItem>
                  </TextField>
                  {values.role === "PROVIDER" && values.provider_type && !serviceCategories.some((service) => service === values.provider_type) && (
                    <TextField
                      label="Name your other service"
                      required
                      fullWidth
                      slotProps={{ htmlInput: { maxLength: 120 } }}
                      value={values.provider_type === otherServiceCategory ? "" : values.provider_type}
                      onChange={(event) => update("provider_type", event.target.value)}
                      placeholder="Enter the service customers should search for"
                      helperText="Use the name customers are likely to look for."
                      sx={fieldSx}
                    />
                  )}
                  <TextField
                    label="Business description"
                    multiline
                    minRows={3}
                    fullWidth
                    value={values.description}
                    onChange={(event) =>
                      update("description", event.target.value)
                    }
                    sx={fieldSx}
                  />
                  <TextField
                    label="Service radius"
                    type="number"
                    fullWidth
                    slotProps={{ htmlInput: { min: 1 } }}
                    value={values.service_radius}
                    onChange={(event) =>
                      update("service_radius", Math.max(1, Number(event.target.value)))
                    }
                    helperText="Distance from your base"
                    sx={fieldSx}
                  />
                  <Box>
                    <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>
                      Service locations
                    </Typography>
                    <ServiceAreaEditor
                      areas={values.service_areas}
                      onChange={(areas) => {
                        update("service_areas", areas);
                        update(
                          "service_pincodes",
                          areas.filter((area) => area.enabled).map((area) => area.pincode),
                        );
                      }}
                    />
                  </Box>
                  <TextField
                    label="Years of experience"
                    type="number"
                    required
                    fullWidth
                    value={values.years_experience}
                    onChange={(event) =>
                      update(
                        "years_experience",
                        Math.max(0, Number(event.target.value)),
                      )
                    }
                    sx={fieldSx}
                    slotProps={{
                      htmlInput: { min: 0 },
                      input: {
                        startAdornment: (
                          <InputAdornment position="start">
                            <WorkOutlineRounded fontSize="small" />
                          </InputAdornment>
                        ),
                      },
                    }}
                  />
                </>
              )}

              <Box
                sx={{
                  p: 2,
                  border: "1px solid #dfe6ea",
                  borderRadius: 2,
                  bgcolor: "#f8fbfb",
                }}
              >
                <Stack spacing={1}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Important: EventHub connects customers and independent event
                    service providers.
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    EventHub is not a party to your booking or agreement, does
                    not guarantee a user's identity or service, and does not
                    handle payments or refunds. Customers and providers are
                    responsible for checking details, agreeing terms directly,
                    and resolving their own transactions and disputes. Legal
                    responsibilities that cannot be excluded by law remain
                    unaffected.
                  </Typography>
                  <Button
                    type="button"
                    onClick={() => setTermsOpen(true)}
                    sx={{ alignSelf: "flex-start", minHeight: 34, px: 0 }}
                  >
                    Read the full Terms and Platform Disclaimer
                  </Button>
                  <FormControlLabel
                    control={
                      <Checkbox
                        required
                        checked={termsAccepted}
                        onChange={(event) => setTermsAccepted(event.target.checked)}
                        slotProps={{
                          input: {
                            "aria-label": "Accept the Terms and Platform Disclaimer",
                          },
                        }}
                      />
                    }
                    label={
                      <Typography variant="body2">
                        I have read and agree to the Terms and Platform
                        Disclaimer, including EventHub's role and the
                        responsibilities described above.
                      </Typography>
                    }
                    sx={{ alignItems: "flex-start", m: 0 }}
                  />
                </Stack>
              </Box>
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={submitting || !termsAccepted}
                endIcon={<ArrowForwardRounded />}
                sx={{
                  minHeight: 52,
                  mt: 0.5,
                  borderRadius: 2,
                  bgcolor: "#137c82",
                  textTransform: "none",
                  fontWeight: 700,
                  "&:hover": { bgcolor: "#105d66" },
                }}
              >
                {submitting ? "Creating account..." : "Create account"}
              </Button>
              <FormHelperText sx={{ textAlign: "center", mx: 0 }}>
                Your acceptance is saved with the terms version and server
                timestamp.
              </FormHelperText>
              <Typography variant="body2" align="center" color="text.secondary">
                Already have an account?{" "}
                <Button
                  type="button"
                  onClick={onLogin}
                  sx={{
                    minWidth: 0,
                    p: 0,
                    ml: 0.5,
                    color: "#137c82",
                    textTransform: "none",
                    fontWeight: 700,
                    verticalAlign: "baseline",
                  }}
                >
                  Sign in
                </Button>
              </Typography>
            </Stack>
          </Box>
        </Box>
      </Box>
      <PlatformTermsDialog
        open={termsOpen}
        onClose={() => setTermsOpen(false)}
      />
    </Box>
  );
}

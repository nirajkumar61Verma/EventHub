import { useState, type FormEvent } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { api } from "../api/client";
import { indiaLocations, indianStates } from "../indiaLocations";

type GoogleProfileDetails = {
  phone?: string;
  state?: string;
  city?: string;
  preferred_contact_method?: string;
};

type GoogleProfileCompletionDialogProps = {
  open: boolean;
  email: string;
  onClose: () => void;
  onSaved: (profile: Record<string, unknown>) => void;
};

export default function GoogleProfileCompletionDialog({
  open,
  email,
  onClose,
  onSaved,
}: GoogleProfileCompletionDialogProps) {
  const [phone, setPhone] = useState("");
  const [state, setState] = useState("");
  const [city, setCity] = useState("");
  const [contactMethod, setContactMethod] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const cities = state ? indiaLocations[state] ?? [] : [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const details: GoogleProfileDetails = {
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(state ? { state } : {}),
      ...(city ? { city } : {}),
      ...(contactMethod ? { preferred_contact_method: contactMethod } : {}),
    };
    if (Object.keys(details).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      const profile = await api("/auth/google/profile", {
        method: "PATCH",
        body: JSON.stringify(details),
      });
      onSaved(profile);
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to save your profile details.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="google-profile-completion-title"
    >
      <DialogTitle id="google-profile-completion-title">
        Add a few optional details
      </DialogTitle>
      <form onSubmit={submit}>
        <DialogContent>
          <Stack spacing={2}>
            <Typography color="text.secondary">
              Your Google account is ready. Add contact and location details to
              help us tailor EventHub, or skip and add them later.
            </Typography>
            <TextField
              label="Google account"
              value={email}
              fullWidth
              slotProps={{ input: { readOnly: true } }}
            />
            <TextField
              label="Mobile number (optional)"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              fullWidth
              slotProps={{ htmlInput: { maxLength: 30 } }}
            />
            <TextField
              select
              label="State / Union Territory (optional)"
              value={state}
              onChange={(event) => {
                setState(event.target.value);
                setCity("");
              }}
              fullWidth
            >
              <MenuItem value="">Select a state</MenuItem>
              {indianStates.map((option) => (
                <MenuItem key={option} value={option}>
                  {option}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="City (optional)"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              disabled={!state}
              fullWidth
            >
              <MenuItem value="">Select a city</MenuItem>
              {cities.map((option) => (
                <MenuItem key={option} value={option}>
                  {option}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Preferred contact method (optional)"
              value={contactMethod}
              onChange={(event) => setContactMethod(event.target.value)}
              fullWidth
            >
              <MenuItem value="">No preference</MenuItem>
              <MenuItem value="Call">Phone call</MenuItem>
              <MenuItem value="WhatsApp">WhatsApp</MenuItem>
            </TextField>
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button type="button" onClick={onClose} disabled={saving}>
            Skip for now
          </Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? "Saving..." : "Save and continue"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

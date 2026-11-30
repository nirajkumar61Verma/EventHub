import { useEffect, useState, type FormEvent } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from "@mui/material";
import { api } from "../api/client";

export type PostalLocation = {
  pincode: string;
  city: string;
  district: string;
  state: string;
};

type LocationDialogProps = {
  open: boolean;
  selectedPincode: string;
  onClose: () => void;
  onSave: (location: PostalLocation) => void;
};

export default function LocationDialog({
  open,
  selectedPincode,
  onClose,
  onSave,
}: LocationDialogProps) {
  const [pincode, setPincode] = useState(selectedPincode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [locations, setLocations] = useState<PostalLocation[]>([]);
  const validPincode = /^[1-9][0-9]{5}$/.test(pincode.trim());
  const validCitySearch = pincode.trim().length >= 2 && !/^\d+$/.test(pincode.trim());
  const canSearch = validPincode || validCitySearch;

  useEffect(() => {
    setPincode(selectedPincode);
    setLocations([]);
    setError("");
  }, [selectedPincode, open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSearch) return;
    setLoading(true);
    setError("");
    setLocations([]);
    try {
      if (validPincode) {
        const location = await api(`/postal-locations/${pincode.trim()}`);
        onSave(location);
      } else {
        const matches = await api(
          `/postal-locations/search?q=${encodeURIComponent(pincode.trim())}`,
        );
        setLocations(matches);
        if (matches.length === 0) {
          setError("No matching Indian city or PIN areas were found.");
        }
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to look up this location.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function selectLocation(location: PostalLocation) {
    setLoading(true);
    setError("");
    try {
      const verifiedLocation = await api(`/postal-locations/${location.pincode}`);
      onSave(verifiedLocation);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to verify this postal location.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={selectedPincode ? onClose : undefined}
      fullWidth
      maxWidth="xs"
      aria-labelledby="location-dialog-title"
    >
      <form onSubmit={submit}>
        <DialogTitle id="location-dialog-title">
          Find services near you
        </DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            Enter a city name or 6-digit PIN code. For a city search, choose a
            PIN area to check which event professionals serve it.
          </Typography>
          <TextField
            required
            fullWidth
            disabled={loading}
            label="City or PIN code"
            value={pincode}
            onChange={(event) => {
              setPincode(event.target.value);
              setLocations([]);
              setError("");
            }}
            slotProps={{ htmlInput: { autoComplete: "postal-code" } }}
            helperText={error || "Search by city name or PIN code in India."}
            error={Boolean(error)}
          />
          {locations.length > 0 && (
            <div
              aria-label="Choose a PIN area"
              style={{ display: "grid", gap: 8, marginTop: 16 }}
            >
              <Typography variant="subtitle2">
                Choose a PIN area in this city
              </Typography>
              {locations.map((location) => (
                <Button
                  key={location.pincode}
                  type="button"
                  variant="outlined"
                  fullWidth
                  disabled={loading}
                  onClick={() => selectLocation(location)}
                  sx={{ justifyContent: "space-between", textAlign: "left" }}
                >
                  <span>
                    {location.city}
                    {location.district && location.district !== location.city
                      ? `, ${location.district}`
                      : ""}
                    {`, ${location.state}, India`}
                  </span>
                  <strong>{location.pincode}</strong>
                </Button>
              ))}
            </div>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          {selectedPincode && (
            <Button onClick={onClose} color="inherit">
              Cancel
            </Button>
          )}
          <Button type="submit" variant="contained" disabled={!canSearch || loading}>
            {loading ? "Searching..." : validPincode ? "Set location" : "Search"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

import { useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  FormControlLabel,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { api } from "../api/client";

export type ServiceArea = {
  pincode: string;
  city: string;
  district: string;
  state: string;
  enabled: boolean;
};

type ServiceAreaEditorProps = {
  areas: ServiceArea[];
  onChange: (areas: ServiceArea[]) => void;
};

export default function ServiceAreaEditor({
  areas,
  onChange,
}: ServiceAreaEditorProps) {
  const [pincode, setPincode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function addLocation() {
    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      setError("Enter a valid 6-digit Indian PIN code.");
      return;
    }
    if (areas.some((area) => area.pincode === pincode)) {
      setError("This PIN code is already in your service-area list.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const location = await api(`/postal-locations/${pincode}`);
      onChange([...areas, { ...location, enabled: true }]);
      setPincode("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to look up this postal location.",
      );
    } finally {
      setLoading(false);
    }
  }

  function updateArea(pincodeToUpdate: string, update: Partial<ServiceArea>) {
    onChange(
      areas.map((area) =>
        area.pincode === pincodeToUpdate ? { ...area, ...update } : area,
      ),
    );
  }

  return (
    <Stack spacing={1.5} className="service-area-editor">
      <Typography variant="body2" color="text.secondary">
        Look up a PIN code to confirm its city, then turn service on or off for
        that location. Customers will only see your profile for PIN codes marked
        as serving; keep at least one active service location.
      </Typography>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        <TextField
          label="Add service PIN code"
          size="small"
          value={pincode}
          onChange={(event) =>
            setPincode(event.target.value.replace(/\D/g, "").slice(0, 6))
          }
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void addLocation();
            }
          }}
          slotProps={{
            htmlInput: {
              inputMode: "numeric",
              pattern: "[1-9][0-9]{5}",
              maxLength: 6,
              autoComplete: "postal-code",
            },
          }}
          sx={{ flex: 1 }}
        />
        <Button
          type="button"
          variant="outlined"
          disabled={loading || !/^[1-9][0-9]{5}$/.test(pincode)}
          onClick={() => void addLocation()}
        >
          {loading ? "Looking up..." : "Add location"}
        </Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {areas.length === 0 ? (
        <Typography color="text.secondary">
          No service locations added yet.
        </Typography>
      ) : (
        <div className="service-area-table-scroll">
          <table className="service-area-table">
            <thead>
              <tr>
                <th scope="col">PIN code</th>
                <th scope="col">City / area</th>
                <th scope="col">District</th>
                <th scope="col">State</th>
                <th scope="col">Service status</th>
                <th scope="col">Remove</th>
              </tr>
            </thead>
            <tbody>
              {[...areas]
                .sort((first, second) => first.pincode.localeCompare(second.pincode))
                .map((area) => (
                  <tr key={area.pincode}>
                    <td>{area.pincode}</td>
                    <td>{area.city}</td>
                    <td>{area.district}</td>
                    <td>{area.state}</td>
                    <td>
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={area.enabled}
                            onChange={(event) =>
                              updateArea(area.pincode, {
                                enabled: event.target.checked,
                              })
                            }
                            size="small"
                          />
                        }
                        label={area.enabled ? "Serving" : "Paused"}
                      />
                    </td>
                    <td>
                      <Button
                        type="button"
                        size="small"
                        color="error"
                        onClick={() =>
                          onChange(
                            areas.filter(
                              (item) => item.pincode !== area.pincode,
                            ),
                          )
                        }
                      >
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </Stack>
  );
}

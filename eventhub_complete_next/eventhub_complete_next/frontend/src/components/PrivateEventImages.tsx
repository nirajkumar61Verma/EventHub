import { useState } from "react";
import { Alert, Button } from "@mui/material";
import { api } from "../api/client";
import EventImageStrip, {
  type EventImageAttachment,
} from "./EventImageStrip";

type PrivateEventImagesProps = {
  eventId: number;
  imageCount: number;
  label: string;
};

export default function PrivateEventImages({
  eventId,
  imageCount,
  label,
}: PrivateEventImagesProps) {
  const [images, setImages] = useState<EventImageAttachment[] | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!imageCount) return null;

  async function toggleImages() {
    if (expanded) {
      setExpanded(false);
      return;
    }
    if (images) {
      setExpanded(true);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await api(`/events/${eventId}/images`);
      setImages(result.images);
      setExpanded(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load event inspiration photos.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="private-event-images">
      <Button
        type="button"
        size="small"
        disabled={loading}
        onClick={() => void toggleImages()}
      >
        {loading
          ? "Loading photos..."
          : expanded
            ? "Hide inspiration photos"
            : `View ${imageCount} private inspiration photo${imageCount === 1 ? "" : "s"}`}
      </Button>
      {error && <Alert severity="error">{error}</Alert>}
      {expanded && images && <EventImageStrip images={images} label={label} />}
    </div>
  );
}

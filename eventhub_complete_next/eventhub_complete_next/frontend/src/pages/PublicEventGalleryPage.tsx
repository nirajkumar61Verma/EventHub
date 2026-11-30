import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, Stack, Typography } from "@mui/material";
import { api } from "../api/client";

type PublicEventGallery = {
  event_type: string;
  city: string;
  state: string;
  image_data: string;
  album_url: string;
};

export default function PublicEventGalleryPage({ publicId }: { publicId: string }) {
  const [gallery, setGallery] = useState<PublicEventGallery | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api(`/public/event-galleries/${encodeURIComponent(publicId)}`)
      .then((result: PublicEventGallery) => {
        if (active) setGallery(result);
      })
      .catch((cause: Error) => {
        if (active) setError(cause.message || "Unable to load this event gallery.");
      });
    return () => {
      active = false;
    };
  }, [publicId]);

  return (
    <Box component="main" className="public-event-gallery-page">
      <Stack spacing={2} className="public-event-gallery-card">
        <Typography variant="overline" className="event-planning-eyebrow">
          EVENTHUB · SHARED GALLERY
        </Typography>
        {error ? (
          <Alert severity="error">{error}</Alert>
        ) : !gallery ? (
          <Box className="public-event-gallery-loading" role="status">
            <CircularProgress size={24} />
            <Typography>Loading event gallery…</Typography>
          </Box>
        ) : (
          <>
            <Typography component="h1" variant="h3" className="public-event-gallery-title">
              {gallery.event_type}
            </Typography>
            <Typography color="text.secondary">
              {gallery.city}, {gallery.state}, India
            </Typography>
            {gallery.image_data && (
              <img
                className="public-event-gallery-image"
                src={gallery.image_data}
                alt={`${gallery.event_type} event`}
              />
            )}
            {gallery.album_url && (
              <Button
                component="a"
                href={gallery.album_url}
                target="_blank"
                rel="noopener noreferrer"
                variant="contained"
                sx={{ alignSelf: "flex-start" }}
              >
                View photo album
              </Button>
            )}
            <Typography variant="caption" color="text.secondary">
              This public gallery was shared by an EventHub member. Event schedules, venue details, guest counts, budgets, and contact information are not shown here.
            </Typography>
          </>
        )}
      </Stack>
    </Box>
  );
}

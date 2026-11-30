import { Box, Typography } from "@mui/material";

export type EventImageAttachment = {
  file_name: string;
  image_data: string;
};

type EventImageStripProps = {
  images?: EventImageAttachment[];
  label?: string;
};

export default function EventImageStrip({
  images = [],
  label = "Private inspiration images",
}: EventImageStripProps) {
  if (!images.length) return null;

  return (
    <Box className="event-private-image-list" aria-label={label}>
      <Typography variant="subtitle2">{label}</Typography>
      <div className="event-private-image-grid">
        {images.map((image, index) => (
          <figure className="event-private-image-card" key={`${image.file_name}-${index}`}>
            <img src={image.image_data} alt={image.file_name} loading="lazy" />
            <figcaption>{image.file_name}</figcaption>
          </figure>
        ))}
      </div>
    </Box>
  );
}

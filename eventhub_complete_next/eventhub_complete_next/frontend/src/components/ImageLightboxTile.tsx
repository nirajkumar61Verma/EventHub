import { useState, type SyntheticEvent } from "react";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import RestartAltOutlined from "@mui/icons-material/RestartAltOutlined";
import ZoomInOutlined from "@mui/icons-material/ZoomInOutlined";
import ZoomOutOutlined from "@mui/icons-material/ZoomOutOutlined";
import { Dialog, DialogContent, IconButton } from "@mui/material";

export default function ImageLightboxTile({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [imageSize, setImageSize] = useState<{ width: number; height: number }>();

  function fitImage(event: SyntheticEvent<HTMLImageElement>) {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (!naturalWidth || !naturalHeight) return;

    const scale = Math.min(
      1,
      (window.innerWidth * 0.86) / naturalWidth,
      (window.innerHeight * 0.72) / naturalHeight,
    );
    setImageSize({
      width: Math.round(naturalWidth * scale),
      height: Math.round(naturalHeight * scale),
    });
  }

  return (
    <>
      <button
        type="button"
        className={`image-lightbox-trigger ${className}`.trim()}
        aria-label={`View image: ${alt}`}
        onClick={(event) => {
          event.stopPropagation();
          setZoom(1);
          setOpen(true);
        }}
      >
        <img src={src} alt={alt} loading="lazy" />
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        maxWidth="lg"
        fullWidth
        aria-label={alt}
        className="image-lightbox-dialog"
        onTransitionExited={() => setZoom(1)}
      >
        <IconButton
          className="image-lightbox-close"
          aria-label="Close image"
          onClick={() => setOpen(false)}
        >
          <CloseOutlined />
        </IconButton>
        <DialogContent className="image-lightbox-content">
          <div className="image-lightbox-controls" aria-label="Image zoom controls">
            <IconButton
              aria-label="Zoom out"
              onClick={() => setZoom((current) => Math.max(0.5, current - 0.25))}
              disabled={zoom <= 0.5}
            >
              <ZoomOutOutlined />
            </IconButton>
            <span aria-live="polite">{Math.round(zoom * 100)}%</span>
            <IconButton
              aria-label="Zoom in"
              onClick={() => setZoom((current) => Math.min(4, current + 0.25))}
              disabled={zoom >= 4}
            >
              <ZoomInOutlined />
            </IconButton>
            <IconButton
              aria-label="Reset zoom"
              onClick={() => setZoom(1)}
              disabled={zoom === 1}
            >
              <RestartAltOutlined />
            </IconButton>
          </div>
          <div className="image-lightbox-stage">
            <img
              src={src}
              alt={alt}
              onLoad={fitImage}
              style={imageSize
                ? {
                    width: `${imageSize.width * zoom}px`,
                    height: `${imageSize.height * zoom}px`,
                  }
                : undefined}
            />
          </div>
          <p>{alt}</p>
        </DialogContent>
      </Dialog>
    </>
  );
}

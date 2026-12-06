import ImageLightboxTile from "./ImageLightboxTile";

const inspirationImages = [
  {
    src: "/images/gallery-inspiration-florals.svg",
    alt: "Illustrated styled table for a gathering",
    label: "Decor & atmosphere",
  },
  {
    src: "/images/gallery-inspiration-stage.svg",
    alt: "Illustrated stage setup for an event",
    label: "Stages & presentations",
  },
  {
    src: "/images/gallery-inspiration-celebration.svg",
    alt: "Illustrated shared meal for an event",
    label: "Food & gathering",
  },
];

export default function CelebrationImageStrip({
  label = "Event inspiration",
}: {
  label?: string;
}) {
  return (
    <section className="celebration-image-strip" aria-label={label}>
      <div className="celebration-image-strip-heading">
        <span>{label}</span>
        <small>EventHub illustrations for inspiration</small>
      </div>
      <div className="celebration-image-strip-grid">
        {inspirationImages.map((image) => (
          <figure key={image.src}>
            <ImageLightboxTile src={image.src} alt={image.alt} />
            <figcaption>{image.label}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

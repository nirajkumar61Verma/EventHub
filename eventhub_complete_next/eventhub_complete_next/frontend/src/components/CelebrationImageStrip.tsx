import ImageLightboxTile from "./ImageLightboxTile";

const inspirationImages = [
  {
    src: "/images/gallery-inspiration-florals.svg",
    alt: "Illustrated floral styling for a celebration table",
    label: "Floral details",
  },
  {
    src: "/images/gallery-inspiration-stage.svg",
    alt: "Illustrated decorated celebration stage",
    label: "Event styling",
  },
  {
    src: "/images/gallery-inspiration-celebration.svg",
    alt: "Illustrated celebration cake and details",
    label: "Special moments",
  },
];

export default function CelebrationImageStrip({
  label = "Celebration inspiration",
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

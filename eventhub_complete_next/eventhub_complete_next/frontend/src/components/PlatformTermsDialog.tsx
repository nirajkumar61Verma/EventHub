import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from "@mui/material";

export const PLATFORM_TERMS_VERSION = "2026-12-06-v1";

const termsSections = [
  {
    title: "1. What EventHub does",
    paragraphs: [
      "EventHub is an online platform that helps potential customers discover event service providers and helps those providers connect with potential customers. The platform may display profiles, service descriptions, locations, starting prices, work samples, reviews, and contact or enquiry tools.",
      "Unless a separate written agreement says otherwise, EventHub is not an event planner, venue, employer, agent, broker, representative, partner, guarantor, or party to any agreement between a customer and a provider. A profile, enquiry, message, quote, shortlist, or response on EventHub does not by itself create a booking or contract with EventHub.",
    ],
  },
  {
    title: "2. Independent providers and customer decisions",
    paragraphs: [
      "Providers are independent third parties. They are responsible for their own services, staff, equipment, permissions, licences, taxes, statements, prices, availability, safety practices, and performance. Customers are responsible for choosing a provider and deciding whether the provider and proposed arrangements meet their needs.",
      "Before committing, users should independently verify the provider's identity, business details, references, qualifications, licences or permits where relevant, availability, written scope of work, deliverables, total price, taxes, payment schedule, cancellation terms, refund terms, insurance, and any venue or local requirements. Keep copies of communications and signed agreements.",
    ],
  },
  {
    title: "3. Profiles, reviews, and verification",
    paragraphs: [
      "EventHub may review, moderate, or verify some profile information, but a review, badge, listing status, rating, review, photo, sample, or other platform content is not a guarantee of identity, legitimacy, quality, safety, availability, accuracy, suitability, or future performance. Checks may be limited, may become out of date, and may not detect fraud or misconduct.",
      "Some listings or sample content may be demonstrations or synthetic examples. Users should not treat a demo listing, illustrative image, estimate, or unconfirmed price as a real provider, verified offer, or market-price guarantee. Report suspected impersonation, fraud, unsafe conduct, or misleading content through the available platform channels.",
    ],
  },
  {
    title: "4. Quotes, bookings, payments, and refunds",
    paragraphs: [
      "An enquiry or quote request is an invitation to discuss a possible service, not an accepted quote, confirmed booking, or promise that a provider will perform. Users must agree directly with each other on dates, location, scope, deliverables, staffing, price, taxes, deposits, payment timing, cancellation, refunds, changes, and other contract terms.",
      "Unless a feature expressly states otherwise, EventHub does not collect, hold, transfer, or refund payments and does not set or enforce the parties' payment or cancellation terms. Do not send money solely because a profile appears on EventHub or carries a platform status. Use payment methods and precautions appropriate to your circumstances, and obtain written confirmation of any payment or refund arrangement.",
    ],
  },
  {
    title: "5. Fraud, misconduct, disputes, and legal communications",
    paragraphs: [
      "Customers and providers are responsible for their own communications, representations, decisions, transactions, contracts, and conduct. To the maximum extent permitted by applicable law, EventHub is not responsible for a user's fraud, misrepresentation, unlawful conduct, service failure, injury, loss, damage, payment, refund, cancellation, or dispute with another user, or for a provider's or customer's acts or omissions. This does not exclude or limit any responsibility that cannot legally be excluded or limited.",
      "Users should address booking, payment, refund, cancellation, service-quality, and contract disputes directly with the other party and seek independent legal or professional advice when appropriate. EventHub is not a law firm, tribunal, escrow service, insurer, debt collector, or dispute-resolution authority, and is not obligated to investigate, mediate, pay compensation, or provide legal representation. EventHub may, at its discretion and where lawful, review reports, preserve or share relevant information, restrict accounts or content, cooperate with lawful requests, or take other platform-safety measures; doing so does not make EventHub a party to the underlying dispute or guarantee an outcome.",
      "If you suspect immediate danger, contact local emergency services. For suspected fraud or other unlawful conduct, consider contacting the appropriate law-enforcement, consumer-protection, financial, or regulatory authority. Do not rely on EventHub to deliver legal notices to another user or to meet a legal deadline. Send formal notices to the proper person or address using a legally valid method; a message or report submitted through the platform is not necessarily formal legal service.",
    ],
  },
  {
    title: "6. User responsibilities and prohibited conduct",
    paragraphs: [
      "You must provide information that is accurate and current, use an account you are authorised to use, protect your login credentials, and promptly correct misleading profile or service information. Providers must clearly describe what they offer and must not claim credentials, reviews, verification, prices, or availability they do not have.",
      "Users must not impersonate another person or business, solicit or facilitate fraud, post unlawful or deceptive content, misuse another person's images or personal information, harass or threaten users, manipulate reviews, bypass safety restrictions, or use the platform in violation of applicable law. You are responsible for checking that information you choose to publish or send is appropriate to share.",
    ],
  },
  {
    title: "7. Information shared through the platform",
    paragraphs: [
      "Provider profiles and anything marked or presented as public may be visible to people who use or access the marketplace. When you send an enquiry or event request, the information in that request is shared with the provider or providers you select so they can respond. Do not put passwords, payment-card details, government identity numbers, or other highly sensitive information in public fields, event briefs, or messages.",
      "Use the platform's account and contact settings carefully. Removing information from a profile may not remove copies that another user has already received or retained. This section explains platform visibility for using the service and is not a substitute for any separate privacy notice or rights that apply under local law.",
    ],
  },
  {
    title: "8. Platform actions and availability",
    paragraphs: [
      "EventHub may moderate or remove content, limit visibility, suspend or close an account, change features, or temporarily interrupt access where reasonably necessary for safety, security, legal compliance, maintenance, or platform operation. A moderation action is not a certification that other content or users are safe or accurate.",
      "The platform and its information are provided subject to applicable law and may be changed or unavailable. Nothing in these terms removes consumer, privacy, or other rights that cannot be waived under applicable law.",
    ],
  },
  {
    title: "9. Your acceptance",
    paragraphs: [
      "By selecting the agreement checkbox and creating an account, you confirm that you have had the opportunity to review these Terms and Platform Disclaimer, understand EventHub's limited connection-platform role, and agree to these terms. Your acceptance is recorded with the terms version and the time it is received by the server.",
      "These terms are a platform-use disclosure, not a substitute for legal advice or a complete jurisdiction-specific agreement. They should be reviewed by a qualified lawyer for the places where EventHub operates. If a provision cannot legally apply to you, it applies only to the extent allowed by law.",
    ],
  },
];

type PlatformTermsDialogProps = {
  open: boolean;
  onClose: () => void;
};

export default function PlatformTermsDialog({
  open,
  onClose,
}: PlatformTermsDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="md"
      scroll="paper"
      aria-labelledby="platform-terms-title"
    >
      <DialogTitle id="platform-terms-title">
        Terms and Platform Disclaimer
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          <Typography variant="body2" color="text.secondary">
            Version {PLATFORM_TERMS_VERSION}. Please read these terms before
            creating an EventHub account.
          </Typography>
          {termsSections.map((section) => (
            <section key={section.title}>
              <Typography variant="h6" component="h2" sx={{ mb: 0.75 }}>
                {section.title}
              </Typography>
              <Stack spacing={1}>
                {section.paragraphs.map((paragraph) => (
                  <Typography
                    key={paragraph}
                    variant="body2"
                    color="text.secondary"
                    sx={{ lineHeight: 1.7 }}
                  >
                    {paragraph}
                  </Typography>
                ))}
              </Stack>
            </section>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

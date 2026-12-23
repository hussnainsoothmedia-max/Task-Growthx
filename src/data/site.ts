// Business details used by the JSON-LD structured data, llms.txt, the Markdown
// version of the homepage, the Contact page and the footer.
// Fill in EMAIL, PHONE and SAME_AS: empty values are simply left out.
import { CAL_URL } from "../config";

export const SITE_URL = "https://hussnainahmad.com";

export const BUSINESS = {
  name: "Hussnain Ahmad",
  founder: "Hussnain Ahmad",
  jobTitle: "AI automation engineer",
  description:
    "AI automation for dental clinics: online booking, appointment reminders, patient recalls and front-desk workflows, built on n8n.",
  logo: `${SITE_URL}/favicon.svg`,
  photo: `${SITE_URL}/images/hussnain.png`,
  bookingUrl: CAL_URL,
  // Public contact details. Leave "" to hide.
  email: "contact@hussnainahmad.com",
  phone: "+923277818977",
  // Business address. Leave fields "" to hide. country = 2-letter code, e.g. "PK".
  address: { street: "", city: "Lahore", region: "Punjab", postalCode: "", country: "PK" },
  areaServed: "", // e.g. "Pakistan" or "Worldwide"; leave empty until you decide
  // Full URLs of your public profiles (LinkedIn, Instagram, YouTube, GitHub, Upwork...)
  sameAs: [
    "https://www.linkedin.com/in/hussnaincode/",
    "https://www.instagram.com/hussnaincode/",
    "https://www.youtube.com/@HussnainCode",
    "https://dribbble.com/hussnaincode",
  ] as string[],
};

export const SERVICES = [
  {
    name: "Dental appointment booking automation",
    url: `${SITE_URL}/services/dental-appointment-booking/`,
    description:
      "Patients book from your website, Google profile or WhatsApp, and the appointment lands in your schedule without a phone call.",
  },
  {
    name: "Appointment reminders & no-show prevention",
    url: `${SITE_URL}/services/dental-appointment-reminders/`,
    description:
      "SMS and WhatsApp reminders patients confirm in one tap, with cancelled slots offered to the waitlist.",
  },
  {
    name: "Dental patient recall & reactivation",
    url: `${SITE_URL}/services/dental-patient-recall/`,
    description:
      "Weekly personal messages to patients due for a check-up, with a booking link and a review request after the visit.",
  },
  {
    name: "AI receptionist for WhatsApp & web chat",
    url: `${SITE_URL}/services/ai-dental-receptionist/`,
    description:
      "Answers common questions about hours, prices and directions, and passes anything clinical to your team.",
  },
];

// Same questions and answers as the FAQ section (src/components/Faq.astro).
// Keep them in sync: structured data must match what visitors see.
export const FAQS = [
  {
    q: "What does an AI receptionist for a dental clinic do?",
    a: "It answers common questions about hours, prices and directions, sorts messages by urgency and helps patients book. Anything clinical goes straight to your team.",
  },
  {
    q: "Does it work with our practice management software?",
    a: "Usually, yes. Many systems have an API or can sync through a calendar. If yours can't connect directly, I'll explain the options on the first call and you decide.",
  },
  {
    q: "Is patient data kept safe?",
    a: "Patient data stays in the systems you already use, and each workflow only gets access to what it needs. I work within your privacy and data protection rules, and go through this in detail before any build.",
  },
  {
    q: "Will the AI give patients medical advice?",
    a: "No. The AI handles booking, admin and common questions about hours, prices and directions. Anything clinical is passed to your team.",
  },
  {
    q: "Do patients need to download an app?",
    a: "No. Messages arrive by SMS, WhatsApp or email, and booking happens on your website or inside the chat.",
  },
  {
    q: "How is a project priced?",
    a: "After the discovery call I send a fixed scope and price for the first workflow. Ongoing support is a separate monthly plan, only if you want it.",
  },
];

// Main pages, for the sitemap and llms.txt. Service pages, case studies and posts are
// added there from their own data, so this file stays small (it ships to the browser).
export const PAGES = [
  { path: "/", title: "Home", summary: "AI automation for dental clinics: services, process, selected work and FAQ." },
  { path: "/work/", title: "Selected work", summary: "All demonstration case studies: booking, reminders, recalls and reviews." },
  { path: "/blog/", title: "Blog", summary: "Practical guides on automating a dental clinic front desk with n8n." },
  { path: "/about/", title: "About", summary: "Who builds the workflows and how the work is done." },
  { path: "/contact/", title: "Contact", summary: "How to reach me and book a discovery call." },
  { path: "/privacy/", title: "Privacy policy", summary: "What data this site collects and how it is used." },
  { path: "/terms/", title: "Terms of service", summary: "Terms for using this site and working together." },
];

// WhatsApp chat link built from BUSINESS.phone, with a ready-made first message
export const WHATSAPP_URL = BUSINESS.phone
  ? `https://wa.me/${BUSINESS.phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(
      "Hi Hussnain, I'd like to talk about automating my clinic."
    )}`
  : "";

// Phone formatted for display, e.g. "+92 327 7818977"
export const PHONE_DISPLAY = BUSINESS.phone.replace(/^\+92(\d{3})(\d{7})$/, "+92 $1 $2");

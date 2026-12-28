// The four services. The homepage section and each /services/<slug>/ page read from here.
export type Owner = "Patient" | "Automation" | "Your team";
export interface ServicePage {
  slug: string; visual: "booking" | "reminders" | "recall" | "inbox";
  name: string; card: string;
  // homepage section: one line, what happened on the example day, what stays with the clinic, link text
  short: string; story: string; keep: string; cta: string;
  seoTitle: string; description: string;
  heroTitle: string; lead: string;
  problemTitle: string; problem: string[];
  stepsTitle: string; steps: { t: string; d: string; who: Owner }[];
  handles: string[]; team: string[];
  messagesTitle: string; messagesLead: string; messages: { when: string; text: string; options?: string[] }[];
  faqs: { q: string; a: string }[];
  related: { label: string; title: string; href: string };
}
export const servicePages: ServicePage[] = [
  {
    slug: "dental-appointment-booking", visual: "booking",
    name: "Dental appointment booking",
    card: "Patients book from your website, Google profile or WhatsApp. The appointment lands in your schedule without a phone call.",
    short: "Patients book online or on WhatsApp, even after hours.",
    story: "Sara asked for a cleaning at 21:40, after closing. Three open times went back on WhatsApp, and 09:00 is booked.",
    keep: "You decide which treatments can be booked online.", cta: "See how booking works",
    seoTitle: "Dental appointment booking automation",
    description: "Dental appointment booking automation: patients book from your website, Google or WhatsApp, and the appointment goes straight into your schedule.",
    heroTitle: "Online dental booking\nthat works *after hours*.",
    lead: "Patients ask for a time on your website, Google profile or WhatsApp. They get real open slots, and the booking goes into your schedule.",
    problemTitle: "A ringing phone and a full waiting room",
    problem: ["When reception is busy with someone at the desk, the phone rings out. Callers who can't get through often try the next clinic instead.", "Requests also arrive by website form, WhatsApp, Google and email. Someone has to find each one, retype it and call back to agree a time."],
    stepsTitle: "From request to booked appointment",
    steps: [
      { t: "Ask", d: "The patient sends a request from your website, Google profile or WhatsApp.", who: "Patient" },
      { t: "Read", d: "The request is read for treatment, preferred day and contact details, whatever channel it came from.", who: "Automation" },
      { t: "Offer", d: "The patient gets a few real open slots from your calendar.", who: "Automation" },
      { t: "Book", d: "The chosen slot is written into your schedule and the patient gets a confirmation.", who: "Automation" },
      { t: "Check", d: "Reception sees every new booking and can move or cancel it as usual.", who: "Your team" },
    ],
    handles: ["Booking requests at any hour", "Offering real open slots", "Confirmations to the patient", "Sending new-patient forms after booking"],
    team: ["Which treatments can be booked online", "Emergencies and anything clinical", "Changes to the schedule", "Payments and deposits"],
    messagesTitle: "What the patient sees",
    messagesLead: "Short replies in your clinic's own tone. You approve the wording before anything goes live.",
    messages: [
      { when: "Right after the request", text: "Hi Sara, thanks for getting in touch. We have these times for a cleaning next week:", options: ["Tue 09:30", "Wed 14:00", "Thu 11:00"] },
      { when: "Once they choose", text: "You're booked for a cleaning on Tuesday at 09:30. Reply here if you need to change it." },
      { when: "New patients only", text: "Before your first visit, please fill in this short form so we have your details ready.", options: ["Open the form"] },
    ],
    faqs: [
      { q: "Can it write into our practice software?", a: "Usually, yes. Many systems have an API or can sync through a calendar. If yours can't connect directly, I'll explain the options on the first call." },
      { q: "Can we limit what patients can book online?", a: "Yes. You choose the treatments, days and times that are open for online booking. Everything else goes to reception as a request." },
      { q: "What if two patients want the same slot?", a: "The workflow checks your calendar again before it books. If the slot has gone, the patient is offered the next open times." },
    ],
    related: { label: "Guide", title: "5 front-desk tasks a dental clinic can automate first", href: "/blog/front-desk-tasks-to-automate-first/" },
  },
  {
    slug: "dental-appointment-reminders", visual: "reminders",
    name: "Appointment reminders and no-shows",
    card: "Patients confirm or reschedule in one tap. When someone cancels, the slot is offered to your waitlist.",
    short: "Patients confirm in one tap. Cancelled slots go to your waitlist.",
    story: "Omar cancelled from the reminder, a day early. The slot was offered to your waitlist, and Ayesha took it.",
    keep: "Your team only calls the patients who didn't reply.", cta: "See how reminders work",
    seoTitle: "Dental appointment reminder automation",
    description: "Dental appointment reminder automation by WhatsApp, SMS and email. Patients confirm in one tap, and cancelled slots are offered to your waitlist.",
    heroTitle: "Dental appointment reminders\nthat *refill cancelled slots*.",
    lead: "Reminders go out by WhatsApp, SMS or email. Every answer updates your schedule, so reception only calls the patients who didn't reply.",
    problemTitle: "One forgotten visit is a full empty slot",
    problem: ["Confirming every booking by phone takes up the morning, and a single reminder the evening before leaves no time to refill the slot if the patient cancels.", "Many clinics already send reminders, but they only go one way. A message goes out, nobody replies, and reception still phones everyone to be sure."],
    stepsTitle: "Two reminders, and an action for every answer",
    steps: [
      { t: "48 hours before", d: "The first reminder goes out with three options: confirm, reschedule or cancel.", who: "Automation" },
      { t: "Reply", d: "The patient answers with one tap on WhatsApp, or a 1, 2 or 3 by SMS.", who: "Patient" },
      { t: "Update", d: "Confirmed visits are marked in the schedule. Patients who want to move get open slots to pick from.", who: "Automation" },
      { t: "Refill", d: "A cancelled slot is offered to the waitlist, in order, until someone takes it.", who: "Automation" },
      { t: "Morning summary", d: "Reception sees who confirmed, who hasn't answered and which gaps are open, then calls only those patients.", who: "Your team" },
    ],
    handles: ["Reminders 48 and 24 hours before", "Confirm, reschedule and cancel replies", "Offering cancelled slots to the waitlist", "A daily summary for reception"],
    team: ["Calling patients who didn't answer", "The waitlist order and rules", "Questions about treatment", "Any late-cancellation policy"],
    messagesTitle: "Reminders that read like a note from reception",
    messagesLead: "Name, day, time and clinician. No marketing, and never any clinical details.",
    messages: [
      { when: "48 hours before", text: "Hi Omar, you have an appointment with Dr. Khan on Thursday at 10:30. Can you make it?", options: ["Confirm", "Reschedule", "Cancel"] },
      { when: "24 hours before, if there was no reply", text: "Hi Omar, a quick reminder about tomorrow at 10:30 with Dr. Khan.", options: ["Confirm", "Reschedule", "Cancel"] },
      { when: "To the waitlist, after a cancellation", text: "Hi Ayesha, a slot has opened tomorrow at 10:30. Would you like it?", options: ["Yes, book it", "No, thanks"] },
    ],
    faqs: [
      { q: "Will patients feel chased?", a: "Patients who confirm the first reminder don't get the same question again. Opt-outs are respected straight away." },
      { q: "Can we use SMS instead of WhatsApp?", a: "Yes. Reminders can go out by WhatsApp, SMS or email, using the channel each patient prefers." },
      { q: "Can we keep the reminder tool we have now?", a: "Often, yes. If your current tool already sends reminders well, we can automate only the replies and the waitlist." },
    ],
    related: { label: "Guide", title: "How to set up appointment reminders patients actually answer", href: "/blog/appointment-reminders-patients-answer/" },
  },
  {
    slug: "dental-patient-recall", visual: "recall",
    name: "Dental patient recall",
    card: "Patients due for a check-up get a personal message each week, with a link to pick a time.",
    short: "Patients due for a check-up get a message with open times.",
    story: "Bilal was overdue for a check-up. One short message with a link to open times, and 12:00 is booked.",
    keep: "You approve the wording before anything is sent.", cta: "See how recall works",
    seoTitle: "Dental patient recall automation",
    description: "Dental patient recall automation: find patients due for a check-up each week, send a personal message and let them book without calling.",
    heroTitle: "Dental patient recall,\n*every week*, without a list.",
    lead: "Patients who are due or overdue get a personal message with a link to book. Nobody has to work through a spreadsheet.",
    problemTitle: "The recall list keeps growing",
    problem: ["Every practice has a recall list, and in most practices it keeps growing. Patients mean to book their check-up, life gets in the way, and the clinic never quite has time to chase them.", "Without automation, the list waits until someone has a quiet afternoon."],
    stepsTitle: "A small batch, every week",
    steps: [
      { t: "Find", d: "Once a week, the workflow pulls patients who are due soon or overdue by a month or more.", who: "Automation" },
      { t: "Message", d: "Each patient gets a short message from a template you approved. Families due together get one message.", who: "Automation" },
      { t: "Book", d: "The patient picks a time from the link, or replies on WhatsApp.", who: "Patient" },
      { t: "Follow up once", d: "If there is no reply after a week, one gentle follow-up goes out. Then it stops.", who: "Automation" },
      { t: "Call", d: "Patients who still haven't answered go on a short list for a personal call, if you want one.", who: "Your team" },
    ],
    handles: ["Finding who is due each week", "Recall reminders at 6 and 12 months", "One follow-up, then stop", "Review requests after a visit"],
    team: ["Approving the message templates", "How many patients to contact each week", "Personal calls to patients who didn't reply", "Replies that mention a problem"],
    messagesTitle: "Personal, short and easy to answer",
    messagesLead: "The patient's name, what they are due for and a direct link to open slots.",
    messages: [
      { when: "When a check-up is due", text: "Hi Bilal, it's time for your six-month check-up. Would you like to pick a time?", options: ["See open times"] },
      { when: "Family due together", text: "Hi Hina, you and Zayan are both due for a check-up. We can see you one after the other.", options: ["See open times"] },
      { when: "One week later, only once", text: "Hi Bilal, just a reminder that your check-up is due. Book whenever it suits you.", options: ["See open times", "Stop messages"] },
    ],
    faqs: [
      { q: "Will we suddenly get more bookings than we can fit?", a: "No. The workflow runs weekly in small batches, and you decide how many patients are contacted each time." },
      { q: "Where does the patient list come from?", a: "From your practice software, or an export if it can't connect directly. The data stays in the systems you already use." },
      { q: "Can it reach patients who haven't visited for over a year?", a: "Yes. They get a different message from patients who are only just due, and you approve both." },
    ],
    related: { label: "Guide", title: "Patient recalls: bringing overdue patients back without a phone call", href: "/blog/patient-recalls-without-phone-calls/" },
  },
  {
    slug: "ai-dental-receptionist", visual: "inbox",
    name: "AI dental receptionist",
    card: "Answers questions about hours, prices and directions on WhatsApp and web chat. Anything clinical goes to your team.",
    short: "Routine questions get answered on WhatsApp and web chat.",
    story: "Hina asked what whitening costs at 23:10. The assistant answered from your price list, offered open times, and 14:45 is booked.",
    keep: "Anything clinical goes straight to your team.", cta: "See how the receptionist works",
    seoTitle: "AI receptionist for dental clinics",
    description: "An AI receptionist for dental clinics that answers routine questions on WhatsApp and web chat, helps patients book and passes anything clinical to staff.",
    heroTitle: "An AI receptionist that knows\nwhen to *ask a person*.",
    lead: "It answers routine questions on WhatsApp and web chat from information your clinic approves. Pain, payments and complaints go straight to your team.",
    problemTitle: "The same questions, all day and all night",
    problem: ["Are you open on Saturday? How much is a cleaning? Where can I park? Reception answers them one by one, often the same question many times a day.", "Messages that arrive at night wait until morning, and an urgent one can sit unread between ten routine ones."],
    stepsTitle: "Every message gets an answer or an owner",
    steps: [
      { t: "Message", d: "A patient writes on WhatsApp or your website chat.", who: "Patient" },
      { t: "Sort", d: "The message is checked for anything clinical, any payment question or a complaint.", who: "Automation" },
      { t: "Answer", d: "Routine questions are answered from your approved information, not from the open internet.", who: "Automation" },
      { t: "Hand over", d: "Everything else goes to the right person, with urgent messages marked. The patient is told that someone will reply.", who: "Automation" },
      { t: "Reply", d: "Your team answers, and can read or take over any conversation.", who: "Your team" },
    ],
    handles: ["Hours, address, parking and directions", "Treatments you offer and published prices", "Booking, rescheduling and cancelling", "Pre-visit instructions you have written"],
    team: ["Pain, swelling, bleeding and medication", "Payments and refunds", "Complaints", "Anything the assistant isn't sure about"],
    messagesTitle: "Where it answers, and where it stops",
    messagesLead: "New or unusual replies can wait for staff approval before they are sent.",
    messages: [
      { when: "Routine question", text: "We're open on Saturday from 10:00 to 14:00. Would you like to book a time?", options: ["See open times"] },
      { when: "Clinical message", text: "I've passed this to the clinic team and marked it as urgent. They will reply to you here." },
      { when: "When it isn't sure", text: "I don't have that information, so I'll ask the team. Someone will get back to you here." },
    ],
    faqs: [
      { q: "Will the AI give medical advice?", a: "No. Anything clinical is passed to your team, no matter how simple the question looks." },
      { q: "Does it answer phone calls?", a: "This service covers WhatsApp and web chat. If missed calls are the bigger problem, tell me on the discovery call and we'll look at the options." },
      { q: "How does it know our prices and policies?", a: "You give it your own documents, such as the price list and FAQs. It answers from those, and staff can update them." },
    ],
    related: { label: "Case study", title: "AI assistant that answers from your clinic's own documents", href: "/work/knowledge-assistant/" },
  },
];

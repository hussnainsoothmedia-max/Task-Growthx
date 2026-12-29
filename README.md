# GrowthX

Marketing site for GrowthX, AI automation for dental clinics. Built with [Astro](https://astro.build).

## Run locally

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # outputs to dist/
npm run preview  # serve the build
```

## Booking link

The Cal.com calendar is embedded on the homepage and Contact page (`src/components/Booking.astro`).
Every "Book a discovery call" button opens the same calendar in a popup (`src/scripts/booking.js`).
Change the link in `src/config.ts`. Times, questions and reminders are set in Cal.com.

## Structure

- `src/pages/index.astro`: the page, assembled from sections
- `src/components/`: one file per section (Header, Hero, Services, Contact, Footer, ...)
- `src/styles/global.css`: all styles
- `src/scripts/main.js`: nav, scroll and GSAP animations, contact form
- `src/content/websites/`: one JSON file per live website on the "Website projects" section of /work/ (also editable at /admin)

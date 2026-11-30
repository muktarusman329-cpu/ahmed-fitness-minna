# Onboarding a gym in under an hour

This checklist takes a clean checkout with the neutral sample config to a
client-ready deployment. Times assume the gym has already supplied its copy and
photographs. Nothing here requires editing components.

The neutral **Your Gym** sample is `gym.config.ts`; it is the file you edit. The
internal demo sample (`gym.demo.config.ts`) and its stock photography
are for previews only and are excluded from the sellable package. See the
README for `npm run dev:demo` and the demo photography workflow.

## Before you start (5 minutes)

Collect from the gym owner:

- legal name, short name, tagline and logo (SVG or high-resolution PNG);
- phone, WhatsApp number, email, street address and a Google Maps link;
- opening hours, including any split shifts;
- plans: names, prices in naira, billing period and what each includes;
- programs, trainers, weekly schedule, FAQs and at least three testimonials;
- social links;
- photographs with written permission to publish them;
- privacy and terms wording reviewed by the owner (the config contains sample
  wording that must not be shipped as legal advice).

Ask the owner to confirm every price, class time, qualification and quote in
writing. Demo content is fictional; never assume it applies to a real gym.

## 1. Install and preview the demo (5 minutes)

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Every page should render with the demo banner. The
lead form returns a safe `503` until MongoDB is configured, which is expected.

## 2. Create the database (10 minutes)

Create a MongoDB Atlas cluster and database user, then allow your host's
outbound IPs (for Vercel, allow all addresses or use Atlas network peering).
Copy the connection string into `.env.local`:

```dotenv
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster.example.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=client_gym_name
```

Use a separate database per gym. Indexes are created automatically on first
write. Do not paste credentials into chat, issue trackers or screenshots.

## 3. Replace content (20 minutes)

Open [`gym.config.ts`](gym.config.ts) and work top to bottom:

1. Set `isDemo` to `false` once real content is in place.
2. Replace `brand`, `contact`, `hours`, `socials`, `navigation`, `hero`,
   `features`, `plans`, `programs`, `trainers`, `schedule`, `testimonials`,
   `gallery`, `faqs`, `about`, `leadForm`, `legal` and `seo`.
3. Keep slugs stable after launch; they are URLs. If a slug must change, add a
   redirect.
4. Remove sections the gym does not offer by setting the array to `[]`; the UI
   hides empty sections.
5. Set `colors.primary` and `colors.accent` to the brand colours.

Write sentence case and plain language. Use typographic apostrophes in copy.
Prices are integers in naira (`priceNaira`); the UI formats them with `Intl`
using `en-NG` and the ₦ symbol.

## 4. Replace images (10 minutes)

Put files in `public/content/` and update the matching config entries:

| Config | Suggested file |
| --- | --- |
| `brand.logo`, `brand.favicon` | SVG or 512px PNG |
| `hero.poster` | 1600×1200 WebP |
| `about.image` | 1400×1000 WebP |
| `programs[].image` | 1200×900 WebP |
| `trainers[].photo` | 800×800 WebP |
| `gallery[].image` | 1400×1000 WebP |
| `seo.ogImage` | 1200×630 PNG or WebP |

Use real photos only, with consent. Keep each photograph under roughly 400 KB.
Alt text should describe what is visible, not repeat the heading and not start
with "image of". The abstract files shipped in the demo are placeholders and
must not be presented as the gym's facilities.

Regenerate the Open Graph images after changing brand colours or copy:

```bash
npm run build   # prebuild runs validate:config and assets
```

The asset script skips files that already exist, so it will not overwrite real
photos.

## 5. Run the checks (5 minutes)

```bash
npm run validate:config   # schema and WCAG contrast
npm run typecheck
npm test
npm run build             # demo warning must be gone
```

If `npm run build` still prints the demo warning, `isDemo` is still `true`. For
a client build pipeline, use:

```bash
npm run build:client      # or STRICT_DEMO=1 npm run build
```

This command exits non-zero while the config is a demo.

## 6. Deploy (10 minutes)

### Vercel

1. Push the repository to Git and import it in Vercel.
2. Add the environment variables from `.env.example` for Production and
   Preview.
3. Generate `ADMIN_EXPORT_TOKEN` with `openssl rand -hex 32`.
4. Add the custom domain and point DNS as Vercel instructs.
5. Deploy.

### Other hosts

Any Node.js host works: run `npm run build`, then `npm run start`. The host must
support Node 20 or newer. Static export is not supported because the lead API
and database are server-side.

## 7. Post-deploy checks (5 minutes)

- Open every route at 390px and 1440px; no horizontal scroll or overlapping
  text.
- Submit one real test lead with a phone number you control. Confirm the success
  message, the MongoDB document and the CSV export.
- Submit the same lead again; confirm the duplicate response.
- Confirm the demo banner is gone and the privacy/terms pages name the real gym.
- Check `/sitemap.xml`, `/robots.txt`, the canonical URL and the Open Graph
  preview.
- Run Lighthouse mobile on `/` and `/schedule`.
- Confirm the 3D scene appears on a desktop and the poster fallback appears with
  reduced motion enabled.
- Delete the test lead from MongoDB.

## Scaling the rate limiter

Lead throttling uses an in-memory fixed window: 5 attempts per IP per 10
minutes, per server instance. A single instance or a small deployment is fine.
Before running several instances, move the counters to Redis or a MongoDB
collection so all instances share state. The limiter lives in
`src/server/rate-limit.ts` and is called only from the leads route.

## Replacing the hero with a custom GLB

The procedural barbell is the default and needs no assets. If the gym
commissions a model, follow [ARTIST_BRIEF.md](ARTIST_BRIEF.md), place the GLB and
its textures in `public/content/`, then set:

```ts
hero: {
  // ...
  model: "/content/hero-bar.glb",
}
```

Verify the poster still resembles the real scene, or regenerate it from the
scene after setting the model:

```bash
npm run dev
# in another terminal, with the model set:
npm run capture:hero
```

`npm run capture:hero` also regenerates every Open Graph image.

The GLB path is optional. If the file is missing or invalid, suspend fallback
shows the procedural bar for that visit; check the browser console before
launch.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Lead form returns 503 | `MONGODB_URI` missing, wrong, or Atlas IP access not allowed |
| CSV export returns 404 | `ADMIN_EXPORT_TOKEN` unset or shorter than 16 characters |
| Build fails on contrast | Theme colours do not meet WCAG; adjust primary/accent |
| Demo banner still visible | `isDemo` is still `true` |
| 3D shows only the poster | Reduced motion, saveData, low memory/CPU, or no WebGL — all intended fallbacks |
| WhatsApp links missing | `contact.whatsappNumber` is empty or not digits-only |
| Map button missing | `contact.mapsUrl` is empty |
| Wrong canonical URL | `NEXT_PUBLIC_SITE_URL` missing or has a trailing slash (it is normalised, but set it correctly) |

## Secrets

- Never commit `.env` or `.env.local`.
- Only `.env.example` is tracked, and it contains placeholders.
- Rotate `ADMIN_EXPORT_TOKEN` if it is ever pasted into a ticket, chat or
  screenshot.
- Do not expose `MONGODB_URI` to the browser. It is only read in server code.

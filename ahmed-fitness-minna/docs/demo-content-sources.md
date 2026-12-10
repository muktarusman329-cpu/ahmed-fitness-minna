# Demo content and image sources

This demo is local-only. The seeding guard refuses to run in production or on
any database whose name does not end in `_demo`, and the site content overlay
only loads when `NODE_ENV` is not `production`. Nothing in this folder or in
`test-fixtures/demo-assets/` is included in a production build.

These images are test fixtures, not production content. They sit in `test-fixtures/` rather
than `public/` so a production build can never copy them, and the served URL prefix stays
`/demo-assets/...` — only the folder on disk moved, so seed data and test assertions are
unchanged. `src/app/demo-assets/[...asset]/route.ts` resolves them from that directory and
answers 404 whenever demo content is disabled.

## Invented text

All names, phone numbers, email addresses, addresses, prices, programs, and
staff biographies are invented **SAMPLE** content written for this repository.
They are not real LAMAR FITNESS information. Trainer names and contact details
are deliberately fictional.

No testimonials, member counts, awards, reviews, or payment figures are shown.

## Images

All images in `test-fixtures/demo-assets/` were generated for this project with an AI image
tool. They are original assets created for local demonstration, not licensed
stock photography. The people shown are faceless illustrated coaches, never
real staff or members.

| File | Purpose | Provenance |
| --- | --- | --- |
| `test-fixtures/demo-assets/brand/hero.png` | Home hero backdrop | AI-generated for this project |
| `test-fixtures/demo-assets/brand/about.png` | About section visual | AI-generated for this project |
| `test-fixtures/demo-assets/brand/barbell.png` | Barbell / facility visual | AI-generated for this project |
| `test-fixtures/demo-assets/programs/strength.png` | Strength program card | AI-generated for this project |
| `test-fixtures/demo-assets/programs/conditioning.png` | Conditioning program card | AI-generated for this project |
| `test-fixtures/demo-assets/programs/mobility.png` | Mobility program card | AI-generated for this project |
| `test-fixtures/demo-assets/trainers/ada.png` | Sample trainer portrait | AI-generated for this project |
| `test-fixtures/demo-assets/trainers/tunde.png` | Sample trainer portrait | AI-generated for this project |
| `test-fixtures/demo-assets/trainers/zainab.png` | Sample trainer portrait | AI-generated for this project |
| `test-fixtures/demo-assets/gallery/reception.png` | Gallery image | AI-generated for this project |
| `test-fixtures/demo-assets/gallery/studio.png` | Gallery image | AI-generated for this project |
| `test-fixtures/demo-assets/gallery/lockers.png` | Gallery image | AI-generated for this project |

## Replacing demo assets

1. Replace the files in `test-fixtures/demo-assets/` with owner-approved photographs. Keep
   the same file names to avoid editing seed data, or update the paths in
   `scripts/demo-content.ts` and re-run `npm run demo:seed`.
2. Review `scripts/demo-content.ts` and replace every SAMPLE value with real,
   owner-confirmed information.
3. Remove the `test-fixtures/demo-assets/` folder and the `.demo-data/` directory when the
   demo environment is no longer needed.

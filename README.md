# Luke Farlie

Astro (static) + Tailwind 4 + daisyUI, content in Sanity, hosted on Vercel.

## Run

    npm run setup     # site + studio dependencies
    npm run dev       # http://localhost:4321

Without `PUBLIC_SANITY_PROJECT_ID` the site reads `src/data/local.json`, a snapshot made by
`CTF_CONFIG=/path/to/.contentful.json npm run content` (not committed).

## Sanity

Project `n0iycrzm` (organisation `o1bj5cl8j`), public-read `production` dataset. Stack config is in
`sanity.blueprint.ts` and `.sanity/`.

On a new machine: copy `.env.example` to `.env` and `studio/.env.example` to `studio/.env`, set the ID
in both, then `npm run setup`.

- `npm run studio` runs the Studio locally, `npm run studio:deploy` publishes it to
  https://lukefarlie.sanity.studio.
- `npx sanity blueprints plan` / `deploy` applies infrastructure changes.

The content came across from Contentful with `npm run content` then `npm --prefix studio run import`.
Don't re-run the import: it replaces documents and would overwrite later Studio edits.

## Live preview

In the Studio, open **Presentation**. It frames `/preview/*`, which renders drafts on demand.
The preview address is in `studio/sanity.config.ts`: change it when the site moves to its own domain.

## Vercel

Framework preset Astro, defaults for build and output.

| Variable | Value |
|---|---|
| `PUBLIC_SANITY_PROJECT_ID` | `n0iycrzm` |
| `PUBLIC_SANITY_DATASET` | `production` |
| `SANITY_API_READ_TOKEN` | Viewer token, for live preview (added by the Sanity integration) |

Publishing needs a rebuild: create a Deploy Hook (Settings > Git), then run
`VERCEL_DEPLOY_HOOK_URL=<hook> npx sanity blueprints deploy`. Pass the variable on every later deploy,
or the webhook is removed.

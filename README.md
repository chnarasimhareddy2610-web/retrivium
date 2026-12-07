# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Deploying to Vercel

The app is a single-page React + Vite build, so it deploys as static files. `vercel.json`
contains an SPA rewrite that sends unknown paths to `/index.html`, which is what lets
`/dashboard`, `/claims`, `/browse` and `/security` survive a direct visit or a browser
refresh. Hashed files under `/assets` are still served as normal static assets.

### Build settings

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Output directory | `dist` |
| Install command | `npm ci` |
| Node.js version | 20.19+ or 22.12+ (pinned in `package.json` `engines`, required by Vite 8) |

Vercel usually detects Vite automatically; set the values above if it does not.

### Environment variables

Both variables are read at build time and must be configured in the Vercel project's
environment settings (Project → Settings → Environment Variables) for the Production and
Preview environments. Do not commit them; `.env.local` is for local development only.

| Variable name | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable (anon) key |

Values are never stored in this repository — copy them from your own Supabase project
settings and enter them directly in Vercel.

### Supabase Auth redirects

In the Supabase dashboard, open Authentication → URL Configuration and set:

- **Site URL**: the deployed origin, e.g. `https://<your-project>.vercel.app`.
- **Redirect URLs**: add that origin plus `/**` (and any preview or custom domain you use),
  so signup confirmation links return to the deployed app instead of localhost.

Supabase storage (`item-images`) and the database migrations need no Vercel-side
configuration; they live in the Supabase project.

# HMM Spielberechtigungsprüfung

A web app for checking a player's eligibility to play for a Hamburger Mannschaftsmeisterschaft (HMM) team. It loads season-specific ranking and appearance data and evaluates the relevant eligibility rules.

## Requirements

- Node.js 24
- npm

## Run locally

Install the locked dependencies and start the development server:

```sh
npm ci
npm run dev
```

Open the app at `http://localhost:5000`. The server also accepts the port provided in the `PORT` environment variable.

## Test and build

Run the automated tests:

```sh
npm test
```

Create the production build:

```sh
npm run build
```

Run the app in production mode after building:

```sh
npm start
```

The production server serves the built frontend and API from the same process. It listens on `PORT` when set, or port `5000` otherwise.

## Publish on Replit

The project is configured for a Replit **Autoscale** deployment. Its deployment settings are in the `[deployment]` section of `.replit`:

- Build: `npm ci && npm run build`
- Run: `npm start`

To publish:

1. Open the project's **Publishing** tool.
2. Confirm the deployment target is **Autoscale** and the build and run commands match the settings above.
3. Click **Publish** and wait for the build and health checks to finish.
4. Open the production URL shown by Replit.

Publishing installs from `package-lock.json`, builds the frontend, and starts the production server. If publishing fails, check the build and deployment logs in the Publishing tool. After changing application code, publish again to deploy the new version.

## Data notes

- The season field selects which HMM season's data to load; the default is 2026.
- Older seasons use the HMM archive. The 2021 HMM season was cancelled and has no season data.
- Live ranking and appearance data depend on the Hamburger Schachverband's public sources. A season whose source cannot be loaded is reported as unavailable; it is not silently replaced with 2026 data.
- The 2026 ranking seed is bundled with the app for offline fallback.
- No database or application secret is currently required.

# Blindvine

A warm, private-by-design front-end prototype for a blind wine tasting club.

## Run locally

Open `index.html` in a browser, or serve this folder with any static file server. The first screen is the public welcome page; no tasting-night data is rendered while signed out.

The interface includes a seeded tasting-night preview and working local flows for the lobby, room PINs, host approvals, wine submissions, bag mapping and sorting, guesses, per-bag reveal/locking, scoring, guest management, and profile names. Local state is stored in this browser's `localStorage`.

### Prototype limitations

This repository contains no identity provider, server, database, or AI service. The Microsoft, Facebook, Apple, and Google buttons intentionally explain that OAuth must be configured; they do not sign users in. For visual/local preview only, open the browser console and run:

```js
blindvinePrototype.demoLogin()
```

For a guest view, pass a seeded user ID such as `clara`, `julian`, or `ines`.

The seeded accounts and browser-stored data are demonstrations, not real authentication or authorization. Client-side checks and `localStorage` cannot protect private event data from other users. Before using real guests or wines, replace the prototype state with a backend that enforces identity, event membership, host/master permissions, bag reveal visibility, guess locking, and scoring on every request. Connect a configured OAuth/OIDC provider (without email/password flows) and a server-side wine-note lookup/generation service. Keep wine details and guesses private in API responses until the applicable owner-only or reveal conditions are satisfied.

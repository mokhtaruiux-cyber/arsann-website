# ARSANN controlled beta (ARS-175, master plan §47.10)

The beta is the release candidate, built exactly as production would be built with films on, served from its own GitHub Pages site. The
production site (`https://mokhtaruiux-cyber.github.io/arsann-website/`, branch `main`) is not touched, and the beta can be removed at any
time without affecting it.

**Nothing in this folder has been created or published.** Every step below that creates a repository, a release, a collector or a
deployment waits for the owner's approval.

## What testers get

- **The site:** `https://mokhtaruiux-cyber.github.io/arsann-beta/en/` and `/ar/`.
  - HTTPS, ordinary mobile data or Wi-Fi, no USB and no browser settings.
  - The automatic A/B/C choice is on, with no address switches.
  - Films are served from the beta's own origin, fetched at build time from the versioned GitHub Release packages, which is the intended
    production path.
- **The questionnaire:** `https://mokhtaruiux-cyber.github.io/arsann-beta/feedback/`, sixteen short questions and an optional comment, in English and Arabic.
  - It is a separate page; the cinematic site has no link or button for it. Send it with the invitation.
- **Search engines:** the beta site has `robots.txt` `Disallow: /`.

## What is measured, and what is not

`src/lib/beta/telemetry.ts` measures only in a beta build, one record per visit. It covers:
- the configuration and the device class;
- the codec;
- per-scene page FPS and slow frames;
- gate waits;
- WebGL losses and recovery;
- film and asset errors;
- transfer by kind;
- Web Vitals;
- the last scene reached.

It never records names, e-mail, location, the referring page, cookies, or any identifier that outlives the page. A browser that sends
Do Not Track or Global Privacy Control sends nothing. The questionnaire has no contact fields and asks testers not to write personal
details.

**Owner to confirm:** whether the invitation needs a privacy notice for the testers' jurisdiction. A draft is in the invitation text below.

## Collector: pick one

1. **Google Apps Script and a Google Sheet** (no server). Paste `collector.gs` into the sheet's Apps Script, deploy it as a web app
   ("Execute as: Me", "Anyone"), and use its `/exec` URL. Google does not pass the sender's IP to the script.
2. **Any HTTPS host running `scripts/beta/collector.mjs`.** It writes JSON lines with the arrival hour only, no IP and no headers.

## Setup commands

Run these after approval, as the repository owner.

```bash
# 0. The beta workflow checks the website out from GitHub: it builds the published commit on main. Never push the local
#    development branch: its history holds private captures.
# 1. The film packages, one GitHub Release per film version (see docs/audit/2026-12-17-rc/RELEASE_CANDIDATE.md §Film packages)
# 2. The beta repository and its Pages site
gh repo create mokhtaruiux-cyber/arsann-beta --public --description "ARSANN beta (controlled testing)"
git clone https://github.com/mokhtaruiux-cyber/arsann-beta.git /tmp/arsann-beta && mkdir -p /tmp/arsann-beta/.github/workflows
cp deploy/beta/beta-pages.yml /tmp/arsann-beta/.github/workflows/beta-pages.yml
cd /tmp/arsann-beta && git add . && git commit -m "Beta deployment workflow" && git push -u origin HEAD
gh api -X POST repos/mokhtaruiux-cyber/arsann-beta/pages -f build_type=workflow
gh variable set ARSANN_FILMS_BASE --repo mokhtaruiux-cyber/arsann-beta --body "https://github.com/mokhtaruiux-cyber/arsann-website/releases/download/film-{id}-{version}"
gh variable set BETA_METRICS_URL --repo mokhtaruiux-cyber/arsann-beta --body "<collector URL>"
# 3. Deploy the release candidate as the beta
gh workflow run beta-pages.yml --repo mokhtaruiux-cyber/arsann-beta -f ref=main
```

**Rollback:**
- Run the workflow again with an earlier ref.
- Or disable the beta: `gh api -X DELETE repos/mokhtaruiux-cyber/arsann-beta/pages`.

## Reading the results

Each visit is counted once. Page FPS is the browser's frame rate, not the films' distinct frames.

```bash
node scripts/beta/report.mjs visits.jsonl feedback.jsonl --out beta-report.md   # or the Sheet's tabs exported as CSV
```

## Testing it locally

```bash
node scripts/beta/collector.mjs 3390 /tmp/beta-data &
BASE=/arsann-beta FILMS=1 BETA=http://localhost:3390/ scripts/perf/build.sh beta-local
node scripts/perf/serve.mjs $TMPDIR/arsann-builds/beta-local 3306 /arsann-beta
```

## Invitation text (draft)

> Thank you for helping us test the new ARSANN website before its release. Please open
> https://mokhtaruiux-cyber.github.io/arsann-beta/ on your phone or computer, scroll through the whole story, try the Menu and the language
> switch, then answer the short questionnaire at https://mokhtaruiux-cyber.github.io/arsann-beta/feedback/ (about three minutes).
> The test site records anonymous technical measurements only: how your device displayed the story, how smooth it was, loading times and
> errors. No names, contact details, locations or identifiers are collected.

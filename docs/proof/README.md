# Proof

Real output, captured on 28 Dec 2026. Local paths are shortened, and each file says what was cut.

| File | What it shows |
| --- | --- |
| `01-plugin-install.txt` | The official `aws-core` plugin installed in Claude Code, project scope. The install is also recorded in `.claude/settings.json` |
| `02-plugin-list-and-details.txt` | Plugin enabled, version 1.4.0, with `aws-amplify` in its skill list |
| `03-skill-session.txt` | A Claude Code session in this repo calling the `aws-core:aws-amplify` skill, the reference files it read, and its full answer |
| `04-amplify-adapter-local-build.txt` | Amplify's own Next.js adapter building this app on a laptop |
| `05-deploy-attempt.txt` | First deploy attempt. It stopped at missing AWS credentials, and nothing was created |
| `05-aws-sign-in-screen.jpg` | The AWS sign-in screen where the deploy stopped |
| `06-aws-free-plan.txt` | After sign-in: the AWS account is on the free plan and Amplify answers in Mumbai, with no apps yet |
| `07-amplify-preview-deploy.txt` | The first successful deploy, and the public URL answering with no sign-in |
| `08-live-preview-phone.jpg` | The first live preview at phone size, in a browser with no AWS sign-in |
| `09-journey-deploys.txt` | Four deploys of the sample bill journey, why each one was needed, and the account still on the free plan |
| `10-live-journey.txt` | The full journey passing 37 checks on the public URL, with QR codes scanned from screenshots |
| `11-live-home.jpg` to `14-live-settled.jpg` | Screenshots from that same run |
| `15-photo-cleanup.jpg` and `.txt` | Two test photos before and after the app cleans them up, and what the reader makes of each |
| `16-photo-first-look.txt` | The reader's first try at six photos it had not been built on. It got 3 of 6 bills right |
| `17-photo-second-look.txt` | After fixes, its first try at six more new photos. It got 5 of 6 right |
| `18-photo-all.txt` | All 18 test photos after the last fixes. Not a fair score, because the photos were used to find the faults |
| `19-local-journey.txt` | The full journey passing 56 checks on a laptop, photos included. Not the live site |
| `20-local-check.jpg` to `23-local-who.jpg` | Screenshots from that same run |
| `24-photo-deploy.txt` | The deploy that added photo reading, and the account still on the free plan |
| `25-live-photo-journey.txt` | The same 56 checks passing on the public URL |
| `26-live-photos.txt` | All 18 test photos read on the public URL |
| `27-live-check.jpg` and `28-live-photo-qr.jpg` | Screenshots from the live run |
| `29-production-deploy.txt` | The first production deploy, and the account still on the free plan |
| `30-production-journey.txt` | The 56 checks passing on the production address |
| `31-production-photos.txt` | All 18 test photos read on the production address |
| `32-production-home.jpg` | The production home page at phone size, with no sign-in |
| `33-polish-checks.txt` | Unit tests, types, lint, accessibility and the slow phone timing for the polished build, on the laptop |
| `34-polish-journey.txt` | The 61 checks passing on the polished build, on the laptop |
| `35-polish-photos.txt` | All 18 test photos read by the polished build, on the laptop |
| `36-iphone-simulator.jpg` | Photo to QR in Safari, in the iPhone 16 Plus simulator, on the laptop's copy. Not a real phone |
| `37-polish-deploy.txt` | The polished version deployed to preview and production, every address open, and the account still on the free plan |
| `38-polish-live-journey.txt` | The 61 checks passing on production |
| `39-polish-live-photos.txt` | All 18 test photos read on production, and the slow phone timing |
| `40-rupee-checks.txt` | Unit tests, types, lint, accessibility and the 61 journey checks after the rupee sign fix, on the laptop |
| `41-rupee-photos.txt` | Both sets of new bills with ₹ on the first try, misses included, then all 30 test photos after the last fixes, on the laptop |
| `42-rupee-photo.jpg` | A made-up bill with ₹, and what the app read from it, on the laptop |
| `43-rupee-deploy.txt` | The rupee sign fix deployed to preview and production, every address open, and the account still on the free plan |
| `44-rupee-live-journey.txt` | The 61 checks passing on production |
| `45-rupee-live-photos.txt` | All 30 test photos read on production, the one miss included, and the slow phone timing |
| `46-question-checks.txt` | Unit tests, types, lint, accessibility, the 66 journey checks and the photo results after the split screen was turned round, on the laptop |
| `47-question-before-after.jpg` | The split screen before, from the live site, and after, on the laptop |
| `48-question-deploy.txt` | The new split screen deployed to preview and production, every address open, and the account still on the free plan |
| `49-question-live-checks.txt` | The 66 checks, all 30 test photos and the slow phone timing on production, the one photo miss included |
| `50-live-table-rules.txt` | 41 rules of the live table database, tested as a stranger. On a laptop, not deployed |
| `51-live-table-phones.txt` | 35 checks with several phones at one table, and the older 66 with and without a database. On a laptop, not deployed |
| `52-real-bills.txt` | 24 photos of real bills, 8 read fully right, every miss listed |
| `53-live-table.jpg` | The code, a friend, the payer and the pay button, from the run in file 51 |
| `54-live-table-deploy.txt` | The two deploys that added the database, and the account still on the free plan |
| `55-live-table-production.txt` | 35 live table checks and 40 database rules passing on production |
| `56-live-table-journey.txt` | The 66 journey checks and 30 test photos on production, and the 24 real bills on the preview |
| `57-live-table-production.jpg` | The code, a friend, the payer and the pay button, from the production run |

The test photos are drawings of made-up bills, made in Chrome by `tests/photos/make.mjs`. None came from a camera.

## What the skill told us, and what we did

| Skill guidance | Source file | Result |
| --- | --- | --- |
| A project with no Amplify files uses Gen 3 | `SKILL.md` | Gen 3, `aws amplifygen3` commands only |
| Next.js 16.2 or later builds with no upgrade warning | `getting-started.md` | Next.js 16.5.3 |
| Scaffold with `--no-cache-components` to keep pages prerendered | `getting-started.md` | Done, every page is static |
| The build command is the adapter, and `output_directory` is `.amplify` | `getting-started.md` | Used for the first two deploys, then replaced by the next row |
| A Next.js static export needs no adapter, and its output is `out` | `getting-started.md` | In use now. It fixed page moves that reloaded the whole page |
| Static hosting needs `routes` and `spa_fallback` for addresses that match no file | `core-routes.md` | Both set in `amplify.jsonc`, after direct links gave a 404 |
| Deploy goes to preview by default, production needs the owner's yes | `SKILL.md`, `deployment-deploy.md` | Asked first. The owner said yes, and production went live on 28 Dec 2026 |
| The build role has broad AWS access | `SKILL.md` | Few dependencies, lock file kept in the repo |
| Adding a backend drops `routes`, put them back | `backend-add.md` | Put back, with the comments. A test checks the routes |
| Row level security on every table, functions with an empty `search_path`, no default grants | `backend-auth-grants-rls.md` | Done, and the tables sit in a schema the Data API does not serve |
| A static bundle gets the backend address through Next.js `env` | `backend-page-with-login.md` | Done in `next.config.ts` |
| `amplify.jsonc` has no headers setting, and a static site cannot set response headers | `core-routes.md` | Accepted for now. A content security policy can go in a meta tag, tested with OCR |

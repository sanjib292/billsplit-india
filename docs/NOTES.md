# Build notes

Raw material for the article. Newest day first. Facts only, no polish.

## 28 Dec 2026: scaffold and skill proof

### Decisions

- **Amplify Gen 3, not Gen 2.** The skill's first rule picks Gen 3 for a project with no Amplify files. The free Basic plan covers it.
- **The toolkit that counts is `aws-core`.** AWS has two similar plugins. The rules name the AWS Agent Toolkit, so we installed `aws-core@claude-plugins-official`, which contains the `aws-amplify` skill. The separate `awslabs/agent-plugins` Amplify plugin is a different project.
- **`amplify.jsonc` was written by hand** from the skill's reference, because `aws amplifygen3 create` writes it only after signing in.
- **Money is whole paise.** The formatter throws on fractions, so rounding bugs fail loudly.
- **A test blocks em dashes** in app code, so the copy rule cannot slip.
- **Look:** the maroon folder a bill arrives in, a white thermal slip with a torn edge, saunf green as the accent.

### First deploy

- Live preview: https://preview-72qg--billsplit-india.amplify.app
- One command created the app, its access roles and the site. Amplify built it in 18 seconds and deployed it in 9.
- The free plan showed $100 of credits before and right after the deploy.
- Production has not been deployed. That waits for the bill journey.

### Aha moments

- **The free plan pauses, it does not bill.** That makes zero spend safe, but a paused site would fail the pass or fail live check. Builds use the same monthly compute allowance as the site (5 vCPU-hours on the pricing page, 28 Dec 2026). So: build on the laptop first, deploy rarely, keep every page static.
- **Amplify's build can be tested with no AWS account.** `npx @aws-amplifygen3/adapter-nextjs` ran on the laptop and produced the full deploy package before we had any sign-in.

### What broke

- Homebrew's AWS CLI 2.44.8 crashed on macOS 26.2 with a missing `libexpat` symbol. AWS's own installer worked, with no admin password.
- A plugin installed during a Claude Code session is not visible to that session. A new session in the repo could call the skill.
- The first recorded skill session failed because the default model setting was not accepted. Naming the model fixed it. Only the working run is in `docs/proof`.
- Vitest 5 would not install next to the Node 20 types that `create-next-app` adds. Moving to the Node 24 types fixed it, and matches Amplify's build machine.
- **The first deploy attempt stopped at AWS sign-in.** There was no AWS account yet. One was opened later the same day, on the free plan.
- `aws signup` gave up waiting while the identity check was being done in the browser. The sign-up still finished, and a fresh `aws login` connected the laptop.

### For the submission check

Read from the official Rules and About tabs on 28 Dec 2026:

- The repo needs an OSI approved licence. MIT is in place.
- The video must say the competition's name out loud, and its description must start with `#AWSAmplifyCompetition`.
- The video must not show third party trademarks without permission. Sample bills should use made up restaurants, and the app should avoid UPI app logos.
- The article must cover the overview, an aha moment, a tip, what we learned and would change, the running cost, the category and all three links.
- One entry per person. The AWS Builder Center page showed "Sign in" in Chrome, so joining the hackathon is not confirmed.
- The app must stay live through judging, which ends 12 Feb 2027. Finalists get one week to revise.

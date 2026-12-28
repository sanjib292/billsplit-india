# Build notes

Raw material for the article. Newest day first. Facts only, no polish.

## 28 Dec 2026: sample bill journey

Live and tested: https://preview-72qg--billsplit-india.amplify.app

### Decisions

- **Pick a person, then tap what they had.** The other way round, tapping an item and choosing names from a list, takes more taps on every item. Here one tap marks the bill like a highlighter.
- **People are sugar coated saunf.** Each friend is one of the colours in the dish that comes with the bill. Names always show too, so colour is never the only clue.
- **The bill is the interface.** The app has no separate form. You mark the printed slip.
- **Tax and tip follow food, not heads.** Someone who only had a lassi should not pay tax on the butter chicken.
- **Tip is in rupees, not percent,** with quick picks for none, 50, 100 and 200.
- **Each friend's slip shows its own maths,** line by line, and the lines add up to their total.
- **Settled remembers the amount.** If the bill changes after someone pays, their share reopens and shows what they paid before.
- **The payer has no QR.** They paid at the table.
- **The demo UPI ID is `billsplit.demo@example`.** Any name on a handle that banks or apps really use could belong to a real person. `example` is not a handle we know of.
- **The app says it cannot see the bank account.** Marking someone settled is the payer's word, not proof of payment.
- **Restaurants are made up.** A web search on 28 Dec found no restaurant with these three names. One idea, Nimbu Mirchi, was dropped because a real place uses it. This was a web search, not a trademark search.

### Aha moments

- **An equal split was not equal.** The total was exact, every unit test passed, and the first full run in a browser still showed six people sharing everything at 571.30, 571.26, 571.24 and 571.20. Each rounding step was fair alone, but the odd paisa kept landing on the same people. Now the odd paisa goes to whoever has lost the most so far, and all six pay 571.25.
- **It worked everywhere except live.** 36 of 36 checks passed on the laptop. On Amplify one failed: with browser storage blocked, moving to the QR page lost the split. The cause was that Amplify's Next.js adapter answered page data requests with the full HTML page, so every page move was a reload. Saved data had been hiding it.
- **Deleting the server fixed it.** Every page was already static, so a static export was enough. The build went from 23 seconds to 7, and no server is left to use up the free allowance.

### What broke

- After the switch to a static export, `/bill/dhaba` opened from a link gave a bare "Not Found" for about two and a half minutes on the preview. Static hosting does not try `.html` for a clean address. Each page now has a line in `amplify.jsonc`, and a test keeps that list in step with the sample bills.
- An unknown address now shows our own page with a way back, but with status 200, not 404. That is how Amplify's `spa_fallback` works.
- The keyboard focus ring was nearly invisible on maroon. It is white there now.
- An accessibility scan with axe found two faults on the QR page. Both are fixed, and four screens now scan clean.

### Known limits

- **No real payment has been tried.** The QR codes scan back to the exact link, but nobody has scanned one with a UPI app. Do this once with your own UPI ID before recording the demo.
- Bills with alcohol carry a different tax on those items. The app spreads all tax over all food.
- An item is shared evenly. Two naans for one person and one for another cannot be set yet.
- The timing below is from a script that pauses 1.2 seconds between taps. No first time user has been timed yet.

### Numbers for the article

- Sample bill to first QR: 10 taps, about 20 seconds.
- 120 unit tests, including 5,000 random bills and splits that each add up to the paisa.
- 37 checks on the live site, with every friend's QR scanned from a screenshot.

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

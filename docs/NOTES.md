# Build notes

Raw material for the article. Newest day first. Facts only, no polish.

## 28 Dec 2026: published and entered

- Video: https://youtu.be/hCKYCnA2Hv4. 46 seconds, an AI voice and music made for it. The description says the voice is AI generated.
- Article: https://builder.aws.com/content/3O6kqkVRVjaqZXxJfrI8TUjQUuO/the-friend-who-pays-the-restaurant-bill-should-not-chase-everyone-after
- Contest project: https://builder.aws.com/project/3O6lLeT3lSr1rRLaU5GP5KebJzC/billsplit-india-everyone-taps-what-they-ate-everyone-pays-their-own
- The article editor refused a picture linked from GitHub ("Failed to save"). Pictures have to be uploaded to Builder Center.
- The project page does not turn plain web addresses into links. Each one had to be written as a link.

## 28 Dec 2026: friends on their own phones

Live and tested: https://billsplit-india.amplify.app

- Preview first, then production with the same commit once the preview passed. The first deploy created the free database and applied the migration in 22 seconds.
- On production, all 35 live table checks, 40 database rules and 66 journey checks pass.
- Safari was checked in the iPhone simulator on the laptop's copy, not on the live site.

We read all 291 public entries. None splits a restaurant bill, and ours used AWS only to host files. So we built one more thing, and only one: the payer shows a code, and each friend taps what they had on their own phone.

### Decisions

- **Send changes, not the bill.** Each phone sends "Asha had the dosa", never a whole copy. Two people tapping at once then cannot undo each other.
- **Functions only.** The browser cannot read or write a table. It calls seven database functions. Anyone with the link can look and join, but every change needs a key.
- **Phones ask every 3 seconds.** Amplify has no live connections. Asking also keeps the free database awake, so a phone that is put away stops asking.
- **No sign-in, and password sign-in is switched off.** Friends at a restaurant will not make an account.
- **Say it before doing it.** The app promised that names never leave the phone. The sheet now says what goes online, before the payer agrees.

### What broke

- **Tonight's bill nearly went to last night's friends.** All photo bills share one place on the phone, so scanning a new one with a table still open would have shown it to the last table. Each photo now has a table of its own, and a test checks it.
- **A friend who had paid could be asked for the whole amount again** if the payer moved a dish afterwards. The app now says to settle the difference.
- **Closing a table with no signal looked as if it had worked.** It now stays open and says why.
- `aws amplifygen3 local backend add` rewrote `amplify.jsonc` without its comments, `routes` and `spa_fallback`. We put them back. The routes test would have caught it.

### How well it reads real bills, honestly

Every photo until now was a drawing made to look like a phone photo. So we tried real ones: 24 photos from the public CORD v2 test set (Clova AI, CC BY 4.0). They are from Indonesia, with the shop's name blurred. We tuned on other bills from the same set, never on these.

| 24 real bills | Before | Now |
| --- | --- | --- |
| Every dish price right | 3 bills | 8 bills |
| Dish prices right | 12 of 84 | 46 of 84 |
| Refused as unreadable | 19 bills | 9 bills |
| Said a wrong bill adds up | 0 | 0 |

- **Why it failed:** it judged the whole page. A logo or a blurred header was enough to refuse a clear bill. It now judges only the lines with food on them.
- **Then it lost first digits:** 19,000 became 9,000, because one odd character was taken for a rupee sign. It now needs to see the sign twice.
- It is still far from good. The honest promise is that it never hides a doubt, not that it always reads.

### Aha moment

- **Our own drawings scored 29 of 30 while real bills scored 3 of 24.** We had tested the reader on our idea of a bill.

### Not tested

- A real payment in a UPI app. The QR and the pay button ask for the right amount and ID, but nobody has paid with them.
- A real table of friends. The live tables so far are several phones run by a test.
- A real camera photo of an Indian bill.

### Numbers for the article

- 35 checks with up to four tables open at once, and 41 on the database's rules.
- 248 unit tests, and 66 checks of the one-phone journey.

## 28 Dec 2026: one question at a time

Live and tested: https://billsplit-india.amplify.app

- Preview first, then production with the same commit once the preview passed. Each built in 8 seconds.
- On production, all 66 journey checks pass, a sample bill reaches its QR in 28 seconds, and the 30 test photos give the same result as before.
- Safari was checked in the iPhone simulator on the laptop's copy, not on the live site.
- Still the free plan, with $120 of credits before and after.

### Decision

- **Pick the item, then who had it.** The first version worked the other way round: pick a person, then tap what they had. The owner used it and said it took a while to understand. The bill fills the screen, so people tap an item first, and the app silently gave it to them.
- The bill now opens with a question, "Who had Paneer Tikka?", and the names are the answers. "Next item" moves on. There is nothing to learn first.
- We had rejected this order because we expected more taps. The same split still takes 10 taps from the home page to the QR codes. Giving one person many items does take more taps than before.
- **Taken away:** the amount under each name and "No one yet" on every row. Instead, the question shows what the item costs each person, and everyone's share appears once every item has someone.

### What broke

- **Safari left parts of the panel unpainted.** Each row grew when it got its first name, which moved the panel, and Safari repainted only a slice of it. Chrome never showed it. Rows now keep one height, and the bill no longer jumps.
- **An early tap could have landed on the wrong item.** Taps made before the page is ready were all played back at once, so a name went on the first item and not the one just tapped. They are now played one by one.

### Not tested

- Nobody new has tried this order yet. One friend with a sample bill and no help would tell us more than any script.
- With so many names on one item that they need a second line, the row still grows, and Safari may leave a part unpainted until the next tap.

## 28 Dec 2026: the rupee sign

Live and tested: https://billsplit-india.amplify.app

- Preview first, then production with the same app code once the preview passed. They built in 9 and 7 seconds.
- On production, the bill that had failed reads fully right in 1.5 seconds. All 61 journey checks pass, and the 30 test photos give the same result as on the laptop.
- Still the free plan, with $120 of credits before and after.

### What broke

- **The first bill we did not draw ourselves failed on the live site.** Every price had ₹ in front of it. The English reader has never learned that sign and read it as a 3, so ₹538.00 became 3,538.00. The PIN code in the address became a dish costing 7,93,531 rupees.
- No wrong money was asked for. The app said the lines were ₹8,14,531 too much and would not split the bill. But the bill was useless without retyping it.
- **None of our 18 test photos had a ₹ on it.** That is why every test passed.
- One journey check failed on the preview, so production waited. The app was fine: it showed "Stop reading" within 1 millisecond, but the busy test program could be almost 4 seconds late to press it, and a photo is read in under 3. A second check had the same weakness. Both now hold the page's files back until the tap is made, and both were shown to fail when the tap is left out.

### What we fixed

- The reader gives two clues. A sign read as a digit is a little less sure than the digits after it. A sign swallowed by the first digit makes that digit look twice as wide.
- The app looks at all the amounts on the bill before deciding that it uses ₹ at all, so a price that really starts with 3 keeps its 3.
- When more than one reading could be right, it keeps one that matches the total with CGST equal to SGST. Lines the total cannot settle are marked for a look.
- An address with a PIN code is no longer a dish, "2 x Dosa" is read as two dosas, and the date is found further down the bill.

### How well it reads ₹, honestly

Twelve new bills with ₹ were drawn, in two sets. Each set was drawn after the code it first tested.

| Test | Bills with every amount right | Lines right |
| --- | --- | --- |
| First ₹ set, first try | 1 of 6 | 27 of 34 |
| Second ₹ set, first try, after a better fix | 5 of 6 | 22 of 23 |
| All 30 test photos after the last fixes | 29 of 30 | 156 of 156 |

The second row is the fair one. The last row includes photos used to find the faults. The one bill still wrong there loses its packing charge in a crease, and the app says ₹30 is missing.

The bill that failed now reads fully right, in Chrome and in Safari in the iPhone simulator. It is not in this repo because it has a name and a phone number on it.

### Aha moment

- **Our tests agreed with us because we drew them.** The most common character on an Indian bill was missing from all of them, and one outside bill found it in seconds.

## 28 Dec 2026: polish

Live and tested: https://billsplit-india.amplify.app

- Preview first, then production with the same commit once the preview passed. They built in 15 and 18 seconds.
- On production, all 61 journey checks and all 18 test photos pass, and a sample bill reaches its QR in 26 seconds.
- On a slow phone, the first photo takes about 29 seconds on production, and the early tap is kept.
- Still the free plan, with $120 of credits before and after.

We measured the live site first, so the work went where a visitor would notice it. Lighthouse already gave 100 in every category on the home, photo and sample bill pages, so nothing was changed for the score.

### What we fixed

- **Taps on a slow phone were lost.** With slow 4G and a processor slowed 4 times, the page showed after about a second, but its buttons worked only after 2.8 seconds. A tap in between did nothing. A small script now holds early taps and plays them once the page is ready.
- **The reader's download showed no progress.** On that slow phone it takes about 20 seconds. The photo now fills from the top as the files arrive, and the title says what is happening.
- **In Safari on an iPhone, a photo bill opened at the bottom.** The name box took focus, and Safari scrolled down to it, past every dish. Chrome never did this. The bill now opens at the top, and returns to the first dish after the names are added.
- **An open line could be lost.** "Split this bill" stayed in reach while a line was still being edited, and pressing it dropped the edit. On a phone it now steps aside until the line is saved or cancelled.
- **A shared link had no picture.** It now shows the headline and the three bills, and an iPhone home screen gets a proper icon.
- **The practice photo is shown before it is read,** so it is clear that a tilted, shadowed photo goes in.

### Aha moments

- **A perfect score did not mean it worked.** Lighthouse gave 100 to a page whose buttons did nothing for the first seconds, and to one that opened in the wrong place on an iPhone. Using the app slowly, and in Safari, found both.

### What broke

- We first tried handing the reader its language file directly. Version 7 of the library mistakes the data for a file name. Now the app downloads the files itself to show progress, and the library finds them in the browser's cache. The server log shows each file sent once.
- One browser check timed out when ten windows read photos at the same time. The suite now runs six at a time.

### Not solved or not tested

- Safari was tested in the iPhone 16 Plus simulator (iOS 18.5), not on a real iPhone.
- In one of four tries in the simulator, the first tap on the name box did not take. We could not repeat it and do not know the cause.
- One item cannot be split unevenly, such as two naans for one person and one for another.

## 28 Dec 2026: production

Live and tested: https://billsplit-india.amplify.app

- This is the link for the submission, the article and the video. It opens with no sign-in.
- One command, `aws amplifygen3 deploy -e production`. It built in 19 seconds and was live in 23.
- It is the same code as the preview tested just before. All 56 journey checks and all 18 test photos were run again on the production address and passed.
- The clean address with no random letters comes with production. Only the preview address has them.
- The account was on the free plan with $120 of credits before and after.
- To keep the site up until judging ends on 12 Feb 2027, deploy to preview first, and to production only when the preview passes. The free plan pauses a site that runs out of its monthly allowance.

## 28 Dec 2026: reading a real photo

Live and tested: https://preview-72qg--billsplit-india.amplify.app

### Decisions

- **The photo is read on the phone.** Nothing is uploaded, no key is needed, and a reading costs nothing however many people use it. The journey test fails if the app sends anything to another site or posts anything at all.
- **Tesseract.js, not PaddleOCR.** Both were tried on the same test photos. PaddleOCR needed about 25 MB, took 1.5 to 2.7 seconds a photo and mixed up the order of rows on tilted slips. Tesseract needs about 4.5 MB when compressed and took 0.3 to 0.8 seconds.
- **We serve the reader's files ourselves.** By default the library fetches them from a public CDN.
- **The payer always checks before splitting.** Tapping a line opens it beside its strip of the photo. A bill cannot be split until its lines add up to its total.
- **No dead ends.** If a photo cannot be read, the payer can try another, type the bill in, use a practice photo or go back to the samples.
- **The practice photo is really read.** It is a drawing we made, and pressing the button runs the same reader as any other photo. There is no stored answer.
- **Gibberish is refused.** If the reader is unsure of more than a third of the characters, the app says it found no bill, and does not invent dishes.
- **Friends are added in one go,** as names with commas. The samples come with friends, but a real bill starts with nobody.

### Aha moments

- **The photo was the problem, not the reader.** Straight from a creased, shadowed photo, the reader gave "Chil Paneer pf r". The app now finds the paper, straightens it and divides out the light first, and the same reader gives "Chilli Paneer 1 310.00 310.00". See `15-photo-cleanup.jpg` and `.txt`. The clean-up takes about 0.15 seconds.
- **A bill can check itself.** Quantity times rate has to equal the amount, and the lines plus tax have to equal the total. When one digit is unclear, the app tries the other reading and keeps it only if the whole bill then adds up. It also marks that line for a look.
- **CGST and SGST are always the same,** so if one is unreadable the other gives it back, again only if the total then agrees.

### What broke

- **A stricter rule for finding the edge of the paper erased print that was only in shadow.** The rule was undone. Now a second, gentler look handles deep shadow, and only runs when the first one does not add up.
- **The first blind test was humbling.** After 6 out of 6 on our practice photos, 6 new and harder ones gave 3 out of 6. A sideways photo and a faded one came back as nonsense dishes with prices. That led to the gibberish check, darkening faint ink, and trying other ways up.
- Darkening all print made clear photos worse. It is now measured, so only faint ink is darkened.
- Quantity and rate ran together, so "3 35.00" was read as "335.00". The amount of 105.00 gives it away, because 3 times 35 is 105.
- The "x" in "2 x 420.00" was read as "xX" and became a dish called XX.
- The title on the reading screen was marked as a status message, which hid it from screen readers as a heading. The browser test caught it.

### How well it reads, honestly

All 18 test photos are drawings of made-up bills, made in Chrome to look like phone photos. **No photo from a real camera has been tested.**

| Test | Bills with every amount right | Lines right |
| --- | --- | --- |
| Practice photos, used while building | 6 of 6 | 33 of 33 |
| First blind set, first try | 3 of 6 | 20 of 29 |
| Second blind set, first try, after fixes | 5 of 6 | 36 of 37 |
| All 18 after the last fixes | 18 of 18 | 99 of 99 |

The second blind set is the fairest number to quote. The last row is not a fair score, because those photos were used to find the faults. In the one bill it got wrong, the total was still right, but three rotis were read as one.

### Known limits

- Real thermal paper, real camera noise, stains, handwriting and bills in Indian languages are untested. The reader knows English only.
- Speed on a phone is unknown. On a laptop a photo takes about 1 to 2 seconds, and up to 5.4 when it is sideways or upside down.
- The first use downloads 4.4 MB. Amplify compresses the files; without that it would be 7 MB. On a slow connection that is a wait, and the samples need none of it.
- If a dish name is wrong but the numbers are right, the app says every line adds up. Names are for the payer to check.
- The photo is not saved, so after a reload the lines are still there but the strips of the photo are gone.
- One photo bill is kept at a time. The app warns before a new one replaces money still to be collected.

### Numbers for the article

- 201 unit tests, and 56 journey checks passing on the live site. All 18 test photos give the same result live as on the laptop.
- The deploy with photo reading took 18 seconds. Credits stayed at $120.
- Nine screens, from home to QR, scan clean with axe. That scan ran on the laptop, on the same code.

## 28 Dec 2026: sample bill journey

Live and tested: https://preview-72qg--billsplit-india.amplify.app

### Decisions

- **Pick a person, then tap what they had.** (Turned round later, see "one question at a time".) The other way round, tapping an item and choosing names from a list, takes more taps on every item. Here one tap marks the bill like a highlighter.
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
- Production waited for the full app. It went live later the same day.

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

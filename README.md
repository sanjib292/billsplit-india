# BillSplit India

One friend pays the restaurant bill. Then they spend a week chasing everyone else. BillSplit India fixes the second part: photograph the bill, tap who had what, and give each person a UPI QR for their exact share, with tax and tip split fairly.

Built for the AWS Amplify Your Ideas competition, category `#daily-life-enhancement`.

> **Status, 28 Dec 2026:** the full journey works live, with a photo of your own bill or one of three samples: tap who had what, split tax and tip, show a UPI QR for each person, and mark them settled.

| Link | Where |
| --- | --- |
| Live app | https://billsplit-india.amplify.app |
| Demo video | Not recorded yet |
| Article | Not published yet |

## Try it in under a minute

1. Open the live app and pick a bill. No sign-in is needed.
2. The app asks who had each item. Tap everyone who had it, then **Next item**. Tap any item on the bill to jump to it.
3. Tap the **Split equally** button for whatever is left.
4. Tap **Show QR codes**. Each friend gets a QR for their exact share, and you mark them settled as they pay.

To use your own bill, tap **Read my bill**. With no bill at hand, choose **Read our creased practice bill** there.

The UPI ID is a demo, `billsplit.demo@example`. `example` is not a UPI handle we know of, so the QR scans but a payment to it should fail. Type your own ID to collect for real. A payment in a real UPI app has not been tested yet.

## Run it

You need Node.js 22 or later.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. No keys, accounts or environment variables are needed.

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

`npm run dev` and `npm run build` first copy the text reader from `node_modules` into `public/reader`, which is not kept in Git.

`npm run journey:photos -- <url>` puts all 30 test photos through the app and compares the result with what is really on each bill. `npm run photos` draws those photos again.

`npm run journey -- <url>` walks the whole app in your installed Chrome at phone size, scans each QR from a screenshot, and checks the error states. Run `npm start` after a build to test it locally at http://localhost:3000.

`npm run share-pictures -- <url>` takes the picture shown when the link is shared, and the iPhone icon, from the running app.

## Deploy it to AWS Amplify

You need the latest AWS CLI v2 and an AWS account on the free Amplify Basic plan.

```bash
aws login
aws amplifygen3 app list
aws amplifygen3 app get --app billsplit-india
aws amplifygen3 deploy
aws amplifygen3 deploy -e production
```

In a new account, `app get` says the app does not exist yet. The first `deploy` creates it from [`amplify.jsonc`](amplify.jsonc) and prints a preview URL.

Amplify runs `npm ci` and `npm run build`, then serves the `out` folder. A new page needs a line under `routes` in `amplify.jsonc`, and a test fails if one is missing.

## How a photo becomes a bill

1. **Find the paper.** The app crops to the slip, straightens it, divides out shadows and darkens faded ink.
2. **Read it.** [Tesseract.js](https://github.com/naptha/tesseract.js) turns the picture into words, on the phone. The photo is never uploaded or saved.
3. **Check it with maths.** Quantity times rate has to match each amount, and the lines have to match the total. An unclear digit is repaired only when the whole bill then adds up, and that line is marked for a look.
4. **Spot the rupee sign.** The reader has never learned ₹ and often returns it as a 3. The app recognises the sign by how unsure or how wide that character is, and by what makes the bill add up.
5. **Let the payer fix it.** Every line can be tapped and compared with its strip of the photo. The bill can be split only once it adds up.

On six new test photos the first try got every amount right on 5 bills, and 36 of 37 lines. On six more with ₹ in front of the prices, it was 5 bills again, and 22 of 23 lines. The test photos are drawings made to look like phone photos. No photo from a real camera has been tested yet, and neither have handwritten bills or bills in Indian languages. The full results, including the misses, are in [`docs/NOTES.md`](docs/NOTES.md).

The code is in [`src/lib/photo`](src/lib/photo).

## How the split works

- Every amount is a whole number of paise. There are no decimals to drift.
- A shared item is split evenly between the people on it.
- Service charge, GST, round off and tip follow what each person ate, not a head count.
- When paise do not divide evenly, the odd paisa goes to whoever has lost the most to rounding so far. The shares always add up to the exact total, and people who had the same things end up at most one paisa apart.

The code is in [`src/lib/split.ts`](src/lib/split.ts), and its tests check 5,000 random bills and splits to the paisa.

## Architecture

| Part | Choice | State |
| --- | --- | --- |
| Hosting | AWS Amplify Gen 3, Basic plan | Live in production |
| App | Next.js 16 App Router as a static export, TypeScript, Tailwind 4 | Working |
| Money | Whole paise only, never decimals | Working |
| Bill reading | Tesseract.js in the browser, served from our own site, with our own clean-up and checks. Three built in sample bills as well | Working |
| Payment | One `upi://pay` QR per person, made in the browser with [uqr](https://github.com/unjs/uqr) | Working with a demo UPI ID |
| Ledger | Kept in the browser's storage on the payer's own device | Working |

The site is fully static. There is no server, database, account or tracking, so there is nothing to pay for per user, and names and amounts never leave the phone unless the payer shares a QR. Bill photos stay on the phone too. The first photo downloads the reader, which is 4.4 MB on Amplify.

## Cost to run

The target is $0 a month on the Amplify Basic plan. Basic pauses a resource when its monthly allowance is used up, it does not bill for it. See [Amplify pricing](https://aws.amazon.com/amplify/pricing/) for current allowances. The first thirteen deploys took about 160 seconds of build time in total. A build takes 7 to 18 seconds. Real monthly usage will be added closer to submission.

## Built with the AWS Agent Toolkit

The `aws-amplify` skill from the [AWS Agent Toolkit](https://github.com/aws/agent-toolkit-for-aws) guided the setup. Raw output is in [`docs/proof`](docs/proof), and decisions are in [`docs/NOTES.md`](docs/NOTES.md).

## Licence

[MIT](LICENSE). Tesseract.js and its engine are Apache 2.0, and their licence is copied beside the files the app serves.

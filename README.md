# BillSplit India

One friend pays the restaurant bill. Then they spend a week chasing everyone else. BillSplit India fixes the second part: photograph the bill, tap who had what, and give each person a UPI QR for their exact share, with tax and tip split fairly.

Built for the AWS Amplify Your Ideas competition, category `#daily-life-enhancement`.

> **Status, 28 Dec 2026:** the full journey works live with three sample bills: tap who had what, split tax and tip, show a UPI QR for each person, and mark them settled. Reading a photo of your own bill is not built yet.

| Link | Where |
| --- | --- |
| Live app | https://preview-72qg--billsplit-india.amplify.app (preview) |
| Demo video | Not recorded yet |
| Article | Not published yet |

## Try it in under a minute

1. Open the live app and pick a bill. No sign-in is needed.
2. Tap a person, then tap what they had. Tap an item for more than one person to share it.
3. Tap the **Split equally** button for whatever is left.
4. Tap **Show QR codes**. Each friend gets a QR for their exact share, and you mark them settled as they pay.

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

`npm run journey -- <url>` walks the whole app in your installed Chrome at phone size, scans each QR from a screenshot, and checks the error states. Run `npm start` after a build to test it locally at http://localhost:3000.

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

Amplify runs `npm ci` and `npm run build`, then serves the `out` folder. A new page needs a line under `routes` in `amplify.jsonc`, and a test fails if a sample bill is missing one.

## How the split works

- Every amount is a whole number of paise. There are no decimals to drift.
- A shared item is split evenly between the people on it.
- Service charge, GST, round off and tip follow what each person ate, not a head count.
- When paise do not divide evenly, the odd paisa goes to whoever has lost the most to rounding so far. The shares always add up to the exact total, and people who had the same things end up at most one paisa apart.

The code is in [`src/lib/split.ts`](src/lib/split.ts), and its tests check 5,000 random bills and splits to the paisa.

## Architecture

| Part | Choice | State |
| --- | --- | --- |
| Hosting | AWS Amplify Gen 3, Basic plan | Preview live |
| App | Next.js 16 App Router as a static export, TypeScript, Tailwind 4 | Working |
| Money | Whole paise only, never decimals | Working |
| Bill reading | Three built in sample bills. OCR in the browser is planned | Samples working |
| Payment | One `upi://pay` QR per person, made in the browser with [uqr](https://github.com/unjs/uqr) | Working with a demo UPI ID |
| Ledger | Kept in the browser's storage on the payer's own device | Working |

The site is fully static. There is no server, database, account or tracking, so there is nothing to pay for per user, and names and amounts never leave the phone unless the payer shares a QR. The plan is to keep bill photos on the phone too.

## Cost to run

The target is $0 a month on the Amplify Basic plan. Basic pauses a resource when its monthly allowance is used up, it does not bill for it. See [Amplify pricing](https://aws.amazon.com/amplify/pricing/) for current allowances. The first five deploys took about 64 seconds of build time in total. The current static version builds in about 7 seconds. Real monthly usage will be added closer to submission.

## Built with the AWS Agent Toolkit

The `aws-amplify` skill from the [AWS Agent Toolkit](https://github.com/aws/agent-toolkit-for-aws) guided the setup. Raw output is in [`docs/proof`](docs/proof), and decisions are in [`docs/NOTES.md`](docs/NOTES.md).

## Licence

[MIT](LICENSE)

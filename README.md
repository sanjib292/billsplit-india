# BillSplit India

One friend pays the restaurant bill. Then they spend a week chasing everyone else. BillSplit India fixes the second part: photograph the bill, tap who had what, and give each person a UPI QR for their exact share, with tax and tip split fairly.

Built for the AWS Amplify Your Ideas competition, category `#daily-life-enhancement`.

> **Status, 28 Dec 2026:** scaffold only. The app shell is live on an Amplify preview. The bill journey is not built yet.

| Link | Where |
| --- | --- |
| Live app | https://preview-72qg--billsplit-india.amplify.app (preview) |
| Demo video | Not recorded yet |
| Article | Not published yet |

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
npm run build
```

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

To test the exact build Amplify runs, without an AWS account:

```bash
npx @aws-amplifygen3/adapter-nextjs
```

## Architecture

| Part | Choice | State |
| --- | --- | --- |
| Hosting | AWS Amplify Gen 3, Basic plan | Preview live |
| App | Next.js 16 App Router, TypeScript, Tailwind 4 | Working |
| Money | Whole paise only, never decimals | Formatter working, split maths planned |
| Bill reading | OCR in the browser, plus three built in sample bills | Planned |
| Payment | One `upi://pay` QR per person, made in the browser | Planned |
| Ledger | Kept on the payer's own device | Planned |

The plan keeps bill photos on the phone and the site fully static, so there is no server to pay for or to run out of allowance.

## Cost to run

The target is $0 a month on the Amplify Basic plan. Basic pauses a resource when its monthly allowance is used up, it does not bill for it. See [Amplify pricing](https://aws.amazon.com/amplify/pricing/) for current allowances. The first deploy built in 18 seconds. Real monthly usage will be added once the bill journey is live.

## Built with the AWS Agent Toolkit

The `aws-amplify` skill from the [AWS Agent Toolkit](https://github.com/aws/agent-toolkit-for-aws) guided the setup. Raw output is in [`docs/proof`](docs/proof), and decisions are in [`docs/NOTES.md`](docs/NOTES.md).

## Licence

[MIT](LICENSE)

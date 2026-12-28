# Agent Toolkit proof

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
| `08-live-preview-phone.jpg` | The live preview at phone size, in a browser with no AWS sign-in |

## What the skill told us, and what we did

| Skill guidance | Source file | Result |
| --- | --- | --- |
| A project with no Amplify files uses Gen 3 | `SKILL.md` | Gen 3, `aws amplifygen3` commands only |
| Next.js 16.2 or later builds with no upgrade warning | `getting-started.md` | Next.js 16.5.3 |
| Scaffold with `--no-cache-components` to keep pages prerendered | `getting-started.md` | Done, every page is static |
| The build command is the adapter, and `output_directory` is `.amplify` | `getting-started.md` | Set in `amplify.jsonc`, `.amplify` is git ignored |
| Deploy goes to preview by default, production needs the owner's yes | `SKILL.md`, `deployment-deploy.md` | Will ask before production |
| The build role has broad AWS access | `SKILL.md` | Few dependencies, lock file kept in the repo |
| `amplify.jsonc` has no headers setting | `SKILL.md` | Security headers will go in `next.config.ts`, tested with OCR |

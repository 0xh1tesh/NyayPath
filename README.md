# NyayPath · Winter Hacks

**Hackathon demo · Local reader and AWS deployment package**

NyayPath reads a photographed, dictated or pasted notice. Start with the fictional heater dispute, verify the amount and dates, and inspect the sources. Try the returned cheque for receipt-based timing and a code mismatch. The eviction example demonstrates legal aid referral.

## Start locally

Use Node.js 24 and npm. No AWS login is required. The first setup downloads the pinned speech model and copies OCR and speech assets into an ignored runtime directory. Subsequent starts reuse the local files.

```sh
npm ci
npm run dev
```

Open [the local reader](http://127.0.0.1:5173/) in Chrome. Camera and microphone access require localhost or HTTPS. Run `npm test` for the rule tests. For a production preview run `npm run build` then `npm run preview`. See [asset notes](docs/assets.md).

## What to try

- Choose English, Hindi, Telugu or Tamil before reading. OCR handles English plus the selected script. Upload a JPG, PNG, WebP or PDF up to five pages and 15 MB. Alternatively, use the camera, paste text or dictate up to 25 seconds. Voice recognition may mistranscribe important words and digits.
- Compare each value to the original. Use full-page zoom for uncertain matches. The parser uses patterns, primarily English document labels. It can miss unfamiliar dates, handwriting and complex layouts.
- Only the samples and inputs explicitly confirmed as fictional get legal calculations. Personal documents get an organizer, sources and a neutral reply draft where applicable. Rules and language packs need independent human review.
- Edit values to recalculate. Test the uncertainty checkbox, inspect the trace, listen in Hindi or English and download a text draft. The document stays in memory until reset or reload. Copied and downloaded text remains under your control.
- In Law updates, simulate a rule change effective on 1 December 2026. Revisit the refund sample. Change the incident to an earlier date to see the historical version, then reset the simulation. Only simulation tickets persist in session storage. Briefcase uses fictional matters and sends no messages.

## AWS release

Run `npm run release` with Node.js 24, AWS CLI v2 and SAM CLI installed. This builds the site, validates the infrastructure, packages all three Lambda handlers and rehearses deployment using local fixtures. The output is in `release/`. Run `npm run rehearse` to recheck the existing package. Neither command needs a cloud login.

After credits are posted, follow the [deployment guide](docs/deployment.md) for the temporary login, account check, deployment, verification and cleanup. The release targets Amplify Hosting in Mumbai. Only an unchanged built-in sample ID goes to API Gateway, Lambda and Step Functions. DynamoDB stores quota counters and expiring synthetic traces. Documents, edits and voice processing stay in the browser. Cloud model access is optional for future work.

`npm run preflight` checks dependency pins, rendering, colors, local fonts, SAM and all three handlers without deploying. `npm run preflight:aws` adds optional read-only identity, Bedrock availability and Polly voice queries using the project profile. Model authorization is independent of this demo.

## Where to start

- [Build order, team responsibilities and acceptance checks](docs/build-plan.md)
- [AWS deployment, spending checks and teardown](docs/deployment.md)
- [UI UX Pro Max design system and accessibility rules](design-system/nyaypath/MASTER.md)
- [SAM infrastructure](infra/template.yaml), [sample API](infra/api.ts) and [release command](scripts/deploy.mjs)

Use synthetic inputs in this checkout. Keep private notices, credentials, account identifiers, login URLs and recordings out of commits. The React app and Lambda sample evaluator share the same TypeScript rules engine.

## Attribution

Planning and tooling used OpenAI Codex and [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill). Keep the AI tools list current in the final writeup. Retain upstream licenses for all reused assets and dependencies. See the [Winter Hacks brief](https://www.wemakedevs.org/aws/winter) and [tour rules](https://www.wemakedevs.org/aws/rules).

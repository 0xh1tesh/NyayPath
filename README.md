# NyayPath · AWS Winter Hacks 2026

**Project for WeMakeDevs AWS Winter Hacks, part of the 2026 Bharat Builds Tour.**

NyayPath is a prototype notice reader for people who need help understanding an Indian legal notice. It reads photographed, scanned and typed notices, then helps users check extracted facts against the source, understand fictional examples and prepare to seek legal aid.

## The hackathon project

The Winter Hacks prompt is an opportunity to build and demonstrate with AWS. NyayPath's contribution is a privacy-minded, multilingual approach to notice review. It combines local document reading with a deployable AWS sample-verification backend.

The prototype was developed for the AWS Winter Hacks event in December 2026. The initial plan and task notes are in [the build plan](docs/build-plan.md). Event links and a description of the release scope are in [the deployment guide](docs/deployment.md).

## What the demo does

- Reads PDF and image documents in the browser with OCR.
- Accepts typed or dictated text, with interface options in English, Hindi, Telugu, Tamil, Marathi, Kannada, Bengali and Malayalam. The non-English text is machine-drafted and has not yet been reviewed by native speakers.
- Lets users compare and correct extracted details beside the original notice.
- Demonstrates source-based rule explanations and a simulated law update using clearly fictional scenarios.
- Shows a fictional client and lawyer handoff with an invitation, evidence request, shared finding, and draft approval.
- Runs **NyayPath Bridge**, a live lawyer–client workspace on AWS. It has sign-in, invitations, messages, an evidence vault with file checks, tasks, dates, appointments, drafts, a timeline and an audit history.
- Runs OCR, speech recognition, and playback locally in the browser.
- Includes an AWS deployment package for Amplify, API Gateway, Lambda, Step Functions and DynamoDB. Its sample API checks built-in example IDs only.
- Deploys the Bridge with Cognito, a JWT-protected HTTP API, Lambda, single-table DynamoDB, a private versioned S3 bucket, an S3-triggered upload validator and a daily EventBridge reminder job.

The demo is a prototype, not legal advice. Notices read by the notice reader stay in the browser. Only what a signed-in user deliberately sends to the Bridge is stored in AWS Mumbai, and only matter members can see it. Personal-document conclusions and computed deadlines remain gated until independent legal and language review. The AWS sample endpoint is public after deployment, with a small request throttle and daily workflow quota.

## Run locally

Use Node.js 24 and npm. The first setup downloads the pinned speech model and copies OCR and speech assets into an ignored runtime directory. It needs internet access once. Subsequent starts reuse those files.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Camera and microphone access work on localhost or HTTPS. Run `npm test` for the rule and backend tests. For a production preview, run `npm run build` then `npm run preview`. See [asset notes](docs/assets.md).

## Try the examples

1. Choose one of the eight interface languages.
2. Select a built-in fictional notice, or upload an example notice.
3. Compare each extracted value with the source and correct errors.
4. Mark a fictional built-in sample and confirm its details to view the illustrative rules.
5. Explore Law updates and Briefcase for simulations.

The parser can miss handwriting, unfamiliar dates and complex layouts. Voice recognition may mistranscribe important words or digits. Verify all values against the notice.

To try the Bridge offline, confirm the heater refund sample and choose **Preview lawyer handoff**. Switch between the client and lawyer views in Briefcase. This version uses fictional data and resets when the page reloads.

To try the live Bridge, choose **Open the live Bridge** on the home page and sign in. You can also confirm a sample and choose **Open as a live matter (AWS)**. Sign in as a lawyer, create a matter and invite the client by email. Then sign in as the client in a private window and accept. Use fictional names and documents only. Accounts in the `lawyer` group are assigned by an administrator. For a deployed stack, `node scripts/bridge-seed.mjs` creates three fictional demo accounts.

## AWS deployment

Build and rehearse the release locally with Node.js 24, AWS CLI v2 and AWS SAM CLI:

```sh
npm run release
npm run rehearse
```

These commands test and package the website, infrastructure and six Lambda functions. They do not deploy. When deploying to your own AWS account, first check that credits are posted, eligible for the chosen services, and sufficient for the expected usage. Follow the [AWS deployment guide](docs/deployment.md). AWS deployment targets Mumbai (`ap-south-1`). The demo is deployed at https://demo.dfzsckixulg9z.amplifyapp.com.

## Repository guide

- [Application source](src/)
- [AWS infrastructure](infra/template.yaml)
- [Bridge backend: service, HTTP routes, store, handlers](infra/bridge/)
- [Deployment and cleanup instructions](docs/deployment.md)
- [Hackathon build plan](docs/build-plan.md)
- [Hackathon writeup and recording plan](docs/winter-hacks-submission.md)
- [Design system](design-system/nyaypath/MASTER.md)
- [Fictional sample notice for upload](output/pdf/NyayPath-Fictional-Cheque-Notice.pdf)

## Attribution

Planning and development used OpenAI Codex, Claude Code and [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill). See [asset and license notes](docs/assets.md). All people and claims in the uploadable sample are fictional.
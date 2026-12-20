# NyayPath · AWS Winter Hacks 2026

**Project for WeMakeDevs AWS Winter Hacks, part of the 2026 Bharat Builds Tour.**

NyayPath is a prototype notice reader for people who need help understanding an Indian legal notice. It reads photographed, scanned and typed notices, then helps users check extracted facts against the source, understand fictional examples and prepare to seek legal aid.

## The hackathon project

The Winter Hacks prompt is an opportunity to build and demonstrate with AWS. NyayPath's contribution is a privacy-minded, multilingual approach to notice review. It combines local document reading with a deployable AWS sample-verification backend.

The prototype was developed for the AWS Winter Hacks event in December 2026. The initial plan and task notes are in [the build plan](docs/build-plan.md). Event links and a description of the release scope are in [the deployment guide](docs/deployment.md).

## What the demo does

- Reads PDF and image documents in the browser with OCR.
- Accepts typed or dictated text, with English, Hindi, Telugu and Tamil interface options.
- Lets users compare and correct extracted details beside the original notice.
- Demonstrates source-based rule explanations and a simulated law update using clearly fictional scenarios.
- Shows a fictional client and lawyer handoff with an invitation, evidence request, shared finding, and draft approval.
- Runs OCR, speech recognition, and playback locally in the browser.
- Includes an AWS deployment package for Amplify, API Gateway, Lambda, Step Functions and DynamoDB. Its cloud API checks built-in example IDs only.

The demo is a prototype, not legal advice. Personal documents stay in the browser. Personal-document conclusions and computed deadlines remain gated until independent legal and language review. The AWS sample endpoint is public after deployment, with a small request throttle and daily workflow quota.

## Run locally

Use Node.js 24 and npm. The first setup downloads the pinned speech model and copies OCR and speech assets into an ignored runtime directory. It needs internet access once. Subsequent starts reuse those files.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Camera and microphone access work on localhost or HTTPS. Run `npm test` for the rule and backend tests. For a production preview, run `npm run build` then `npm run preview`. See [asset notes](docs/assets.md).

## Try the examples

1. Choose English, Hindi, Telugu or Tamil.
2. Select a built-in fictional notice, or upload an example notice.
3. Compare each extracted value with the source and correct errors.
4. Mark a fictional built-in sample and confirm its details to view the illustrative rules.
5. Explore Law updates and Briefcase for simulations.

The parser can miss handwriting, unfamiliar dates and complex layouts. Voice recognition may mistranscribe important words or digits. Verify all values against the notice.

To try the Bridge, confirm the heater refund sample and choose **Preview lawyer handoff**. Switch between the client and lawyer views in Briefcase. The demo uses fictional data and resets when the page reloads.

## AWS deployment

Build and rehearse the release locally with Node.js 24, AWS CLI v2 and AWS SAM CLI:

```sh
npm run release
npm run rehearse
```

These commands test and package the website, infrastructure and three Lambda functions. They do not deploy. When deploying to your own AWS account, first check that credits are posted, eligible for the chosen services, and sufficient for the expected usage. Follow the [AWS deployment guide](docs/deployment.md). AWS deployment targets Mumbai (`ap-south-1`). A real AWS deployment has not been published as part of this repository update.

## Repository guide

- [Application source](src/)
- [AWS infrastructure](infra/template.yaml)
- [Deployment and cleanup instructions](docs/deployment.md)
- [Hackathon build plan](docs/build-plan.md)
- [Hackathon writeup and recording plan](docs/winter-hacks-submission.md)
- [Design system](design-system/nyaypath/MASTER.md)
- [Fictional sample notice for upload](output/pdf/NyayPath-Fictional-Cheque-Notice.pdf)

## Attribution

Planning and development used OpenAI Codex and [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill). See [asset and license notes](docs/assets.md). All people and claims in the uploadable sample are fictional.

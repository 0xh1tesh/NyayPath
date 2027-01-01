# Deploy the NyayPath hackathon demo

The release serves the reader over HTTPS and checks three fictional examples through a public AWS API. Keep the app in demo mode while legal review is outstanding. Making the site public does not enable legal advice for personal documents.

## Build without an AWS account

Use Node.js 24, npm, AWS CLI v2 and SAM CLI. Run from the repository root. The tested tool versions are AWS CLI 2.37.6 and SAM 1.175.0. A fresh checkout also needs internet access for npm and the pinned Whisper model. On an already prepared machine, begin with the release command.

```powershell
npm ci
npm run release
```

The command runs the Vitest suite, TypeScript, the Vite production build, design checks, SAM lint and build, packaged Lambda tests and the [offline rehearsal](../scripts/rehearse.mjs). It never deploys. A successful release produces the following files under the ignored `release/` directory.

| File | What it does |
| --- | --- |
| `site.zip` | Static Amplify bundle with the homepage at the root. The default API is disabled. |
| `template.yaml` | Built SAM template referencing the three local handler directories. |
| `Gateway/api.mjs`, `DemoRules/evaluate.mjs`, `Probe/handler.mjs` | Self-contained Node.js 24 functions. |
| `manifest.json` | SHA-256 hashes of the site, template and handlers. |

Run `npm run rehearse` to verify the existing files and repeat the simulated deployment. Keep the release together. Directly uploading `site.zip` would leave the AWS check disabled. Regenerate the release after changing the source. Keep a copy of the last known working release outside this folder before an upgrade.

## When credits are posted

1. Check Billing in the intended account for the credit balance, eligible services and expiry. Review costs for the public site, bandwidth, API requests and the SAM artifact bucket. Set a small spending alert and choose a teardown date. The application quota limits workflow starts only. Public traffic and storage can still incur charges.
2. Review [the stack](../infra/template.yaml) and use a temporary deployment identity in the intended account. It needs access to deploy CloudFormation and SAM artifacts in S3, create and pass Lambda and Step Functions roles, manage the resources in the template, and deploy Amplify jobs. Avoid storing access keys here. The fixed target is the `nyaypath` profile in Mumbai (`ap-south-1`), stack `nyaypath-demo`. Use Chrome for login.
3. Check redistribution and attribution for the [bundled components](assets.md) before publishing. Keep the demos fictional. Confirm the deployment identity is permitted to create a public endpoint and an Amplify site.
4. If the profile has expired, use [AWS CLI remote login](https://docs.aws.amazon.com/cli/latest/reference/login/index.html) and open the displayed link in the existing Chrome session. Enter the authorization code directly in the terminal. Skip login when the profile is already active.

```powershell
aws login --profile nyaypath --remote
```

Run the following in PowerShell **only when ready to publish**. Enter the intended account number from the console independently of the CLI. The flag records your confirmation that billing coverage was checked. The script cannot validate promotional credit balances.

```powershell
$account = Read-Host "Target AWS account number (12 digits)"
npm run deploy -- --account $account --credits-confirmed
```

This command creates or updates resources and can incur charges. It verifies the artifact hashes and compares the expected account with STS. It refuses a same-named stack without this project's ownership marker and tag. It runs [SAM deploy](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-cli-command-reference-sam-deploy.html) with automatic changeset execution, SAM-managed S3 packaging and CAPABILITY_IAM. It then binds the stack's API URL to `nyaypath.json` in memory, uploads the archive using [Amplify manual deployment](https://docs.aws.amazon.com/amplify/latest/userguide/manual-deploys.html), polls the job and prints the site URL after verification. No credentials go into the website.

## What runs where

| Component | Behavior |
| --- | --- |
| Chrome | PDF rendering, OCR, Whisper speech recognition, playback, field corrections, rules, draft and simulated law updates. Large model files download on demand. |
| Amplify Hosting | Static files for the `demo` branch, including local models, notices and browser security headers. |
| HTTP API and Gateway Lambda | Public GET `/v1/samples/{sample}` accepts IDs 0, 1 and 2 only. Requests with query data or a nonempty body are rejected. CORS limits browser reads to the site origin. It does not authenticate clients. |
| Express Step Functions | Calls the rule evaluator with one sample number. The private readiness path calls the probe. Workflow payload logging is off. |
| DynamoDB | Atomic daily quota and a random identifier per synthetic trace with a 24-hour expiry. TTL deletion is asynchronous. No document text, OCR crops, voice or entered field values are written here. |
| CloudWatch Logs | Three-day Lambda log retention. The handlers avoid logging request payloads. |

The client checks AWS only for a confirmed, unchanged built-in example with no active simulation. An edited example or uploaded document stays local. Only a complete match against the browser's own decision is labeled as confirmed by AWS. Timeouts, unexpected output and quota exhaustion preserve the local result. AWS services still receive normal connection metadata. Gateway throttles target two requests per second with a burst of five. The default quota allows 500 workflow starts per UTC day. Failed starts can consume a slot.

Bedrock, Textract, Polly, Transcribe, user accounts, real lawyer records, external notifications and live legal updates are outside this release. Briefcase and rule changes are simulations. No paid model authorization is required. Personal-document conclusions and computed deadlines stay disabled pending independent review.

## NyayPath Bridge (live workspace)

The same stack deploys the Bridge from `NyayPath_Bridge_System_Design_Architecture.md`:

- **Cognito user pool**: email sign-in. The `lawyer` group is assigned only by an administrator.
- **Bridge HTTP API**: a Cognito JWT authorizer in front of one Lambda (`infra/bridge/`).
- **Single-table DynamoDB** with point-in-time recovery.
- **Private, versioned S3 bucket** with presigned PUT and GET URLs.
- **S3-triggered validator**: checks magic bytes and size, and computes SHA-256.
- **Daily reminder job**.

The website reads `bridge.url`, `bridge.clientId` and `bridge.userPoolId` from `nyaypath.json`, which the deploy writes.

To create the fictional demo accounts, run `node scripts/bridge-seed.mjs`. It creates Ravi Kumar, Adv. Priya Sharma (lawyer) and User B on `@nyaypath.test`, then prints their passwords once. Running it again resets the passwords.

Deliberate differences from the design doc, for the hackathon:

- HTTP API with polling instead of AppSync subscriptions (the doc's degradation path).
- No antivirus engine. Files are checked only by type, size and hash.
- Sign-in uses SRP (USER_SRP_AUTH), so the password never leaves the browser. Password auth is disabled on the app client.
- Two-step verification (TOTP authenticator app) is optional and set up by each user under Security. It is recommended but not enforced for lawyer accounts, because Cognito access tokens carry no MFA claim the API could check.
- Cognito's default email sender is used, which has a low daily limit. Moving to SES needs a verified domain and production access, which takes about a day.
- The live workspace UI is translated into all eight languages, and the project team has reviewed the translations. Messages, notes and document names that people type are shown as written.

## Move to another AWS account

Run `npm run migrate -- export` while the old account still works. It saves the Bridge records and accounts to `private/migration.json` (ignored by Git, contains personal details). Create an administrator IAM user in the new account, save its keys with `aws configure --profile nyaypath-new`, then run the following. `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are optional and turn on Google sign-in.

```sh
npm run migrate -- import --account NEW_ACCOUNT_NUMBER --credits-confirmed
```

It deploys the release, recreates the accounts with new passwords (printed once) and copies the records. It is safe to run again: existing records are never overwritten. Passwords and authenticator-app setups cannot be moved. Uploaded files are not supported, so the export stops if there are any. For later deployments to the new account, set `NYAYPATH_PROFILE=nyaypath-new`.

## Verify, recover and remove

The automatic smoke test checks homepage identity, security headers, API configuration, script and WebAssembly content types, CORS and all three sample outcomes. To repeat it against the current release, run the following. Each successful pass uses three quota slots and writes synthetic traces.

```powershell
npm run smoke -- --account $account
```

In Chrome, confirm the sample refund warning, the cheque example's 27 December 2026 date and the eviction referral. Check the AWS match message. Change a date and verify that the AWS match disappears. Try a fictional two-page PDF, dictate a short sentence, and inspect the Network panel for unexpected uploads. Try a personal-mode entry with invented data and verify that the review gate holds. Test keyboard navigation, mobile layouts, all four language packs and text fallback before recording.

- **Identity or stack error** — verify profile, region and CloudFormation events for this stack. Never rename or delete another project to clear a collision.
- **Hosting job or propagation delay** — inspect the demo job in Amplify first. Retry the smoke command after DNS and cache propagation. A failed hosting step can leave a running stack. Re-run the deployment with the same verified release when ready.
- **Regression** — restore the previous complete release directory, rehearse it and deploy again. SAM and Amplify update separately. Verify the old site and API together.
- **End of event** — verify the account and stack outputs, then use the interactive removal command below. This deletes the demo, including its synthetic table. Check for remaining project artifacts under the `nyaypath-demo` prefix, retained logs and delayed charges. Leave shared SAM buckets and unrelated stacks alone.

```powershell
sam delete --stack-name nyaypath-demo --profile nyaypath --region ap-south-1
aws logout --profile nyaypath
```
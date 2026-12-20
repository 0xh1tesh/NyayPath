# NyayPath for AWS Winter Hacks 2026

## Project writeup

Receiving a legal notice can be confusing, especially when the notice uses unfamiliar legal terms or a language the reader cannot easily follow. NyayPath helps a person read a PDF or image, verify extracted dates and amounts against the original, and prepare for a conversation with a lawyer or legal aid service.

The notice reader runs OCR and speech processing in the browser. It separates the sender's demand from illustrative rules, shows the sources it used, and withholds conclusions on real notices while review is pending. In the fictional Bridge workflow, a client opens a matter from a confirmed sample, invites a lawyer, responds to an evidence request, receives a shared finding and approves a sample draft. The lawyer view also demonstrates how a private note is presented. The prototype uses a role switch and fictional evidence, with state held in browser memory.

The AWS release packages the site for Amplify in Mumbai. API Gateway and Lambda pass built-in sample IDs to Step Functions for deterministic verification. DynamoDB enforces the workflow quota and holds short-lived synthetic traces. The Bridge runs as a browser demo. The proposed authenticated collaboration service, document storage, and notifications remain future work.

Development used OpenAI Codex and UI UX Pro Max. See [asset and license notes](assets.md) and [contributor credits](../CONTRIBUTORS.md).

## Demo recording plan

| Time | On screen |
| --- | --- |
| 0:00–0:20 | Introduce the fictional heater refund notice and the reader's purpose. |
| 0:20–1:05 | Confirm the sample's extracted facts against the source. Show a cited result and a reply draft. |
| 1:05–2:05 | Open **Preview lawyer handoff**. Invite and accept, request proof of delivery, and share the fictional receipt. Show the lawyer sharing a finding and draft, then approve the draft in the client view. |
| 2:05–2:45 | Show the running AWS sample verification and hosting once deployed. Identify what data reaches AWS and show that the Bridge uses fictional data. |
| 2:45–2:55 | Show the repository and state the scope of the prototype. |

## Submission checklist

- Push the intended release to the [public NyayPath repository](https://github.com/0xh1tesh/NyayPath).
- Confirm the account's posted credits and follow the [deployment guide](deployment.md). Capture the live verification in the demo once it works.
- Upload the final video to YouTube as public or unlisted and confirm it plays signed out.
- Submit the repository, video and writeup once per team through the [Winter Hacks event page](https://www.wemakedevs.org/aws/winter). Confirm the deadline there and check the [official rules](https://www.wemakedevs.org/aws/rules).

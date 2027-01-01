# NyayPath for AWS Winter Hacks 2026

## Project writeup

Receiving a legal notice can be confusing, especially when the notice uses unfamiliar legal terms or a language the reader cannot easily follow. NyayPath helps a person read a PDF or image, verify extracted dates and amounts against the original, and prepare for a conversation with a lawyer or legal aid service.

The notice reader runs OCR and speech processing in the browser. It separates the sender's demand from illustrative rules, shows the sources it used, and withholds conclusions on real notices while review is pending. In the fictional Bridge workflow, a client opens a matter from a confirmed sample, invites a lawyer, responds to an evidence request, receives a shared finding and approves a sample draft. The lawyer view also demonstrates how a private note is presented. A browser-only version uses a role switch and fictional evidence. The live Bridge runs the same workflow on AWS with real accounts.

The AWS release packages the site for Amplify in Mumbai. API Gateway and Lambda pass built-in sample IDs to Step Functions for deterministic verification. DynamoDB enforces the workflow quota and holds short-lived synthetic traces.

The live Bridge is a matter workspace for a client and their advocate:
- **Sign-in:** Cognito with SRP, so passwords are never sent, and optional authenticator-app two-step verification. The `lawyer` group is assigned only by an administrator. Every request passes a JWT authorizer on an HTTP API.
- **Backend:** one Lambda checks matter membership and role permissions on every call. Data sits in a single-table DynamoDB design with point-in-time recovery. Writes use optimistic concurrency, so simultaneous edits cannot overwrite each other.
- **Visibility:** each item is shared, team-only or lawyer-private. Non-members get "not found", so they cannot tell a matter exists, and each denial is audited.
- **Documents:** files go to a private, versioned S3 bucket through short-lived presigned URLs. An S3-triggered validator checks size and file signature, records a SHA-256 hash and rejects disguised files.
- **Reminders:** a daily EventBridge job re-checks each date before sending a reminder.
- **Notifications:** neutral text only, never message content.

Updates arrive by polling rather than AppSync subscriptions. There is no antivirus engine. Two-step verification is optional, not enforced.

Development used OpenAI Codex, Claude Code and UI UX Pro Max. See [asset and license notes](assets.md) and [contributor credits](../CONTRIBUTORS.md).

## Demo recording plan

| Time | On screen |
| --- | --- |
| 0:00–0:20 | Introduce the fictional heater refund notice and the reader's purpose. |
| 0:20–1:05 | Confirm the sample's extracted facts against the source. Show a cited result and a reply draft. |
| 1:05–2:05 | Open **Preview lawyer handoff**. Invite and accept, request proof of delivery, and share the fictional receipt. Show the lawyer sharing a finding and draft, then approve the draft in the client view. |
| 2:05–2:45 | Open the live Bridge. As Adv. Priya Sharma, create a matter and invite Ravi Kumar. In a second window, sign in as Ravi, accept, send a message and upload the fictional receipt. Show it pass the validator, then the lawyer's private note being hidden from Ravi, and the audit history. |
| 2:45–2:55 | Show the repository and state the scope of the prototype. |

## Submission checklist

- Push the intended release to the [public NyayPath repository](https://github.com/0xh1tesh/NyayPath).
- The stack was deployed for judging and has since been taken offline. Give judges the fictional demo logins privately in the submission form, not in the repository.
- Upload the final video to YouTube as public or unlisted and confirm it plays signed out.
- Submit the repository, video and writeup once per team through the [Winter Hacks event page](https://www.wemakedevs.org/aws/winter). Confirm the deadline there and check the [official rules](https://www.wemakedevs.org/aws/rules).
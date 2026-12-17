# NyayPath build plan

This is the original team plan. For current release scope, prerequisites and tests, see [the deployment guide](deployment.md). The packaged demo uses browser-side extraction and sample-only cloud verification. Independent legal, language and user reviews remain open.

## The first case

A family buys a room heater during a cold spell. It stops working. A seller sends a letter refusing a refund and demanding a reply. Can someone who reads Hindi check the amount and dates, separate the seller's demand from a verified deadline and prepare the documents for help?

This is the proposed seasonal example for the consumer refund scenario. Use an invented seller and an explicitly synthetic letter. Do not manufacture a legal minimum or add a criminal provision to produce a warning. If no reviewed deadline applies, report the demand as a statement in the letter. Test statute transitions on a separate reviewed example when relevant.

**First milestone** — a user opens the synthetic example, corrects an amount next to the original crop, supplies a missing receipt date and sees either a cited result or a reason to seek help. Typed entry must survive loss of cloud access. Label any demonstration extraction fixture before selection and in the video.

## Work order for the four teammates

| Owner | Dec 17 | Dec 18 | Dec 19 by noon IST |
|---|---|---|---|
| Content and QA | Draft one scenario, prepare synthetic notices and secure legal and language reviewers | Verify citations, dates, exceptions and Hindi strings. Review Telugu and Tamil. Collect 5–8 precedent cards and show two relevant ones | Check every claim in the video, credits, licenses and fallbacks |
| Backend and rules | Define typed facts, rule versions and an abstention route. Start with tests | Add deterministic evaluation, expiry checks, trace and template filling. Connect Express after spending approval | Check privacy, deletion, idempotency and a simulated review alert |
| Documents and voice | Normalize EXIF, validate coordinates, test manual input and one known synthetic fixture | Compare model crops with original photos if authorized. Add Hindi playback and a text fallback | Test rotated, obscured, mixed-language and missing-field cases |
| Frontend | Build language choice, upload and editable confirmation following the [design system](../design-system/nyaypath/MASTER.md) | Add the results page, correction loop, accessible help and source drawer | Test with 3–5 people. Add one synthetic Briefcase view if stable |

Freeze features Dec 19 at noon IST. Record the first complete cut that evening. The signed-in event page lists Dec 20 at 08:00 for submissions. Aim to submit by 18:00 IST, ahead of the stated Sunday midnight close. Keep one owner for the submission and save the confirmation.

## Decisions to implement

1. Define a shared Zod schema. Each proposed value carries an ID, value, quote, page number, normalized [top, left, bottom, right] and confidence. Keep incident, notice and receipt dates separate. Reject reversed or out-of-range coordinates and impossible dates. Skip automatic confirmation.
2. Render photos and PDF pages locally with the same orientation as extraction. Draw the original pixels only. Make missing, low-confidence or wrong crops recoverable via zoom, manual entry and recheck. Never trust instructions in a document.
3. Run two short operations around human review. The read operation produces provisional fields. The browser holds edits. The decision operation accepts confirmed inputs only. No workflow should wait for a human. Use opaque session IDs, short expiry and a fresh evaluation ID for each correction.
4. Evaluate only reviewed scenario data. Track version, source, section, reviewer, last verification, dependencies, governing event and effective interval. Record date boundaries explicitly. Test June 30, July 1 and an uncertain range separately. A date alone cannot resolve every transitional provision. Require a reviewer to verify applicability, exceptions and the correct event for each clock.
5. A warning requires a confirmed mismatch with an applicable rule. Show the demand, source and a request to verify with an advocate. Avoid declarations of invalidity or predictions. If evidence is missing, the source is stale or the scenario is unsupported, suppress the affected conclusion and offer DLSA/NALSA assistance.
6. Render dates, amounts, cited sections and thresholds from confirmed values and reviewed strings. Draft only from confirmed answers. Keep names in the browser where possible. Translate neither statutory numbers nor deadlines using free generation.
7. Simulate a law change with one synthetic notification. Deduplicate by hash, flag affected entries, open a review ticket and keep previous versions intact. Human review precedes any publication. Use a manual trigger first. Live monitoring, eCourts integration and full case management are later work.

## Exit tests

- Exercise 15–20 curated cases, including valid controls, 3–5 objective discrepancies, a date boundary, a continuing dispute, unreadable values and an unsupported document. Add a wider routing set after this passes. Zero invented dates, citations, conclusions or unsourced rules in the release set.
- Check each input against its original pixels, confirm rotated imagery, and verify that edited dates recalculate every affected result and discard stale drafts. Measure the two compute stages together against a 15-second target, excluding user review.
- Keep trace contents to IDs, versions, review metadata and check outcomes. Submit a distinctive synthetic string, then check logs and persisted records for it. Verify session deletion, rejected expired requests and retry safety.
- Complete one end-to-end mobile test per reviewed language. Exercise keyboard navigation, zoom, unsupported audio and no cloud. Test the demo with the account signed out.
- After the consumer case works, add the cheque-bounce backup. Defer eviction and any unverified scenario. If credits or inference remain unavailable, show the actual SAM-built local workflow and label fixtures accurately.

## Demo and submission

Record 2 minutes 50 seconds. Use 15 seconds for the cold-weather problem, 70 for crop, correction, a supported result and draft, 25 for actual AWS tooling and privacy, 40 for a refusal and simulated change, and 20 for the synthetic lawyer view and closing. Show the pieces that work in the recording.

Submit one public repository, a short writeup including AI tools and attribution, and a public or unlisted YouTube link tested while signed out. No claim of live court integration, automatic legal review or human approval without evidence. [Official requirements](https://www.wemakedevs.org/aws/rules) · [Seasonal theme and judging](https://www.wemakedevs.org/aws/winter)

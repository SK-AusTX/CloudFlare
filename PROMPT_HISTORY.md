# AI-assisted build prompt history

This file records the user prompts that framed and authorized the demo. The quoted passages are kept as entered. The implementation notes describe the outcome of the build discussion.

## Scope discussion

> What about documenting what we are building for a job search tool?

The discussion narrowed the larger Job Search Activity Center concept into a fictional follow-up workflow suitable for the Cloudflare application assignment. The proposed walkthrough asks which applications need attention, then records a completed follow-up after confirmation and verifies that it persists.

## Build request

> OK, go ahead and build the Cloudflare job search demo locally. Use fictional data and keep the README and prompt history for the submission. We can handle GitHub once it’s ready.

Codex generated the browser interface, Worker, Durable Object, test cases, and documentation. The local workflow runs on Wrangler with a rules-based fallback. The Cloudflare configuration uses a Workers AI binding for live intent classification.

## Live inference diagnostic

> Yes, go ahead and add the diagnostic without logging prompt text, then rerun both Workers AI tests with fictional data.

The diagnostic logs a fixed fallback category and a numeric provider code when available. It does not include prompt text or model data.

The next build step added a structured response schema and repeated the same two fictional-data checks. The user approved this step with:

> yes

The schema made both replies valid, but the seven-day query still returned no records. The next refinement added examples that distinguish the seven-day queue from overdue-only requests. The user approved the refinement and retest with:

> yes

Both live Workers AI checks passed after that refinement. The seven-day query returned JS-101, JS-102, and JS-103. “I checked in with Jordan about Vela Orchard Systems today. Please log that completed outreach.” proposed a follow-up for JS-101. The tracker stored that update only after confirmation and then showed two remaining follow-ups.

## Runtime prompts

The exact system instruction is the `INTENT_PROMPT` constant in [src/workflow.js](src/workflow.js). Each model call supplies the chat message and the fictional record IDs and company names as JSON. Two example user prompts are:

> Which applications need a follow-up in the next seven days?

> I followed up with JS-101 today.

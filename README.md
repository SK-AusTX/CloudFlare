# Job Search Follow-Up

This Cloudflare application assignment demonstrates one workflow from the broader Job Search Activity Center. It helps a job seeker decide which applications need attention and keeps a record of completed follow-ups. The demo uses five fictional applications and contacts. It has no connection to a real job tracker or email account.

## Run locally

Install Node.js 22 or newer, then run:

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787). The local configuration uses Wrangler, a Worker, and persistent Durable Object storage. It labels chat as **Local rules** and uses a small set of supported phrases. A fresh browser profile or private window starts a new sample workspace.

On Windows, if the project is on a mapped network drive, put Wrangler's state on a local drive. From PowerShell, use this in place of `npm run dev`:

```powershell
npm.cmd run dev -- --persist-to (Join-Path $env:LOCALAPPDATA 'CloudflareJobSearchDemo\state')
```

1. Select **Which applications need a follow-up in the next seven days?** The assistant lists three records with dates and reasons. The seven-day queue includes overdue items and deadlines through seven calendar days from today, UTC.
2. Select **I followed up with JS-101 today.** The assistant proposes recording the follow-up and shows the target and date.
3. Select **Confirm follow-up**. Vela Orchard Systems drops out of the queue, and the tracker records the completion date.
4. Refresh and ask for the queue again. The completion survives reloads and local Worker restarts. Chat messages are kept on the page during the current visit.

Sample deadlines are relative to the day each workspace is first opened. Start with a fresh workspace to reproduce the walkthrough.

## How the Cloudflare components fit together

| Assignment component | Implementation |
| --- | --- |
| LLM | Workers AI with Meta Llama 3.3 classifies a chat request and resolves an explicitly named application. The live adapter runs when the Worker has the AI binding. |
| Workflow and coordination | A Cloudflare Worker routes requests. Server code checks dates and open status, validates proposals, and applies confirmed updates. |
| User input | A browser chat is served through Workers Static Assets. |
| Memory or state | A SQLite-backed Durable Object stores each sample workspace, including its records and active confirmation. It applies confirmations in a storage transaction. |

The model returns a limited intent, and the Worker computes the answer from stored records. The confirmation can only complete an existing open follow-up. A random browser workspace identifier separates demo sessions. It is a capability identifier for synthetic records and this demo has no user authentication. Use only fictional inputs, especially when testing hosted inference.

## Verify and enable Workers AI

```sh
npm test         # Rules and model adapter with a stubbed Workers AI response
npm run build    # Bundle and validate the Cloudflare configuration without deploying
npm run test:local  # Run against an already-running local Wrangler instance
```

For live inference, use an authorized Cloudflare account with Workers AI enabled. To exercise the AI binding from a local Worker after account authorization, run `npx wrangler dev --config wrangler.jsonc --ip 127.0.0.1`. Wrangler connects the AI binding to the account and runs the Durable Object locally. Confirm that a successful chat response shows **Workers AI**. **Local rules (AI unavailable)** means inference or response validation failed and the request was handled by local rules. For a hosted preview, deploy the default `wrangler.jsonc` only after the account owner approves. Cloudflare may meter inference.

See [Cloudflare local development](https://developers.cloudflare.com/workers/local-development/) and the [Workers AI model card](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/).

## Submission materials

[PROMPT_HISTORY.md](PROMPT_HISTORY.md) records the relevant build prompts and points to the exact instruction the demo sends to its model. The job application asks for a GitHub repository URL.

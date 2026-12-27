# ClearRent competition review

> Historical assessment of commit bff5ba1 before the revision feature shipped. See the [current verification record](../README.md) for corrected behavior. The original false positive and count discrepancy below describe the earlier build.

27 December 2026 · [Public hub](https://clearrent-hub-oaw.satinfable128.chatgpt.site/) · [Directory PR #438](https://github.com/cognizant-ai-labs/agentic-web/pull/438)

**Lead with the second draft.** A renter asks for changes, receives a cheaper lease and needs to know what is still wrong. ClearRent can show exactly which questions survive and why the next visit changes. A lower deposit alone leaves four of the sample’s five concerns open. Make that surprise the first 15 seconds.

## How the field looks

The [rules, section 6](https://cognizant-agenticweb.devpost.com/rules) gate the competition on conformance, then give equal weight to implementation, design, impact and idea. Ties use that order. The [directory snapshot](https://github.com/cognizant-ai-labs/agentic-web/blob/a5efcf59148eebb7f37a97874532f9f6d03637df/docs/agentic_websites.md) contained 357 distinct site URLs after excluding the challenge homepage. These include companion desks. They do not establish Devpost entry counts, eligibility or judging results.

I counted each Markdown row starting with a pipe, optional whitespace and http, excluding the challenge homepage. Case-insensitive substring matches in the description alone found **209** mentioning bridge, **152** consent and **54** receipt, with overlaps. Six used at least one whole word in rent, rental, renter, rents, lease or tenant. Three of those six belong to the Jeonse family. The search misses adjacent projects like Bechna. Mention counts measure how common a pitch sounds, not working features.

## Eight benchmarks

Each linked manifest returned HTTP 200. The numbers count declared allowed_peers entries, which can differ from runtime partners. Workflow details come from the linked project documentation or directory descriptions. I did not run other teams’ workflows or score their visual interfaces.

| Project and evidence | What judges could see | What ClearRent should demonstrate |
|---|---|---|
| [Jeonse Guard](https://github.com/rocq8811910/jeonse-guard) · [2 peers](https://jeonse-guard.pages.dev/agent-manifest.json) | Closest direct comparison. Its registry reader extracts warning signs. A date-sensitive calculation estimates deposit recovery and a drafter suggests bilingual terms. A specific financial question makes the three sites easy to explain. | Show the exact source sentence, rent input, rule version and exception question together. Recalculate on the second draft. Label the amount difference as a change in the requested deposit. Avoid predictions of recovery or savings. |
| [KeyCheck](https://github.com/aidless/open-agentic-web-keycheck) · [1 peer](https://aidless.github.io/open-agentic-web-keycheck/agent-manifest.json) | A housing search becomes a move-in budget and confirmed demo viewing. The shortlist version protects against stale decisions. A separate maintainer runs the Plainly assistant. | Bind the questions and approval to the reviewed draft. Editing a term should invalidate the old export. Publish a minimal example another listing site can run against StatuteBook. |
| [Mendby](https://mendby.pages.dev/) · [4 peers](https://mendby.pages.dev/agent-manifest.json) | Directory describes a dated NYC violations dataset, sample bids and tenant availability. The earliest valid repair time depends on multiple actors. | Show a decision one desk cannot make alone. Hold the lease constant and change a single environmental input. Explain why the first visit task changes while the deposit question stays. Label simulations clearly. |
| [Plainly](https://github.com/sainath998/plainly-agent) · [0 peers](https://sainath998.github.io/plainly-agent/agent-manifest.json) | Redaction plus in-browser inference on supported devices gives a simple privacy story and a partner can invoke it. | Show the exact redacted text before approval and the much smaller payload sent next. Offer manual removal. Never claim all processing stays on device. |
| [Bechna](https://github.com/arnabm14/bechna-agentic-web) · [1 peer](https://bechna-agentic.pages.dev/agent-manifest.json) | The seller’s private threshold affects negotiation without entering model context. Version checks and confirmation surround commitments. | Keep a renter’s private budget local. Calculate the cash gap locally and demonstrate that no peer sees the budget. Keep landlord correspondence editable and unsent. |
| [Faint Signal](https://faint-signal.vercel.app/) · [4 peers](https://faint-signal.vercel.app/agent-manifest.json) | Directory describes sites returning only small signed signals, then a skeptic challenging the leading interpretation. It offers a way to create another partner. | Put a concrete challenge beside each high-stakes finding. Ask what evidence could reverse it. Show an exception or negation and let the user inspect the sentence. |
| [OPC Fleet Studio](https://github.com/whyiyhw/agentic-web-proto) · [0 static peers](https://fleet.whyiyhw.com/agent-manifest.json) | Runtime capability checks, call budgets and replacement of a contractor make another developer’s service useful. | Document one read action, its minimum arguments and an example response. Test it from a different origin with no shared state. Distinguish our four deployments from an independent operator. |
| [ReleasePulse](https://github.com/panzerTG/release-pulse-desk) · [1 peer](https://panzertg.github.io/release-pulse-desk/agent-manifest.json) | An exportable release decision includes a chain of evidence and a verification path. | Keep verification behind a detail view. Put “What changed?” first. Explain that file integrity alone cannot establish the accuracy of a clause interpretation or the identity of a landlord. |

## What the current software actually did

Run `node tests/lease-comparison.mjs` from the repository root. It uses the local hub review function, actual desk functions, redaction and bundled rules. It auto-approves only in this local test. No address lookup, weather data, browser transport or model is involved. The edits are synthetic test inputs, not legal guidance.

| California fixture, cumulative edits | Warning or failure IDs left | Inspection tasks | First visit |
|---|---|---:|---|
| Original, $3,200 rent and $6,400 deposit | deposit-cap, deposit-return, rights-waiver, entry-without-notice, non-refundable-deposit | 3 | Daylight condition check |
| Reduce deposit to $3,200 and change stated months | deposit-return, rights-waiver, entry-without-notice, non-refundable-deposit | 3 | Daylight condition check |
| Also make it refundable and change 45 days to 21 | rights-waiver, entry-without-notice | 2 | Daylight condition check |
| Also remove entry and waiver paragraphs | None detected | 1 | Commute timing |
| Add “Tenant does not waive all statutory rights. Landlord may not enter without notice.” | rights-waiver **false positive** | 1 | Daylight condition check |

The last case is the most urgent defect. The [waiver matcher](https://github.com/CodeBloodMe/clearrent/blob/bff5ba1/clearrent-tenantlaw/script.js#L215) sees the phrase inside a denial. The error then travels through [the hub](https://github.com/CodeBloodMe/clearrent/blob/bff5ba1/clearrent-hub/lib/review.js) into both planning desks. Even the positive demo has a limitation. An entry concern adds a task but alone does not raise the visit priority. Decide explicitly how to explain that behavior.

**Also reconcile the two demo paths before filming.** The [public California JSON example](https://clearrent-hub-oaw.satinfable128.chatgpt.site/demo/US-CA) returned four flags. The bundled text returned five, including non-refundable-deposit. The endpoint does not establish identical source text. Give each fixture an ID and compare results only on matching inputs. Never present the five-flag result as output from that endpoint.

## Ship in this order

1. **Accuracy and implementation.** Test affirmative waiver, explicit denial, mixed sentences, double negatives, missing rent and exceptions. Scope detection to individual clauses. Keep uncertain cases available for review. A denial alone must never trigger a definitive waiver warning or change the plan. A separate affirmative waiver must survive. Show ruleset dates. Do not present a clean screen as clearance to sign.
2. **Design and originality.** Add a second-draft comparison to the existing sample. Use one summary line, a side-by-side quote for the selected change and one action to copy remaining questions. On phones stack the quotes. Hide endpoints and diagnostics until expanded. Require fresh consent for changed text. If a desk declines or times out, keep earlier findings visible and mark the missing result.
3. **Implementation and community impact.** Give outside developers a copyable StatuteBook call using a fictional clause. Verify a successful response and a refusal from a separate test origin. The [hub bridge](https://clearrent-hub-oaw.satinfable128.chatgpt.site/bridge/agent-manifest.json) advertises the protocol version. It does not list a reusable review action there. Start with the existing desk. Seek an independent maintainer’s adoption before claiming it.
4. **Impact evidence.** Give five renters the same fictional pair in alternating order with and without the tool. Record how many correctly identify both remaining concerns, time to draft a useful question and whether anyone mistakes a flag for a legal verdict. Report raw counts and mistakes. This is a proposed usability test, with no outcomes claimed.

## A 100-second video after those fixes

- **0–15 s** — “The landlord cut the deposit in half. What did they leave in the lease?” Show both amounts and the two drafts.
- **15–35 s** — Show masked text, approve the law desk, then display what the other desks receive. Keep one readable clause on screen.
- **35–60 s** — Change only the amount. Show four concerns remain. Load the second version with the refund changes and focus on the two remaining clauses.
- **60–80 s** — Show why the daylight checklist persists, then remove the final two clauses and show the changed visit plan. Label the fictional area inputs.
- **80–100 s** — Copy the renter’s two questions. Show a separate site calling the desk successfully. End on the working URL. Use your own voice and actual product footage as required by the [submission rules](https://cognizant-agenticweb.devpost.com/rules).

## Verification record

- The [listing PR](https://github.com/cognizant-ai-labs/agentic-web/pull/438) was open at the last check, one row added, no deletions. The maintainers control inclusion.
- The official checker run against the live hub with `--scripted-only` returned PASS. P1, P3 and P6 passed. P4 was informational. It skipped P2 real inference and did not check P5 partner behavior. This is a test result, not a judging decision.
- Hosted Otari at `https://api.otari.ai/api/v1/chat/completions` returned HTTP 200 to the browser preflight and HTTP 401 to a request without a key. Hosted Qwen inference remains unverified. The [rules](https://cognizant-agenticweb.devpost.com/rules) make account creation optional.
- **Self-hosted Otari passed at 08:27:33 UTC on December 27.** I used the [competition’s self-hosting approach](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/providers/otari.md) with Otari 0.85.0 in a disposable Docker container and a local Ollama-compatible adapter to a real Llama 3 8B Instruct Q4_K_M model. The client used the public example’s flags and visit steps. The catalog returned 200 with the hub origin allowed. ClearRent’s own LlmClient received the complete generated text with finish reason stop. The test compares the trimmed model and client strings and checks one inference call. It exercised streaming through the gateway from Node. It did not test browser tool selection, partner consent, or hosted Qwen.
- **Content review failed.** The model asked about deposit exceptions and a daylight walkthrough, then volunteered a suggestion to waive entry notice. The facts did not support that suggestion. The installed GGUF also produced a tokenizer metadata warning. Keep rights-sensitive requests in reviewed templates. Constrain the model to selecting question IDs, and reject unknown IDs. Add a test that fails if a generated question invites the renter to surrender a protection.
- Reproduce with `node tests/local-otari.mjs` in this workspace with Docker Desktop running, ports 8042 and 19483 free, and the existing node-llama-cpp installation used by tests/live-model.mjs. The test pins the image digest and creates a temporary key. It needs the Llama 3 model at the default LM Studio path or CLEARRENT_GGUF. It uses only the fictional public case. The streaming assertions check transport. Review the text separately.

**Decision for Devpost:** Claim a live self-hosted Otari streaming test. Keep authenticated hosted inference, independently operated partner adoption, and the revised-draft interface out of the feature list until demonstrated.

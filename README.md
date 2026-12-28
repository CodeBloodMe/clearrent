# ClearRent

**Would you pay a $6,400 deposit on a $3,200 apartment?** ClearRent helps renters check a lease, ask the landlord a specific question and decide what to inspect during a walkthrough. Each specialist sees only the fields the renter approves.

[**Try the live demo**](https://clearrent-hub-oaw.satinfable128.chatgpt.site/) · [Agent manifest](https://clearrent-hub-oaw.satinfable128.chatgpt.site/agent-manifest.json) · [Published network](https://clearrent-hub-oaw.satinfable128.chatgpt.site/clearrent_hub.network.json) · [Live model test record](https://clearrent-hub-oaw.satinfable128.chatgpt.site/live-model-run.json)

## Try it without an account or API key

1. Open the hub and click **Try a sample lease**. Inspect the fictional lease. Eight detected private details have been replaced with placeholders.
2. Approve the StatuteBook request. Review the six flags sent to GeoGuard and the inspection priority sent to WalkScope. Approve both to see the full plan. Leave optional neighborhood lookups off.
3. Expand **See what was shared**. The California example produces four bridge requests across three desks. The signed report records endpoints, actions, field names and outcomes.
4. Open the deposit finding and read the linked source. The **$3,200 difference** assumes the standard limit applies. Use **Review the draft reply** to ask about exceptions. No email is sent automatically.
5. In **Proof**, select only the clauses you want to disclose. Choose **Send to Verifier**, then **Test Tamper** to compare a valid proof with an altered one.

## Compare a second draft

Select **Try a lower deposit**. The $3,200 reduction still leaves four concerns. **Try revised refund terms** leaves two. Open **Compare wording and findings** to inspect the changes. Remove the remaining two clauses to see the walkthrough switch to commute timing. With your own text, choose **Compare another draft** and paste the revision. The redacted baseline stays in tab memory. Editing either the lease or review options invalidates the current report.

## Independent integration

Choose the New York example and check it. Under **NYC building history**, select **Use public example**, then **Check with Mendby**. This separately approved action sends only the building address to [Mendby](https://mendby.pages.dev/). The result comes from a dated snapshot. A positive count adds a repair documentation question. The public example is separate from the fictional rental. [Integration guide and reusable desk example](docs/partner-guide.md).

## Public agent tools

[Run the six-action example on WalkScope](https://clearrent-livability-oaw.satinfable128.chatgpt.site/#renter-brief). Select **Prepare renter brief** and approve the public lookup. The WalkScope tool discovers the [ClearRent bridge](https://clearrent-hub-oaw.satinfable128.chatgpt.site/bridge/agent-manifest.json) in a separate origin, checks available reads, then uses a fictional revision to choose the applicable rules, checklist and remaining questions. No renter input is needed.

| Action | Input | Result |
|---|---|---|
| `get_agent_capabilities` | {} | Read catalog with names, descriptions and schemas |
| `list_supported_jurisdictions` | {} | Twelve codes, currencies and rule digest |
| `compare_public_examples` | Optional before and after stage names | Deposit change and cleared, new and remaining issues |
| `get_deposit_limits` | jurisdiction, e.g. US-CA | Benchmark, exceptions, sources and rule digest |
| `get_renter_checklist` | jurisdiction | Public move-in checklist |
| `get_negotiation_questions` | Optional issues array | Reviewed landlord questions keyed by issue ID |

Stages are original, lower, refundable and final. Only the fictional California revisions are available. Existing callers can still use get_public_overview, list_desks and list_jurisdictions. The public frame has no workspace actions and accepts no free-form lease or address inputs. See the [consumer code](clearrent-livability/renter-brief.js) and [partner guide](docs/partner-guide.md).

## Live deployments

Each link opens a separately deployed HTTPS site with its own browser runtime and manifest. All four deployments have the same owner.

| Live site | Input | Output | Inspect |
|---|---|---|---|
| [ClearRent Hub](https://clearrent-hub-oaw.satinfable128.chatgpt.site/) | Pasted text or locally extracted PDF text | Redaction preview, approvals, draft reply and signed report | [Source](clearrent-hub/) |
| [StatuteBook](https://clearrent-tenantlaw-oaw.satinfable128.chatgpt.site/) | Redacted text, jurisdiction and monthly rent | Clause checks and citations for 12 jurisdictions | [Manifest](https://clearrent-tenantlaw-oaw.satinfable128.chatgpt.site/agent-manifest.json) |
| [GeoGuard](https://clearrent-hazards-oaw.satinfable128.chatgpt.site/) | Six issue and hazard flags | Inspection tasks and priority | [Manifest](https://clearrent-hazards-oaw.satinfable128.chatgpt.site/agent-manifest.json) |
| [WalkScope](https://clearrent-livability-oaw.satinfable128.chatgpt.site/) | Priority and amenity counts when available | Visit order and route suggestions | [Manifest](https://clearrent-livability-oaw.satinfable128.chatgpt.site/agent-manifest.json) |

The hub reads the desks’ action catalogs and invokes their actions in sandboxed frames over MessageChannel. A deposit concern prioritizes documenting the property's condition. A heat alert moves the cooling check first. Declining GeoGuard's inspection request stops the dependent visit call.

Optional neighborhood checks share a selected area and, when available, coarse coordinates with the relevant desks. They use OpenStreetMap, Open-Meteo and USGS. A declined or failed area lookup leaves the lease review usable.

### Inspect the public examples

[California](https://clearrent-hub-oaw.satinfable128.chatgpt.site/demo/US-CA) · [New York](https://clearrent-hub-oaw.satinfable128.chatgpt.site/demo/US-NY) · [England](https://clearrent-hub-oaw.satinfable128.chatgpt.site/demo/GB-ENG)

These JSON endpoints take only a fictional example code. The hub calls the three Workers over HTTPS using the [same review logic](clearrent-hub/lib/review.js) as the interactive browser flow. The browser uses deterministic actions. Instant Q&A works without a key. Optional model-backed chat uses the Open Agentic Web runtime and the visitor's chosen provider.

## Verification

| Check | Result | Scope |
|---|---|---|
| Live WalkScope tool | 6/6 public calls passed | Approved from the WalkScope page. The hub returned 12 jurisdictions, a fictional $6,400 to $3,200 revision, a checklist and two remaining questions. Cancelling stopped before connecting. |
| [Rayo checker](https://github.com/akshit9162/rayo/blob/main/bin/check.mjs) | live_for_callers passed | The CLI detected nine shared reads. The daily search ranking updates independently. |
| [Hub bridge tests](tests/bridge.test.mjs) | 4/4 passed | Public catalog, 12 jurisdictions, 16 draft pairs and rejected inputs |
| [Core tests](tests/run-tests.mjs) | 69/69 passed | Redaction, clause matching, proofs, drafts and Q&A |
| [Revision tests](tests/revisions.test.mjs) | 8/8 passed | Negation, comparisons, model text guard, allowed questions and partner responses |
| [Review tests](tests/review.test.mjs) | 9/9 passed | Consent, data minimization, optional failures and dependent calls |
| [Public deployment tests](tests/public-sites.mjs) | 4/4 sites and 3/3 examples passed | CORS, manifests, networks, bridges, alternate heat route, input validation and rules consistency |
| Browser walkthrough | Passed | California sample, three approvals, four bridge requests, eight redactions and five concerns (four failures and one caution) |
| [Otari integration](tests/local-otari.mjs) | Passed locally | Self-hosted Otari 0.85.0 streamed a Llama 3 8B selection from the deployed California flags. The model selected deposit-cap. The app supplied the reviewed question. |
| Independent NYC lookup | Passed in the public browser | Mendby returned 30 open records for its public example in the December 26 snapshot. The visit questions updated. Counts may change. |
| [Live Llama 3 8B run](docs/live-model-run.json) | Passed | Local GGUF inference selected California and summarized the plan returned by the public example API |
| [Challenge conformance checker](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance) | Scripted overall pass | P1, P3 and P6 passed. P2 skipped live inference, P4 had no irreversible action to test and P5 was not checked. |

The Llama run used a separate [test harness](tests/live-model.mjs). The model loader warned about missing pre-tokenizer metadata in the local GGUF. The run passed its routing and response assertions. Authenticated hosted Otari acceptance remains unverified. The optional chat display guard checks complete replies before rendering and cannot catch every unsafe suggestion. The landlord question list uses fixed templates. These are developer test results, not a judging decision.

The [Otari harness](tests/local-otari.mjs) ran on December 27 at 14:20 UTC using Docker Desktop and a loopback Ollama-compatible adapter with node-llama-cpp. The model chose an allowed ID, the stream ended with stop, and the resulting question was “Which deposit limit applies, and can you document any exception?” The public no-key workflow selects questions deterministically. The [older free-text run](docs/live-model-run.json) predates the API change to include cautions.

## What the proof establishes

![ClearRent proof builder with selected clauses and the verifier’s successful result](docs/screenshots/05-merkle-proof.png)

The browser generates the signing key. The [selective disclosure proof](clearrent-hub/lib/merkle-disclosure.js) checks selected lines against a signed commitment while withholding other lines. It cannot establish who wrote or signed the original lease. The receipt covers the hub's bridge calls only.

[Redaction](clearrent-hub/lib/clearrent-scrub.js) can miss personal details. Inspect each payload before sharing. StatuteBook accepts up to 16,000 redacted characters per excerpt. Model chat can send messages and tool results to the selected provider. The rules are an educational snapshot. Check the linked sources and applicable exceptions before relying on an estimate.

## Run and test

Use Node.js 22 or newer. The checked-in application needs no install. Run these commands from the repository root.

~~~powershell
node tests/run-tests.mjs
node --test tests/review.test.mjs tests/revisions.test.mjs tests/bridge.test.mjs
node deploy/public-examples.mjs --check
node tests/public-sites.mjs
node serve-clearrent.mjs
~~~

Open [the local hub](http://127.0.0.1:8200/) with ports 8200–8203 free. Internet access is needed for the public tests, live data, external fonts, PDF.js and model-backed chat.

With a separate checkout of the [challenge repository](https://github.com/cognizant-ai-labs/agentic-web) at spec-repo, repeat the public scripted check.

~~~powershell
node spec-repo/conformance/check_site.mjs https://clearrent-hub-oaw.satinfable128.chatgpt.site/ --scripted-only
~~~

To reproduce the live model run, set CLEARRENT_GGUF to a compatible local instruct model file. The test writes docs/live-model-run.json. Review the output before updating the hosted copy.

~~~powershell
npm install --prefix ./node_modules/live-inference --ignore-scripts node-llama-cpp@3.22.5
node tests/live-model.mjs
~~~

After editing utility classes, rebuild the hub stylesheet.

~~~powershell
npm install --no-save --no-package-lock tailwindcss@3.4.17 @tailwindcss/forms@0.5.10
node node_modules/tailwindcss/lib/cli.js -c tailwind.config.cjs -o clearrent-hub/hub.css --minify
~~~

[Deployment notes](deploy/README.md) · [Devpost submission](docs/devpost.md) · [Browser demo outline](docs/demo.md)

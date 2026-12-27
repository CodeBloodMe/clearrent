# ClearRent

**Would you pay a $6,400 deposit on a $3,200 apartment?** ClearRent helps renters check a lease, ask the landlord a specific question and decide what to inspect during a walkthrough. Each specialist sees only the fields the renter approves.

[**Try the live demo**](https://clearrent-hub-oaw.satinfable128.chatgpt.site/) · [Agent manifest](https://clearrent-hub-oaw.satinfable128.chatgpt.site/agent-manifest.json) · [Published network](https://clearrent-hub-oaw.satinfable128.chatgpt.site/clearrent_hub.network.json) · [Live model test record](https://clearrent-hub-oaw.satinfable128.chatgpt.site/live-model-run.json)

## Try it without an account or API key

1. Open the hub and click **Try the sample**. Inspect the fictional lease. Eight detected private details have been replaced with placeholders.
2. Approve the StatuteBook request. Review the six flags sent to GeoGuard and the inspection priority sent to WalkScope. Approve both to see the full plan. Leave optional neighborhood lookups off.
3. Expand **See what was shared**. The California example produces four bridge requests across three desks. The signed report records endpoints, actions, field names and outcomes.
4. Open the deposit finding and read the linked source. The **$3,200 difference** assumes the standard limit applies. Use **Review the draft reply** to ask about exceptions. No email is sent automatically.
5. In **Proof**, select only the clauses you want to disclose. Choose **Send to Verifier**, then **Test Tamper** to compare a valid proof with an altered one.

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

## Verification · December 27, 2026

| Check | Result | Scope |
|---|---|---|
| [Core tests](tests/run-tests.mjs) | 69/69 passed | Redaction, clause matching, proofs, drafts and Q&A |
| [Review tests](tests/review.test.mjs) | 9/9 passed | Consent, data minimization, optional failures and dependent calls |
| [Public deployment tests](tests/public-sites.mjs) | 4/4 sites and 3/3 examples passed | CORS, manifests, networks, bridges, alternate heat route, input validation and rules consistency |
| Browser walkthrough | Passed | California sample, three approvals, four bridge requests, eight redactions and four flagged issues |
| [Live Llama 3 8B run](docs/live-model-run.json) | Passed | Local GGUF inference selected California and summarized the plan returned by the public example API |
| [Challenge conformance checker](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance) | Scripted overall pass | P1, P3 and P6 passed. P2 skipped live inference, P4 had no irreversible action to test and P5 was not checked. |

The Llama run used a separate [test harness](tests/live-model.mjs). The model loader warned about missing pre-tokenizer metadata in the local GGUF. The run passed its routing and response assertions. Live Otari acceptance remains unverified. These are developer test results, not a judging decision.

## What the proof establishes

![ClearRent proof builder with selected clauses and the verifier’s successful result](docs/screenshots/05-merkle-proof.png)

The browser generates the signing key. The [selective disclosure proof](clearrent-hub/lib/merkle-disclosure.js) checks selected lines against a signed commitment while withholding other lines. It cannot establish who wrote or signed the original lease. The receipt covers the hub's bridge calls only.

[Redaction](clearrent-hub/lib/clearrent-scrub.js) can miss personal details. Inspect each payload before sharing. StatuteBook accepts up to 16,000 redacted characters per excerpt. Model chat can send messages and tool results to the selected provider. The rules are an educational snapshot. Check the linked sources and applicable exceptions before relying on an estimate.

## Run and test

Use Node.js 22 or newer. The checked-in application needs no install. Run these commands from the repository root.

~~~powershell
node tests/run-tests.mjs
node --test tests/review.test.mjs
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

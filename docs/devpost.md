# Devpost submission

## Project name

ClearRent

## Elevator pitch

A landlord halves the deposit. ClearRent compares both leases, shows what still needs work and turns building records into questions for the visit.

## Try it out

- [Live website](https://clearrent-hub-oaw.satinfable128.chatgpt.site/)
- [Source code](https://github.com/CodeBloodMe/clearrent)
- [Public agent network](https://clearrent-hub-oaw.satinfable128.chatgpt.site/clearrent_hub.network.json)
- [Recorded live model test](https://clearrent-hub-oaw.satinfable128.chatgpt.site/live-model-run.json)

## Built with

JavaScript, HTML, CSS, Tailwind CSS, Open Agentic Web, MessageChannel, Web Crypto API, PDF.js, Cloudflare Workers, OpenStreetMap, Open-Meteo, USGS, Node.js, Llama 3

## Inspiration

The fictional lease in our demo asks for $6,400 up front as a deposit on a $3,200 apartment. It also contains a tenant's name, contact information and bank details. A renter who wants a second opinion on one clause has a good reason to hesitate before sharing the whole document.

ClearRent started with a question. How much of that lease does each specialist actually need to see?

## What it does

ClearRent reads pasted text or a PDF in the browser and previews detected personal details as placeholders. The renter reviews each proposed request. StatuteBook checks the redacted clauses against a rules snapshot covering 12 jurisdictions and links to the underlying sources.

In the California example, ClearRent identifies five concerns. The $3,200 difference between the requested deposit and the standard limit is a reason to ask whether an exception applies. ClearRent drafts that question and leaves the decision to send it with the renter.

The review continues at the property. GeoGuard turns six flags into inspection tasks. WalkScope uses the resulting priority to plan the visit. The sample calls for a daylight walkthrough and a signed condition report. If an optional weather check flags heat, the plan starts indoors with cooling instead.

## How we built it

The hub and three desks run on four separately deployed HTTPS origins. Each publishes an agent manifest and network. The hub discovers actions through the Open Agentic Web bridge and calls them through sandboxed frames using MessageChannel.

The desks exchange progressively smaller inputs. StatuteBook receives redacted text. GeoGuard's planning action receives boolean flags. WalkScope's planning action receives a priority and two amenity counts, with missing data marked explicitly. The basic walkthrough works without a location lookup or model key.

A signed receipt lists the calls. A renter can also disclose selected clauses with a salted Merkle proof. A recipient can check whether those lines match the browser's signed commitment. That check cannot authenticate the original landlord or lease.

## Challenges we ran into

A stalled map lookup used to hold up the lease review. We separated location checks from the core review and made them optional. We also found that loading rules for Instant Q&A contacted a partner before the visitor approved a review. Bundling the rules with the hub removed that startup request.

## Accomplishments

All 86 local tests passed. We tested a live Llama 3 8B model through self-hosted Otari. It selected a question ID from the deployed example’s concerns. ClearRent provides the actual wording from a reviewed list. We did not test an authenticated hosted Otari account. Public tests checked all four origins and three fictional leases. In a browser, the California review completed four bridge calls after three approvals. The receipt showed eight redactions.

In a separate live test, a local Llama 3 8B model selected the California example from a natural-language request and summarized the plan returned by the deployed sites. The public demo uses deterministic checks and offers optional model-backed chat.

## What we learned

A useful way to demonstrate collaboration is to change one input and watch the next specialist change its recommendation. The heat test does exactly that. A second test declines the inspection request and confirms the dependent visit request never runs.

## What changed after negotiation

The fictional California deposit falls from $6,400 to $3,200. Four concerns remain. Revised refund terms leave two questions about notice and rights. Removing those clauses changes the first visit task. The renter can inspect both versions and copy the questions without sending a message.

In New York, ClearRent also calls Mendby, an independent project. Only a separately approved building address is used for that lookup. A positive count in its NYC housing snapshot adds a request for repair records.

## What's next

Test the wording with renters and tenant advocates, add dated rule reviews by jurisdiction, and invite independent housing organizations to publish compatible desks.

## Testing instructions

1. Open the live website and choose **Try a sample lease**. No account or key is needed.
2. Review and approve each of the three payloads. Leave optional neighborhood lookups off.
3. Look for **3 / 3 desks**, **8 redactions** and **4 bridge requests**. Open the receipt and compare what each desk received.
4. Read the walkthrough plan, check the deposit citation and choose **Review the draft reply**.
5. Under **Proof**, select a clause, send it to the verifier and try **Test Tamper**.

6. Try a lower deposit, then revised refund terms. Compare the wording and the two open questions.
7. Select the New York sample and check the lease. In NYC building history choose Use public example and approve the Mendby lookup. This example uses a separate public building.

## Reusable components

- [Consent and review orchestration](https://github.com/CodeBloodMe/clearrent/blob/main/clearrent-hub/lib/review.js)
- [Browser redaction](https://github.com/CodeBloodMe/clearrent/blob/main/clearrent-hub/lib/clearrent-scrub.js)
- [Selective disclosure and verification](https://github.com/CodeBloodMe/clearrent/blob/main/clearrent-hub/lib/merkle-disclosure.js)

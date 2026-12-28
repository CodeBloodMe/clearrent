# Call ClearRent from another agent

Load the [public frame](https://clearrent-hub-oaw.satinfable128.chatgpt.site/bridge/action-bridge.html) with the competition's ActionBridgeClient. The [live consumer](https://clearrent-livability-oaw.satinfable128.chatgpt.site/#renter-brief) is the separately hosted WalkScope agent. Both deployments are maintained by ClearRent. Its prepare_renter_brief tool uses all six public reads after approval. Expand **View calls and results** for the names and combined output.

```js
import {ActionBridgeClient} from "./runtime/action-transport.js";
const url="https://clearrent-hub-oaw.satinfable128.chatgpt.site/bridge/action-bridge.html";
const client=new ActionBridgeClient(url,"ClearRent");
try {
  if (!confirm("Compare two public fictional lease examples with ClearRent?")) throw Error("Cancelled");
  await client.connect(false);
  const catalog=await client.request("catalog");
  async function read(name,args={}){
    if(!catalog.some(a=>a.name===name&&a.effect==="read")) throw Error("Missing read");
    return client.request("execute",{name,args,requestId:crypto.randomUUID(),slyData:{}});
  }
  const draft=await read("compare_public_examples",{before:"original",after:"refundable"});
  const questions=await read("get_negotiation_questions",{issues:draft.remaining});
  console.log(questions);
} finally { client.dispose(); }
```

Expected output includes the rights-waiver and entry-without-notice questions. Read get_agent_capabilities for supported values. Use only public arguments. A null months value means the ruleset supplies no flat benchmark. Never interpret it as zero. For the current source and exceptions, inspect the supplied citations.

After changing the bundled rules or examples, run `node deploy/public-examples.mjs` and review the regenerated public fixture before publishing.

## Use the ClearRent law desk from another site

[StatuteBook](https://clearrent-tenantlaw-oaw.satinfable128.chatgpt.site/agent-manifest.json) exposes three read actions to other origins. Use the [published module](https://clearrent-tenantlaw-oaw.satinfable128.chatgpt.site/bridge/bridge-actions.js) to inspect their schemas. There is no shared session or key. The following browser module assumes your site serves a local copy of the [competition runtime](../clearrent-hub/runtime/). Add the desk origin to your site's peer policy and allow framing it.

```js
import { ActionBridgeClient } from "./runtime/action-transport.js";

export async function example() {
  const origin = "https://clearrent-tenantlaw-oaw.satinfable128.chatgpt.site";
  const args = {
    jurisdiction: "US-CA",
    monthly_rent: 3200,
    redacted_text: "Security deposit is $6,400."
  };
  if (!confirm("Share this fictional clause with " + origin + "?\n" + JSON.stringify(args))) {
    return { cancelled: true };
  }
  const client = new ActionBridgeClient(origin + "/bridge/action-bridge.html", "StatuteBook");
  try {
    await client.connect(false);
    const catalog = await client.request("catalog");
    const name = "audit_lease_clauses";
    if (!catalog.some(action => action.name === name)) throw Error("Action unavailable");
    const result = await client.request("execute", {
      name, args, requestId: crypto.randomUUID(), slyData: {}
    });
    if (!result.ok) throw Error("Review unavailable");
    return result.findings.map(({id,severity}) => ({id,severity}));
  } finally {
    client.dispose();
  }
}
```

The fictional example should include a deposit-cap finding. A denial returns before opening the bridge. Never pass an unreviewed document. Keep the source local, redact identifiers, show the outgoing fields, and ask again if they change. A finding is a prompt to review the source and any exceptions.

## What ClearRent consumes

The New York review uses [Mendby's independent bridge](https://mendby.pages.dev/bridge/bridge-actions.js). The user can approve a single open_violations lookup after inspecting the address. The example is separate from the fictional lease. Mendby operates the lookup and maintains its own copy of public records. No endorsement or formal partnership is implied.

To reproduce, choose New York, check the sample, and complete the three desk prompts. In NYC building history select Use public example, then Check with Mendby. Cancel first and verify the review stays intact. Retry and inspect the address before approval. A positive record count adds a question about repair documentation. Editing the address clears the prior result. A missing address in the snapshot cannot prove a building is violation-free. The optional lookup runs after the signed lease report and is outside that report.

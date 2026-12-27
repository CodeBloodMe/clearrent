import { getLlama, LlamaChatSession } from "../node_modules/live-inference/node_modules/node-llama-cpp/dist/index.js";
import { homedir } from "node:os";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { PEERS } from "../clearrent-hub/lib/peers.js";

const hub = "https://clearrent-hub-oaw.satinfable128.chatgpt.site";
const modelPath = process.env.CLEARRENT_GGUF || homedir()+"/.lmstudio/models/lmstudio-community/Meta-Llama-3-8B-Instruct-GGUF/Meta-Llama-3-8B-Instruct-Q4_K_M.gguf";
async function get(url) {
  const res = await fetch(url,{redirect:"error",signal:AbortSignal.timeout(45000)});
  assert.equal(res.status,200,url+" returned "+res.status);
  return res.json();
}
const manifest = await get(hub+"/agent-manifest.json");
assert.deepEqual(new Set(manifest.allowed_peers),new Set(["https://mendby.pages.dev",...Object.values(PEERS).map(p=>p.origin)]));
const llama = await getLlama({gpu:false,build:"never"});
try {
  const model = await llama.loadModel({modelPath});
  const context = await model.createContext({contextSize:2048,threads:4});
  const session = new LlamaChatSession({contextSequence:context.getSequence()});
  const prompt = "Review the fictional San Francisco, California lease. What should I ask about the deposit and do on my walkthrough?";
  const grammar = await llama.createGrammarForJsonSchema({type:"object",properties:{
    jurisdiction:{type:"string",enum:["GB-ENG","US-NY","US-CA"]}
  },required:["jurisdiction"]});
  const choice = JSON.parse(await session.prompt("Route this request to the correct example by jurisdiction. "+prompt,{grammar,temperature:0,maxTokens:48}));
  assert.equal(choice.jurisdiction,"US-CA");
  console.log("Model selected",choice);
  const review = await get(hub+"/demo/"+choice.jurisdiction);
  assert.ok(review.fictional && review.flags.includes("deposit-cap"));
  assert.equal(review.inspection.priority,"condition");
  assert.equal(review.visit.priority,review.inspection.priority);
  assert.equal(review.visit.steps.length,3);
  assert.deepEqual(review.sources.map(url=>new URL(url).origin),Object.values(PEERS).map(p=>p.origin));
  const summary = await session.prompt("The three desks returned these facts: "+JSON.stringify({
    flags:review.flags,inspection:review.inspection.tasks,visit:review.visit.steps
  })+" Write exactly two short sentences for the renter. Ask the landlord about the deposit limit and any exceptions. Then suggest one specific step from the visit plan. Include no names, amounts, or legal conclusions.",{temperature:0,maxTokens:110});
  console.log(summary);
  assert.match(summary,/deposit/i);
  assert.match(summary,/walkthrough|daylight|condition|checklist|transit|grocer/i);
  assert.doesNotMatch(summary,/\$|Maya|@|\d{3}-\d{2}-\d{4}/);
  const evidence={timestamp:new Date().toISOString(),hub,model:modelPath.split(/[\\/]/).pop(),prompt,choice,review,summary};
  await writeFile("docs/live-model-run.json",JSON.stringify(evidence,null,2)+"\n");
  console.log("PASS: live model → hub → StatuteBook → GeoGuard → WalkScope → live model");
} finally { await llama.dispose(); }

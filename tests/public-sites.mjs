import {StatuteBookApp} from "../clearrent-tenantlaw/script.js";
import {SAMPLE_LEASES} from "../clearrent-hub/lib/samples.js";
import {scrubPii} from "../clearrent-hub/lib/clearrent-scrub.js";
import assert from "node:assert/strict";
import { PEERS } from "../clearrent-hub/lib/peers.js";
import { readFile } from "node:fs/promises";
const hub = "https://clearrent-hub-oaw.satinfable128.chatgpt.site";
const sites = [hub, ...Object.values(PEERS).map(p => p.origin)];
assert.equal(new Set(sites).size,4);
async function request(url, init = {}, expected = 200) {
  const res = await fetch(url, {redirect:"error",signal:AbortSignal.timeout(30000), ...init});
  assert.equal(res.status,expected,url);
  assert.equal(res.headers.get("access-control-allow-origin"),"*");
  return res;
}
for (const origin of sites) {
  const manifest = await (await request(origin+"/agent-manifest.json")).json();
  const network = new URL(manifest.networks[0].hocon, origin);
  assert.equal(network.origin,origin);
  await request(network);
  await request(origin+"/bridge/action-bridge.html");
  console.log("PASS",origin);
}
for(const code of ["US-CA","US-NY","GB-ENG"]){
  const demo=await (await request(hub+"/demo/"+code)).json();
  const {text,tenantName,rent}=SAMPLE_LEASES[code];
  StatuteBookApp.data=JSON.parse(await readFile("clearrent-tenantlaw/rules.json","utf8"));
  const local=await StatuteBookApp.auditLeaseClauses(code,scrubPii(text,[tenantName]).redactedText,rent);
  assert.deepEqual(demo.flags,local.findings.filter(f=>["warn","fail"].includes(f.severity)).map(f=>f.id));
  assert.equal(demo.fixtureId,code+"-v1");
  assert.equal(demo.jurisdiction,code);
  assert.equal(demo.inspection.priority,demo.visit.priority);
  assert.equal(demo.visit.steps.length,3);
  assert.equal(demo.fictional,true);
  console.log("PASS",code,demo.flags,demo.visit.priority);
}
const plan=PEERS.hazards.origin+"/actions/plan_inspection";
const post=body=>({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
const flags={heat:true,air:false,seismic:false,waiver:true,entry:true,deposit:true};
await request(plan,post({...flags,redacted_text:"unexpected"}),400);
const inspection=await (await request(plan,post(flags))).json();
assert.equal(inspection.priority,"indoor");
const visit=await (await request(PEERS.livability.origin+"/actions/plan_visit",post({priority:inspection.priority,transit:6,grocery:0}))).json();
assert.match(visit.steps[0],/cooling/);
assert.match(visit.steps[2],/No grocers/);
assert.deepEqual(await (await request(hub+"/rules.json")).json(),await (await request(PEERS.tenantlaw.origin+"/rules.json")).json());
assert.deepEqual(await (await request(hub+"/live-model-run.json")).json(),JSON.parse(await readFile("clearrent-hub/live-model-run.json","utf8")));
console.log("PASS alternate route, input validation, rules consistency and recorded model output");

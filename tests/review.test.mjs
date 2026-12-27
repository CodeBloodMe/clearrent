import assert from "node:assert/strict";
import test from "node:test";
import { review } from "../clearrent-hub/lib/review.js";
import { ClearRentApp } from "../clearrent-hub/script.js";

const input = { jurisdiction: "US-CA", monthlyRent: 3200, area: "Example City",
  scrubbed: { redactedText: "Rent is $3200" } };
const peers = Object.fromEntries(["tenantlaw", "hazards", "livability"].map(name => [name, { name }]));
const yes = () => true;

test("declining the lease sends nothing", async () => {
  await assert.rejects(review(input, peers, () => false, assert.fail), /cancelled/);
});
test("oversized excerpts stop before consent", async () => {
  await assert.rejects(review({ ...input, scrubbed: { redactedText: "x".repeat(16001) } }, peers, assert.fail, assert.fail), /shorter/);
});
test("lease-only receipt contains field names and no values", async () => {
  const result = await review({ ...input, area: "" }, peers, yes, () => ({}));
  assert.deepEqual(result.receipt.map(x => x.action), ["audit_lease_clauses", "get_rules"]);
  assert.equal(JSON.stringify(result.receipt).includes("3200"), false);
  assert.ok(result.hazardResult.skipped && result.walkResult.skipped);
});
test("area desks never receive lease fields", async () => {
  const calls = [];
  await review(input, peers, yes, (peer, action, args) => {
    calls.push(args);
    return { location: { lat: 1, lon: 2 } };
  });
  assert.deepEqual(calls.slice(2), [{ area: input.area }, { area: input.area, lat: 1, lon: 2 }]);
});
test("optional outage retains findings and independent permission", async () => {
  const r = await review(input, peers, p => p !== peers.livability, p => {
    if (p === peers.hazards) throw new Error("offline");
    return { failCount: 4 };
  });
  assert.equal(r.lawResult.failCount, 4);
  assert.equal(r.receipt.at(-1).status, "Failed");
  assert.ok(r.walkResult.skipped);
});
test("workspace tool withholds lease text and unreviewed area", () => {
  Object.assign(ClearRentApp.state, { rawLease: "private clause", area: "private location" });
  assert.doesNotMatch(JSON.stringify(ClearRentApp.page.getState()), /private clause|private location/);
});

import { planInspection } from "../clearrent-hazards/inspection.js";
import { planVisit } from "../clearrent-livability/visit.js";
test("only minimal flags and counts reach the planning desks", async () => {
  const calls=[];
  const r=await review({...input,area:"",collaborate:true},peers,yes,(peer,action,args)=>{
    calls.push([action,args]);
    if(action==="plan_inspection") return planInspection(args);
    if(action==="plan_visit") return planVisit(args);
    return {findings:[{id:"deposit-cap",severity:"fail"}]};
  });
  assert.deepEqual(calls.slice(2),[
    ["plan_inspection",{waiver:false,entry:false,deposit:true,heat:false,air:false,seismic:false}],
    ["plan_visit",{priority:"condition",transit:-1,grocery:-1}]
  ]);
  assert.match(r.visit.steps[0],/daylight/);
});
test("a different risk changes the downstream route",()=>{
  const priority=planInspection({heat:true,deposit:true}).priority;
  assert.equal(priority,"indoor");
  assert.match(planVisit({priority,transit:1,grocery:0}).steps[0],/cooling/);
});
test("denying inspection prevents the dependent visit call",async()=>{
  const r=await review({...input,area:"",collaborate:true},peers,p=>p===peers.tenantlaw,p=>{
    assert.equal(p,peers.tenantlaw);
    return {findings:[]};
  });
  assert.ok(r.visit.skipped);
  assert.equal(r.receipt.length,2);
});

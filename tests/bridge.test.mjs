import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {ActionRegistry,validateData} from "../clearrent-hub/runtime/actions.js";
import {registerActions} from "../clearrent-hub/bridge/bridge-actions.js";

const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)));
const data=read("../clearrent-hub/rules.json");
const scope={base:"https://example.org",network:"clearrent_hub"};
const registry=new ActionRegistry();
registerActions({register:d=>registry.register(scope,d)});
const entries=new Map([...registry.entries.values()].map(e=>[e.name,e]));
const names=["list_supported_jurisdictions","get_deposit_limits","get_renter_checklist","compare_public_examples","get_negotiation_questions","get_agent_capabilities"];
const call=async(name,args={})=>{
  const e=entries.get(name);
  validateData(e.inputSchema,args);
  const result=await e.execute(args);
  assert.equal(result.ok,true);
  assert.doesNotMatch(JSON.stringify(result),/Maya Chen|555-0192|123-45-6789|994821004455/);
  return result;
};
test.before(()=>test.mock.method(globalThis,"fetch",async url=>{
  assert.ok(["/rules.json","/bridge/public-examples.json"].some(s=>new URL(url).pathname.endsWith(s)));
  return new Response(readFileSync(new URL(url)));
}));
test.after(()=>test.mock.restoreAll());
test("public catalog contains only explicitly shared reads",async()=>{
  assert.equal(entries.size,9);
  for(const e of entries.values()){
    assert.equal(e.effect,"read");
    assert.equal(e.availability,"bridge");
    assert.deepEqual(e.callerOrigins,["*"]);
    assert.equal(e.inputSchema.additionalProperties,false);
    await assert.rejects(call(e.name,{lease:"private"}));
  }
  const caps=await call("get_agent_capabilities");
  assert.deepEqual(caps.reads.map(x=>x.name).sort(),[...entries.keys()].sort());
  const manifest=read("../clearrent-hub/agent-manifest.json");
  const network=read("../clearrent-hub/clearrent_hub.network.json");
  for(const name of names){
    assert.ok(manifest.actions.agentTools.includes(name));
    assert.ok(network.tools[0].tools.includes("website_"+name));
  }
});
test("12 jurisdictions use the same benchmarks and have checklists",async()=>{
  const list=await call("list_supported_jurisdictions");
  assert.deepEqual(list,await call("list_jurisdictions"));
  assert.equal(list.jurisdictions.length,12);
  for(const {code:jurisdiction} of list.jurisdictions){
    const limits=await call("get_deposit_limits",{jurisdiction});
    assert.equal(limits.maxDepositMonths,data.jurisdictions[jurisdiction].maxDepositMonths??null);
    assert.equal(limits.rulesSha256,list.rulesSha256);
    assert.ok(limits.sources.length,jurisdiction);
    assert.ok((await call("get_renter_checklist",{jurisdiction})).items.length);
  }
});
test("all 16 public draft pairs and the resulting questions",async()=>{
  const stages={original:5,lower:4,refundable:2,final:0};
  for(const before in stages)for(const after in stages){
    const d=await call("compare_public_examples",{before,after});
    assert.equal(d.remaining.length+d.added.length,stages[after]);
    assert.equal(d.remaining.length+d.cleared.length,stages[before]);
  }
  const d=await call("compare_public_examples");
  assert.equal(d.depositChange,-3200);
  const q=await call("get_negotiation_questions",{issues:d.remaining});
  assert.deepEqual(q.questions.map(x=>x.id),["rights-waiver","entry-without-notice"]);
  assert.ok((await call("get_negotiation_questions")).questions.length>=10);
});
test("reject free text, unsupported codes, unknown issues, and out-of-bounds inputs",async()=>{
  for(const name of ["get_deposit_limits","get_renter_checklist"]){
    await assert.rejects(call(name));
    await assert.rejects(call(name,{jurisdiction:"XX"}));
    await assert.rejects(call(name,{jurisdiction:"US-CA",address:"private"}));
  }
  await assert.rejects(call("compare_public_examples",{after:"constructor"}));
  await assert.rejects(call("get_negotiation_questions",{issues:["anything"]}));
  await assert.rejects(call("get_negotiation_questions",{issues:Array(30).fill("deposit-cap")}));
});

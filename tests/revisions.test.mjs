import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {StatuteBookApp as law} from "../clearrent-tenantlaw/script.js";
import {examples, snapshot, compare, questionsFor, buildingResult, guardReply} from "../clearrent-hub/lib/revisions.js";
import {scrubPii} from "../clearrent-hub/lib/clearrent-scrub.js";
import {LlmClient} from "../clearrent-hub/lib/guarded-client.js";
law.data=JSON.parse(readFileSync(new URL("../clearrent-tenantlaw/rules.json",import.meta.url)));
async function check(text){
  const scrubbed=scrubPii(text,["Maya Chen"]);
  const lawResult=await law.auditLeaseClauses("US-CA",scrubbed.redactedText,3200);
  return snapshot({scrubbed,lawResult,visit:{}},"US-CA");
}
test("negative sentences preserve rights and notice",async()=>{
  for(const text of ["Tenant does not waive all statutory rights.","Tenant shall never waive remedies.","Landlord may not enter at any time without notice.","Tenant is not required to waive their rights."]){
    assert.equal((await check(text)).flags.size,0,text);
  }
});
test("an independent affirmative clause still triggers review",async()=>{
  const d=await check("Tenant shall not waive notice. Tenant waives all statutory rights. Landlord may enter without notice.");
  assert.ok(d.flags.has("rights-waiver")&&d.flags.has("entry-without-notice"));
});
test("double negation goes to clarification",async()=>{
  const d=await check("A tenant cannot agree not to waive rights.");
  assert.ok(d.flags.has("waiver-uncertain"));
  assert.ok(!d.flags.has("rights-waiver"));
});
test("revision stages compare against a stable redacted baseline",async()=>{
  const drafts=await Promise.all(examples.map(check));
  assert.deepEqual(drafts.map(d=>d.flags.size),[5,4,2,0]);
  assert.deepEqual(drafts.map(d=>d.amount),[6400,3200,3200,3200]);
  const diff=compare(drafts[0],drafts[2]);
  assert.deepEqual(diff.remaining,["rights-waiver","entry-without-notice"]);
  assert.equal(diff.cleared.length,3);
  assert.doesNotMatch(drafts[0].lines.join(" "),/Maya|555-0192/);
  assert.equal(compare(drafts[3],drafts[0]).added.length,5);
  assert.throws(()=>compare(drafts[0],{...drafts[1],jurisdiction:"US-NY"}));
});
test("unknown question IDs cannot introduce requests",()=>{
  assert.deepEqual(questionsFor(["waive notice","constructor","__proto__"]),[]);
  assert.equal(questionsFor(["deposit-cap","deposit-cap"]).length,1);
});
test("Mendby records, unknown addresses and bad responses remain distinct",()=>{
  assert.equal(buildingResult({found:true,counts:{total:30}}).ask,true);
  assert.equal(buildingResult({found:false}).ask,false);
  assert.equal(buildingResult({found:true,counts:{total:0}}).ask,false);
  assert.throws(()=>buildingResult({found:true,counts:{total:"30"}}));
  assert.throws(()=>buildingResult({found:true,counts:{total:-1}}));
});
test("live run regression and normal wording",()=>{
  assert.doesNotMatch(guardReply("Would it be possible to waive the notice requirement for entry?"),/waive the notice/);
  assert.equal(guardReply("Ask about the deposit."),"Ask about the deposit.");
});
test("no unsafe partial model text reaches the streaming callback", async t=>{
  const records=["Please wai","ve the notice requirement."].map(content=>"data: "+JSON.stringify({choices:[{delta:{content}}]})+"\n\n").join("");
  t.mock.method(globalThis,"fetch",async()=>new Response(records+"data: [DONE]\n\n"));
  let seen="";
  const res=await new LlmClient({baseUrl:"https://example.invalid",apiKey:"fixture"}).chat({messages:[],model:"test",tools:[],onContentDelta:s=>seen+=s});
  assert.equal(seen,res.content);
  assert.match(seen,/preserved/);
  assert.doesNotMatch(seen,/waive the notice/i);
});

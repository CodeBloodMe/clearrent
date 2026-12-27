import { StatuteBookApp } from "../clearrent-tenantlaw/script.js";
import { inspectionAction } from "../clearrent-hazards/inspection.js";
import { visitAction } from "../clearrent-livability/visit.js";
import { validateData } from "../clearrent-hub/runtime/actions.js";
import { SAMPLE_LEASES } from "../clearrent-hub/lib/samples.js";
import { scrubPii } from "../clearrent-hub/lib/clearrent-scrub.js";
import { PEERS } from "../clearrent-hub/lib/peers.js";
import { review } from "../clearrent-hub/lib/review.js";

const headers = {"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Methods":"GET,HEAD,POST,OPTIONS",
  "Access-Control-Allow-Headers":"Content-Type", "X-Content-Type-Options":"nosniff", "Cache-Control":"no-store"};
const json = (data,status=200) => Response.json(data,{status,headers});
const types = {html:"text/html",js:"text/javascript",mjs:"text/javascript",json:"application/json",css:"text/css"};

async function fixture(code) {
  const sample = SAMPLE_LEASES[code];
  const scrubbed = scrubPii(sample.text,[sample.tenantName]);
  if (DESK === "tenantlaw") {
    const text = assets["/rules.json"];
    const hash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
    StatuteBookApp.hash = Array.from(new Uint8Array(hash), x=>x.toString(16).padStart(2,"0")).join("");
    StatuteBookApp.data = JSON.parse(text);
    return json({law: await StatuteBookApp.auditLeaseClauses(code,scrubbed.redactedText,sample.rent),
      meta: await StatuteBookApp.getRules(code)});
  }
  if (DESK !== "hub") return json({error:"Unknown route"},404);
  const response = await fetch(PEERS.tenantlaw.origin + "/demo/" + code);
  if (!response.ok) throw Error("StatuteBook unavailable");
  const {law,meta} = await response.json();
  const r = await review({jurisdiction:code, monthlyRent:sample.rent, scrubbed, collaborate:true},PEERS,()=>true,
    async (peer,action,args) => {
      if (action==="audit_lease_clauses") return law;
      if (action==="get_rules") return meta;
      const res = await fetch(peer.origin+"/actions/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(args)});
      if(!res.ok) throw Error("Desk failed");
      return res.json();
    });
  if(!r.visit.steps) return json({error:"Walkthrough unavailable"},502);
  return json({fictional:true,fixtureId:code+"-v1",jurisdiction:code, flags:law.findings.filter(f=>["warn","fail"].includes(f.severity)).map(f=>f.id),
    inspection:r.inspection,visit:r.visit, sources:[PEERS.tenantlaw.origin+"/demo/"+code,
      PEERS.hazards.origin+"/actions/plan_inspection",PEERS.livability.origin+"/actions/plan_visit"]});
}

export default {
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (req.method==="OPTIONS") return new Response(null,{status:204,headers});
    if(req.method==="POST"){
      const action = DESK==="hazards"?inspectionAction:DESK==="livability"?visitAction:null;
      if(!action || path!=="/actions/"+action.name) return json({error:"Unknown action"},404);
      if(Number(req.headers.get("content-length")??Infinity)>1024) return json({error:"Size limit"},413);
      try {
        const args=await req.json();
        validateData(action.inputSchema,args);
        return json(action.execute(args));
      } catch {return json({error:"Invalid input"},400)}
    }
    if (!["GET","HEAD"].includes(req.method)) return json({error:"Unsupported method"},405);
    if(/^\/demo\/(US-CA|US-NY|GB-ENG)$/.test(path)) {
      try {return await fixture(path.slice(6))} catch {return json({error:"Demo unavailable"},502)}
    }
    const key=path==="/"?"/index.html":path;
    if(!Object.hasOwn(assets,key)) return json({error:"Not found"},404);
    return new Response(req.method==="HEAD"?null:assets[key],{headers:{...headers,
      "Content-Type":(types[key.split(".").pop()]||"text/plain")+"; charset=utf-8"}});
  }
};

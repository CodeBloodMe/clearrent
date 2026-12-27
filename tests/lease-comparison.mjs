import {readFileSync} from "node:fs";
import {StatuteBookApp as law} from "../clearrent-tenantlaw/script.js";
import {SAMPLE_LEASES} from "../clearrent-hub/lib/samples.js";
import {scrubPii} from "../clearrent-hub/lib/clearrent-scrub.js";
import {review} from "../clearrent-hub/lib/review.js";
import {PEERS} from "../clearrent-hub/lib/peers.js";
import {planInspection} from "../clearrent-hazards/inspection.js";
import {planVisit} from "../clearrent-livability/visit.js";
law.data=JSON.parse(readFileSync(new URL("../clearrent-tenantlaw/rules.json",import.meta.url)));
const {rent,text,tenantName}=SAMPLE_LEASES["US-CA"];
const price=text.replace("$6,400 (2 months","$3,200 (1 month");
const terms=price.replace("non-refundable","refundable").replace("45 days","21 days");
const shorter=terms.split("3. ENTRY")[0];
const actions={
  audit_lease_clauses:a=>law.auditLeaseClauses(a.jurisdiction,a.redacted_text,a.monthly_rent),
  get_rules:a=>law.getRules(a.jurisdiction),
  plan_inspection:planInspection,plan_visit:planVisit
};
for(const [label,lease] of Object.entries({original:text,price,terms,shorter,negated:shorter+" Tenant does not waive all statutory rights. Landlord may not enter without notice."})){
  const result=await review({jurisdiction:"US-CA",monthlyRent:rent,scrubbed:scrubPii(lease,[tenantName]),collaborate:true},PEERS,()=>true,(_,name,input)=>actions[name](input));
  console.log(label,result.lawResult.findings.filter(f=>["warn","fail"].includes(f.severity)).map(f=>f.id).join(",")||"none",result.visit.priority,result.inspection.tasks.length);
}

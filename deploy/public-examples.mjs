// Publish only the results of the four fixed fictional revisions, never the lease.
import {readFileSync,writeFileSync} from "node:fs";
import {examples} from "../clearrent-hub/lib/revisions.js";
import {StatuteBookApp} from "../clearrent-tenantlaw/script.js";
import {scrubPii} from "../clearrent-hub/lib/clearrent-scrub.js";
import {SAMPLE_LEASES} from "../clearrent-hub/lib/samples.js";

const rules=JSON.parse(readFileSync(new URL("../clearrent-hub/rules.json",import.meta.url)));
StatuteBookApp.data=rules;
const {tenantName,rent}=SAMPLE_LEASES["US-CA"];
const revisions={};
for(const [index,key] of ["original","lower","refundable","final"].entries()){
  const {redactedText}=scrubPii(examples[index],[tenantName]);
  const law=await StatuteBookApp.auditLeaseClauses("US-CA",redactedText,rent);
  revisions[key]={deposit:law.extractedDepositAmount,issues:law.findings.filter(f=>["warn","fail"].includes(f.severity)).map(f=>f.id)};
}
const target=new URL("../clearrent-hub/bridge/public-examples.json",import.meta.url);
const output=JSON.stringify({fictional:true,jurisdiction:"US-CA",currency:"USD",rent,revisions},null,2)+"\n";
if(process.argv.includes("--check")){
  if(readFileSync(target,"utf8").replaceAll("\r","")!==output)throw Error("Refresh fixtures with node deploy/public-examples.mjs");
}else writeFileSync(target,output);

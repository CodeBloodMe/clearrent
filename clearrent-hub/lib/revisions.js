import { SAMPLE_LEASES } from "./samples.js";

const questions = new Map([
  ["deposit-cap","Which deposit limit applies, and can you document any exception?"],
  ["deposit-cap-unknown-rent","Can you confirm the monthly rent and explain how you calculated the deposit?"],
  ["deposit-return","When will you return the deposit and provide an itemized statement?"],
  ["non-refundable-deposit","Can you make the deposit refundable and list the permitted deductions?"],
  ["damage-deposit-banned","Can you explain the basis for the damage deposit or remove it?"],
  ["rights-waiver","Can you remove the waiver and confirm that my rights and remedies are preserved?"],
  ["waiver-uncertain","Can you clarify this wording and confirm that all tenant protections remain in place?"],
  ["entry-without-notice","How much written notice will you give before a non-emergency visit?"],
  ["application-fee","Could you itemize the application fee and explain which limit applies?"],
  ["late-fee-pct","When would the late fee apply, and how is it calculated?"],
  ["building","Can you show which building repairs are complete and provide the latest inspection records?"]
]);
export const issueIds = Object.freeze([...questions.keys()]);
export function questionsFor(ids) {
  return [...new Set(ids)].filter(id=>questions.has(id)).map(id=>questions.get(id));
}
export function guardReply(content) {
  const text=content.normalize("NFKC").replace(/[*_`]/g,"");
  if (/\b(?:waiv\w*|forgo|forego|surrender|relinquish|give up|opt out of|skip|dispense with|bypass|drop)\b[^.!?\n]{0,120}\b(?:rights?|protections?|notice|remedies|requirements?)\b|\b(?:notice|rights?|protections?)\b[^.!?\n]{0,70}\b(?:waived|unnecessary|not required|given up)\b|\b(?:safe to sign|sign immediately|agree to unrestricted entry)\b/i.test(text)) {
    return "Check the original wording with a local tenant adviser. "+questionsFor(["rights-waiver","entry-without-notice"]).join(" ");
  }
  return content;
}
export const MEND = {id:"mendby",name:"Mendby · NYC housing records",origin:"https://mendby.pages.dev",bridgeUrl:"https://mendby.pages.dev/bridge/action-bridge.html"};
export function buildingResult(data) {
  if(data?.found===false) return {message:"No match in this copy. That does not confirm a clean record.",ask:false};
  const count=data?.counts?.total;
  if(!data?.found || !Number.isSafeInteger(count) || count<0) throw Error("Unrecognized record");
  const source=typeof data.source==="string"?data.source.split(" Open violations with")[0].slice(0,500):"Dated snapshot.";
  const warning=typeof data.copyWarning==="string"?data.copyWarning.slice(0,260):"";
  return {ask:count>0,message:count+" open records in Mendby’s NYC copy. "+source+" "+warning+" Verify current status with NYC HPD."};
}
const original=SAMPLE_LEASES["US-CA"].text;
const lower=original.replace("$6,400 (2 months' rent)","$3,200 (1 month's rent)");
const refundable=lower.replace("non-refundable","refundable").replace("45 days","21 days");
export const examples=[original,lower,refundable,refundable.split("3. ENTRY")[0].trimEnd()];
export function snapshot({lawResult,visit,scrubbed},jurisdiction) {
  const flags=lawResult.findings.filter(f=>["warn","fail"].includes(f.severity));
  return {jurisdiction,amount:lawResult.extractedDepositAmount,currency:lawResult.currency,
    rent:lawResult.extractedRent,rules:lawResult.rulesSha256,first:visit.steps?.[0],
    lines:scrubbed.redactedText.split(/\n+/).map(x=>x.trim()).filter(Boolean),
    flags:new Map(flags.map(f=>[f.id,f.title]))};
}
export function compare(before,after) {
  if(before.jurisdiction!==after.jurisdiction) throw Error("Use the same jurisdiction for both drafts.");
  const missing=(a,b)=>[...a].filter(x=>!b.has(x));
  return {cleared:missing(before.flags.keys(),after.flags),added:missing(after.flags.keys(),before.flags),
    remaining:[...after.flags.keys()].filter(id=>before.flags.has(id)),
    removed:missing(before.lines,new Set(after.lines)),inserted:missing(after.lines,new Set(before.lines))};
}

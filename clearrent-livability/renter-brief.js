import {ActionBridgeClient} from "./runtime/action-transport.js";

const origin=["localhost","127.0.0.1"].includes(location.hostname)
  ? "http://127.0.0.1:8200" : "https://clearrent-hub-oaw.satinfable128.chatgpt.site";
export const actionsNeeded=["get_agent_capabilities","list_supported_jurisdictions",
  "compare_public_examples","get_deposit_limits","get_renter_checklist","get_negotiation_questions"];

// Every request uses only fictional example IDs and fixed public categories.
// Never forward arbitrary data from the page, the model, or another site.
export async function renterBrief(){
  if(!confirm("Ask "+origin+" for six public reads about the fictional California lease? Only public categories and example IDs will be sent. Your address and lease stay out of this request.")){
    return {ok:false,reason:"Cancelled before connecting."};
  }
  const client=new ActionBridgeClient(origin+"/bridge/action-bridge.html","ClearRent Hub");
  const calls=[];
  try {
    await client.connect(false);
    const catalog=await client.request("catalog");
    const read=async(name,args={})=>{
      if(!actionsNeeded.includes(name)||!catalog.some(a=>a.name===name&&a.effect==="read"&&a.availability==="bridge"))
        throw Error("Missing public read: "+name);
      const reply=await client.request("execute",{name,args,requestId:crypto.randomUUID(),slyData:{}});
      if(!reply?.ok)throw Error("Read failed: "+name);
      calls.push(name);
      return reply;
    };
    const caps=await read("get_agent_capabilities");
    if(!caps.publicOnly||!actionsNeeded.every(key=>caps.reads.some(r=>r.name===key)))throw Error("Unexpected capabilities");
    const coverage=await read("list_supported_jurisdictions");
    const draft=await read("compare_public_examples",{before:"original",after:"refundable"});
    if(!draft.fictional||draft.jurisdiction!=="US-CA"||!coverage.jurisdictions.some(j=>j.code===draft.jurisdiction))
      throw Error("Example or coverage mismatch");
    const scope={jurisdiction:draft.jurisdiction};
    const limits=await read("get_deposit_limits",scope);
    const checklist=await read("get_renter_checklist",scope);
    const issues=["rights-waiver","entry-without-notice"].filter(id=>draft.remaining.includes(id));
    const result=await read("get_negotiation_questions",{issues});
    if(limits.rulesSha256!==coverage.rulesSha256||!checklist.items.length||issues.length!==2||
      !issues.every(id=>result.questions.some(q=>q.id===id&&q.text)))throw Error("Incomplete public brief");
    return {ok:true,fictional:true,origin,calls,coverage:coverage.jurisdictions.length,
      original:draft.before.deposit,revised:draft.after.deposit,currency:draft.currency,
      benchmarkMonths:limits.maxDepositMonths,exceptions:limits.exceptions,checklist:checklist.items,
      questions:result.questions,disclaimer:limits.disclaimer};
  }catch(error){
    return {ok:false,calls,reason:"Could not complete the public brief. "+error.message};
  }finally{client.dispose()}
}

const button=document.getElementById("build-brief");
if(button)button.onclick=async()=>{
  const out=document.getElementById("brief-result");
  button.disabled=true;
  out.textContent="Checking ClearRent’s public catalog…";
  try{
    const brief=await renterBrief();
    if(!brief.ok){out.textContent=brief.reason;return}
    out.textContent="";
    const line=(tag,text)=>out.append(Object.assign(document.createElement(tag),{textContent:text}));
    const money=new Intl.NumberFormat("en-US",{style:"currency",currency:brief.currency,maximumFractionDigits:0});
    line("strong",brief.calls.length+" public reads · "+brief.coverage+" jurisdictions · Fictional California example");
    line("p","Deposit changed from "+money.format(brief.original)+" to "+money.format(brief.revised)+". Standard benchmark in the example: "+brief.benchmarkMonths+" month of rent. Check exceptions.");
    line("h4","Questions still open");
    for(const q of brief.questions)line("p",q.text);
    line("h4","Prepare for the visit");
    for(const item of brief.checklist)line("p",item.text);
    line("small","Educational example only. Verify local requirements and exceptions.");
    const details=document.createElement("details");
    details.append(Object.assign(document.createElement("summary"),{textContent:"View calls and results"}));
    details.append(Object.assign(document.createElement("pre"),{className:"redacted-box",textContent:JSON.stringify(brief,null,2)}));
    out.append(details);
  }finally{button.disabled=false}
};

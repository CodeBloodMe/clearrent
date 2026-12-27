import {compare,examples,snapshot,MEND,buildingResult,questionsFor} from "./revisions.js";
import {formatMoney} from "./action-kit.js";
const el=id=>document.getElementById(id);
const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const button=(title,onclick)=>Object.assign(node("button",title),{type:"button",onclick});
let baseline=null;
export function forgetDraft(){
  baseline=null;
  el("draft-banner").hidden=true;
  el("in-jur").disabled=false;
}
export function showDraft(app){
  const current=snapshot(app.state.results,app.state.jurisdiction);
  const panel=el("changes");
  panel.replaceChildren();
  el("draft-banner").hidden=true;
  const sample=app.state.monthlyRent===3200?examples.indexOf(app.state.rawLease):-1;
  const summary=node("div","");
  const actions=node("div","");
  actions.className="draft-actions";
  summary.className="summary";
  panel.append(summary);
  const start=(text)=>{
    baseline??=current;
    el("in-lease").value=text;
    el("in-lease").dispatchEvent(new Event("input"));
    el("draft-banner").hidden=false;
    el("in-auto-consent").checked=false;
    el("in-jur").disabled=true;
    el("in-lease").focus({preventScroll:true});
    el("draft-banner").scrollIntoView({block:"start"});
  };
  el("discard-base").onclick=()=>{forgetDraft();app.resetReview()};
  if(baseline && baseline.jurisdiction!==current.jurisdiction) forgetDraft();
  if(baseline){
    const note=node("p","Both versions use the same jurisdiction. A missing flag does not confirm a clause is safe.");
    panel.append(note);
    const delta=compare(baseline,current);
    summary.append(node("h3",baseline.flags.size+" original concerns · "+current.flags.size+" now"));
    const amounts=[baseline,current].map(d=>d.amount?formatMoney(d.amount,d.currency):"Unknown");
    summary.append(node("p","Original deposit "+amounts[0]+" · Revised deposit "+amounts[1]+".  "+delta.cleared.length+" no longer flagged · "+delta.added.length+" new · "+delta.remaining.length+" still open."));
    if(baseline.rent!==current.rent||baseline.rules!==current.rules) summary.append(node("strong","Rent or the rule set changed. This can affect the comparison."));
    const details=node("details","");
    details.append(node("summary","Compare wording and findings"));
    const grid=node("div","");
    grid.className="diff-grid";
    for(const [name,lines,ids,source] of [["Original",delta.removed,delta.cleared,baseline],["Revision",delta.inserted,[...delta.added,...delta.remaining],current]]){
      const column=node("article","");
      column.append(node("strong",name),node("p",source.first||"No walkthrough available"));
      for(const line of lines) column.append(node("blockquote",line));
      column.append(node("strong",name==="Original"?"No longer flagged":"Open now"));
      for(const id of ids) column.append(node("p",(delta.added.includes(id)?"New · ":"")+source.flags.get(id)));
      if(!ids.length)column.append(node("p","None detected"));
      grid.append(column);
    }
    details.append(grid);
    panel.append(details);
    actions.append(button("End comparison",()=>{forgetDraft();showDraft(app)}));
  } else {
    summary.append(node("h3","Received a revised lease?"),node("p","Keep this draft in this tab and check what changed."));
  }
  actions.prepend(button("Compare another draft",()=>start("")));
  if(sample>=0 && sample<3 && current.jurisdiction==="US-CA"){
    actions.prepend(button(["Try a lower deposit","Try revised refund terms","Remove entry and waiver clauses"][sample],()=>{
      start(examples[sample+1]);
      app.runFullCheck();
    }));
  }
  panel.append(actions);
  const box=node("section","");
  box.className="questions";
  const copy=button("Copy questions",async()=>{
    try{await navigator.clipboard.writeText(questions.value); copy.textContent="Copied"}
    catch{questions.focus();questions.select();copy.textContent="Select and copy manually"}
  });
  const questions=node("textarea","");
  questions.setAttribute("aria-label","Editable questions for the landlord");
  questions.value=questionsFor([...current.flags.keys()]).join("\n");
  questions.rows=Math.min(7,Math.max(2,current.flags.size+1));
  questions.oninput=()=>{copy.textContent="Copy questions";copy.disabled=!questions.value.trim()};
  questions.oninput();
  box.append(node("h3","Questions for the landlord"),questions,copy);
  if(!questions.value)questions.placeholder="No matching concerns detected. Add your own questions before signing.";
  el("next-questions").replaceChildren(box);
  if(current.jurisdiction==="US-NY")panel.append(buildingCheck(app,questions));
}
function buildingCheck(app,questions){
  const box=node("section","");
  box.className="building";
  const address=node("input","");
  address.placeholder="Building address and borough";
  address.maxLength=120;
  address.setAttribute("aria-label","NYC building address without unit");
  const status=node("p","");
  status.setAttribute("role","status");
  const sample=button("Use public example",()=>{
    address.value="19 E 109th St, Manhattan";
    address.dispatchEvent(new Event("input"));
  });
  let inserted="";
  address.oninput=()=>{
    status.textContent="";
    if(inserted)questions.value=questions.value.split("\n").filter(q=>q!==inserted).join("\n");
    inserted="";
    questions.oninput();
  };
  const run=button("Check with Mendby",async()=>{
    const args={address:address.value.trim()};
    if(!/^\d[^@\n]{4,119}$/.test(args.address)||/\b(?:apt|unit|suite|apartment)\b|#|\d{3}-\d{2}-\d{4}/i.test(args.address)){
      status.textContent="Use only a street number, street and borough. Leave out unit numbers and personal details.";return;
    }
    if(app.running)return;
    address.oninput();
    run.disabled=sample.disabled=address.disabled=true;
    try{
      if(!await app.askConsent(MEND,"open_violations",args,0)){status.textContent="Cancelled. No address shared.";return}
      status.textContent="Checking Mendby’s public records…";
      const result=buildingResult(await app.callPeerBridge(MEND,"open_violations",args));
      if(!box.isConnected)return;
      status.textContent=result.message;
      if(result.ask){
        const q=questionsFor(["building"])[0];
        if(!questions.value.includes(q)){
          inserted=q;
          questions.value=[questions.value,q].filter(Boolean).join("\n");
          questions.oninput();
        }
        status.append(node("strong"," On your visit, ask to see repair records. Added to your questions."));
      }
    }catch{status.textContent="Mendby is unavailable. Your lease review is unchanged. Try again later."}
    finally{run.disabled=sample.disabled=address.disabled=false}
  });
  const link=Object.assign(node("a","Mendby"),{href:MEND.origin,target:"_blank",rel:"noopener noreferrer"});
  box.append(node("h3","NYC building history"),link," is an independent site. Only the street address below is shared, after approval. The public example is a separate building.",address,sample,run,status);
  return box;
}

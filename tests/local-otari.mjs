import {questionsFor} from "../clearrent-hub/lib/revisions.js";
import {LlmClient} from "../clearrent-hub/lib/guarded-client.js";
import {getLlama,LlamaChatSession} from "../node_modules/live-inference/node_modules/node-llama-cpp/dist/index.js";
import {execFileSync} from "node:child_process";
import {homedir} from "node:os";
import {randomBytes} from "node:crypto";
import {createServer} from "node:http";
import assert from "node:assert/strict";
const hub="https://clearrent-hub-oaw.satinfable128.chatgpt.site";
const baseUrl="http://127.0.0.1:8042/api/v1";
const apiKey="tk-"+randomBytes(48).toString("base64url");
const name="clearrent-test-"+process.pid;
const image="mzdotai/otari@sha256:42ecbe319c98b7d336e2d9ca6075b2323b9a3788c0fbf85b95414461ec0cf93c";
const model="llama3:8b";
const config=`database_url: "sqlite+aiosqlite:///./otari.db"
default_pricing: true
providers:
  ollama:
    api_base: "http://host.docker.internal:19483"
    models: [llama3:8b]
pricing:
  "ollama:llama3:8b":
    input_price_per_million: 0
    output_price_per_million: 0
cors_allow_origins: ["${hub}"]
api_keys:
  local-test:
    secret: \${OTARI_LOCAL_API_KEY}
    user_id: local-test`;
const review=await (await fetch(hub+"/demo/US-CA")).json();
assert.ok(review.fictional && review.flags.includes("deposit-cap") && review.visit.priority==="condition");
const prompt="Choose the issue ID for a renter concerned about deposit limits before a walkthrough. Return JSON with questionId from these flags. "+JSON.stringify(review.flags);
let llama, calls=0, completed=false, generated='', failure;
llama=await getLlama({gpu:false,build:"never"});
const llm=await llama.loadModel({modelPath:process.env.CLEARRENT_GGUF || homedir()+"/.lmstudio/models/lmstudio-community/Meta-Llama-3-8B-Instruct-GGUF/Meta-Llama-3-8B-Instruct-Q4_K_M.gguf"});
const session=new LlamaChatSession({contextSequence:(await llm.createContext({contextSize:2048,threads:4})).getSequence()});
const grammar=await llama.createGrammarForJsonSchema({type:"object",properties:{questionId:{type:"string",enum:review.flags}},required:["questionId"]});
const server=createServer(async(req,res)=>{
  try {
    console.log(req.method,req.url);
    if(req.url==="/api/tags")return res.end(JSON.stringify({models:[{name:model,model}]}));
    let raw=""; for await(const chunk of req) raw+=chunk;
    const body=JSON.parse(raw);
    if(body.messages?.at(-1)?.content!==prompt || calls++)return res.writeHead(403).end();
    assert.equal(req.url,"/api/chat");
    res.writeHead(200,{"Content-Type":"application/x-ndjson"});
    const send=(content,done=false)=>res.write(JSON.stringify({
      model,created_at:new Date().toISOString(),message:{role:"assistant",content},done,
      ...(done?{done_reason:"stop"}:{})
    })+"\n");
    generated=await session.prompt(prompt,{grammar,maxTokens:48,temperature:0,onTextChunk:text=>send(text)});
    send("",true);
    res.end();
    completed=true;
  }catch(e){failure=e;res.destroy()}
});
await new Promise(resolve=>server.listen(19483,"127.0.0.1",resolve));
const docker=(...args)=>execFileSync("docker",args,{encoding:"utf8",env:{...process.env,OTARI_LOCAL_API_KEY:apiKey,OTARI_CONFIG_YAML:config}});
let started=false;
try {
  docker("run","-d","--rm","--name",name,"-p","127.0.0.1:8042:8000","-e","OTARI_LOCAL_API_KEY","-e","OTARI_CONFIG_YAML",image,"otari","serve");
  started=true;
  let ready=false;
  for(let i=0;i<180;i++){
    await new Promise(resolve=>setTimeout(resolve,1000));
    const r=await fetch(baseUrl+"/models",{headers:{Authorization:"Bearer "+apiKey,Origin:hub}}).catch(()=>null);
    if(r){console.log("catalog",r.status,r.headers.get("access-control-allow-origin"),(await r.text()).slice(0,120));if(r.ok){ready=true;break;}}
  }
  assert.ok(ready,'Otari startup exceeded 180 seconds');
  const result=await new LlmClient({baseUrl,apiKey}).chat({model:"ollama:"+model,messages:[{role:"user",content:prompt}],tools:[],signal:AbortSignal.timeout(300000)});
  if(failure) throw failure;
  console.log(result.content,result.finishReason);
  assert.ok(completed);
  assert.equal(result.content.trim(),generated.trim());
  assert.equal(result.finishReason,"stop");
  assert.equal(calls,1);
  const {questionId}=JSON.parse(result.content);
  assert.equal(questionId,"deposit-cap");
  const [question]=questionsFor([questionId]);
  assert.match(question,/deposit limit/);
  assert.doesNotMatch(question,/waive/i);
  console.log(question);
  console.log("PASS",new Date().toISOString());
}finally{
  if(started)docker("stop","-t","3",name);
  server.close();
  await llama?.dispose();
}

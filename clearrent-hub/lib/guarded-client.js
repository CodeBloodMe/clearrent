import {LlmClient} from "../runtime/llm.js";
import {guardReply} from "./revisions.js";

// The runtime creates its own clients for each network. Apply the display
// policy once in this module realm without forking the vendored runtime.
const chat=LlmClient.prototype.chat;
LlmClient.prototype.chat=async function({onContentDelta,...request}){
  const result=await chat.call(this,request);
  const content=guardReply(result.content||"");
  if(content&&!request.signal?.aborted)onContentDelta?.(content);
  return {...result,content};
};
export {LlmClient};

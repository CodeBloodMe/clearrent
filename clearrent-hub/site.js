import "./lib/guarded-client.js";
import { ChatFollow } from "./chat-follow.js";

(async () => {
  const status = document.querySelector("#assistant-status");
  if (!status) return;
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const booted = await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    ChatFollow.start(document.querySelector("#agent-app"));
    const needsKey = !booted.engine.mockLLM && !booted.engine.publisherFundedLLM && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
    status.textContent = needsKey ? "Zero-key check live. Add Otari/OpenRouter key to chat." : "Connected to 3 peer networks.";
  } catch (e) {
    status.textContent = "Runtime unavailable; zero-key Lease Check works above.";
    console.error(e);
  }
})();

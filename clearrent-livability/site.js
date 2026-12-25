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
    status.textContent = !booted.engine.byokKey || booted.engine.byokKey === "demo"
      ? "Live OSM lookup ready above. Add an AI key to chat."
      : "WalkScope assistant ready.";
  } catch (e) {
    status.textContent = "Assistant unavailable; live lookup above works directly.";
  }
})();

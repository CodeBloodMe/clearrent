export function planInspection({ waiver, entry, deposit, heat, air, seismic }) {
  const tasks = [];
  if (heat) tasks.push("Test cooling and ask who handles outages.");
  if (air) tasks.push("Inspect window seals and ask when filters were replaced.");
  if (seismic) tasks.push("Ask for the building's retrofit and evacuation information.");
  if (waiver) tasks.push("Document existing damage and request the repair process in writing.");
  if (entry) tasks.push("Ask how inspection notices are delivered and who holds keys.");
  if (deposit) tasks.push("Request a signed move-in condition report before transferring the deposit.");
  if (!tasks.length) tasks.push("Photograph the condition of each room during the visit.");
  return { ok: true, tasks, priority: heat || air ? "indoor" : seismic ? "access" : waiver || deposit ? "condition" : "routine" };
}

export const inspectionAction = {
  name: "plan_inspection", description: "Prioritize inspection tasks using only clause and environmental flags.",
  effect: "read", availability: "bridge", callerOrigins: ["*"],
  inputSchema: { type: "object", additionalProperties: false,
    required: ["waiver", "entry", "deposit", "heat", "air", "seismic"],
    properties: Object.fromEntries(["waiver", "entry", "deposit", "heat", "air", "seismic"].map(key => [key, { type: "boolean" }])) },
  execute: planInspection
};

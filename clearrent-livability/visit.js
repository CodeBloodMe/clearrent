export function planVisit({ priority, transit, grocery }) {
  const first = {
    indoor: "Start inside. Check airflow and cooling before spending time on the walking route.",
    access: "Start at the building exit and walk the route to an open meeting point.",
    condition: "Schedule a daylight walkthrough with the landlord and bring a condition checklist.",
    routine: "Visit during your usual commute hours and time the trip from the entrance."
  }[priority];
  const next = transit < 0 ? "Time your route to the nearest transit stop in person. Transit data was not available."
    : transit === 0 ? "No transit stops appeared in the sample. Verify an alternative commute before signing."
    : "Walk to a nearby stop and check the last departure for your return trip.";
  const supplies = grocery < 0 ? "Check the nearest grocery option on your route."
    : grocery === 0 ? "No grocers appeared in the sample. Check delivery or a longer route."
    : "Walk back with groceries to judge the distance and crossings.";
  return { ok: true, priority, steps: [first, next, supplies] };
}

export const visitAction = {
  name: "plan_visit", description: "Turn an inspection priority and optional amenity counts into a visit itinerary. Minus one means unknown.",
  effect: "read", availability: "bridge", callerOrigins: ["*"],
  inputSchema: { type: "object", additionalProperties: false, required: ["priority", "transit", "grocery"],
    properties: { priority: { type: "string", enum: ["indoor", "access", "condition", "routine"] },
      transit: { type: "number", minimum: -1 }, grocery: { type: "number", minimum: -1 } } },
  execute: planVisit
};

import { visitAction } from "../visit.js";
import { WalkScopeApp } from "../script.js";

export class BridgeActions {
  static registerActions(actions) {
    actions.register(visitAction);
    actions.register({
      name: "list_categories",
      description: "List the amenity categories and weights used to score 800m walkability from OpenStreetMap.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => WalkScopeApp.listCategories(),
    });
    actions.register({
      name: "check_livability",
      description: "Query live OpenStreetMap Overpass POIs within 800m of a coarse neighborhood or city (transit, groceries, clinics, parks, schools) and compute a deterministic walkability score.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["area"],
        properties: {
          area: { type: "string", minLength: 2, maxLength: 120 },
          lat: { type: "number" },
          lon: { type: "number" },
        },
      },
      execute: (args) => WalkScopeApp.checkLivability(args.area, args.lat, args.lon),
    });
  }
}

export function registerActions(actions) {
  return BridgeActions.registerActions(actions);
}

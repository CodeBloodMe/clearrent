import { renterBrief } from "./renter-brief.js";
import { WalkScopeApp } from "./script.js";

export class SiteActions {
  static registerActions(actions) {
    actions.register({
      name:"prepare_renter_brief",
      description:"Ask the ClearRent hub for a public, fictional California move-in brief, including changed deposit terms, outstanding questions and a checklist. Requires approval.",
      effect:"read",availability:"local-only",
      inputSchema:{type:"object",properties:{},additionalProperties:false},
      execute:renterBrief
    });
    actions.register({
      name: "list_categories",
      description: "List the amenity categories and weights used to score 800m walkability from OpenStreetMap.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => WalkScopeApp.listCategories(),
    });
    actions.register({
      name: "check_livability",
      description: "Query live OpenStreetMap Overpass POIs within 800m of a coarse neighborhood or city (transit, groceries, clinics, parks, schools) and compute a deterministic walkability score.",
      effect: "read",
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
  return SiteActions.registerActions(actions);
}

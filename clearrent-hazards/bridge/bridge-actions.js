import { inspectionAction } from "../inspection.js";
import { GeoGuardApp } from "../script.js";

export class BridgeActions {
  static registerActions(actions) {
    actions.register(inspectionAction);
    actions.register({
      name: "list_data_sources",
      description: "List the live public environmental and seismic APIs queried by GeoGuard Hazard Desk.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => GeoGuardApp.listDataSources(),
    });
    actions.register({
      name: "check_hazards",
      description: "Check real air quality (US AQI, PM2.5), 7-day heat/rainfall, and past-year M2.5+ USGS earthquakes near a coarse neighborhood or city (never pass street/unit PII).",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["area"],
        properties: { area: { type: "string", minLength: 2, maxLength: 120 } },
      },
      execute: (args) => GeoGuardApp.checkHazards(args.area),
    });
  }
}

export function registerActions(actions) {
  return BridgeActions.registerActions(actions);
}

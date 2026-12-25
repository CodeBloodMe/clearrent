import { StatuteBookApp } from "../script.js";

const JURISDICTIONS = ["US-CA", "US-NY", "US-MA", "US-NJ", "US-IL", "US-FL", "US-CO", "US-TX", "US-WA", "GB-ENG", "CA-ON", "AU-NSW"];

export class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "list_jurisdictions",
      description: "List all 12 supported jurisdictions (USA, UK, Canada, Australia) and the SHA-256 digest of rules.json.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => StatuteBookApp.listJurisdictions(),
    });
    actions.register({
      name: "get_rules",
      description: "Return verbatim statutory tenant-law rules and official source URLs for a jurisdiction.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["jurisdiction"],
        properties: { jurisdiction: { type: "string", enum: JURISDICTIONS } },
      },
      execute: (args) => StatuteBookApp.getRules(args.jurisdiction),
    });
    actions.register({
      name: "audit_lease_clauses",
      description: "Deterministically check ALREADY-REDACTED lease text against statutory deposit, bond, fee, return-deadline, entry-notice, and waiver rules. Never send PII.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["jurisdiction", "redacted_text"],
        properties: {
          jurisdiction: { type: "string", enum: JURISDICTIONS },
          redacted_text: { type: "string", minLength: 5, maxLength: 16000 },
          monthly_rent: { type: "number", minimum: 0, maximum: 50000 },
        },
      },
      execute: (args) => StatuteBookApp.auditLeaseClauses(args.jurisdiction, args.redacted_text, args.monthly_rent || null),
    });
  }
}

export function registerActions(actions) {
  return BridgeActions.registerActions(actions);
}

import {BridgeActions} from "./bridge/bridge-actions.js";
import { ClearRentApp } from "./script.js";

export class SiteActions {
  static registerActions(actions) {
    BridgeActions.registerActions({register: action => {
      if (["list_supported_jurisdictions","get_deposit_limits","get_renter_checklist","compare_public_examples","get_negotiation_questions","get_agent_capabilities"].includes(action.name)) actions.register(action);
    }});
    actions.register({
      name: "get_workspace_state",
      description: "Read the current jurisdiction, reviewed area, monthly rent, lease presence and redaction counts, peer status, and signed dossier status.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ClearRentApp.page.getState(),
    });
    actions.register({
      name: "scrub_text",
      description: "Redact private PII (names, SSNs, emails, phones, unit numbers, street addresses, bank accounts) from sample lease text locally.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["text"],
        properties: { text: { type: "string", minLength: 1, maxLength: 12000 } },
      },
      execute: (args) => ClearRentApp.page.scrubSample(args.text),
    });
    actions.register({
      name: "run_peer_check",
      description: "Request approval for a StatuteBook review and any selected area checks and sign the dossier with ECDSA P-256.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ClearRentApp.page.runPeerCheck(),
    });
    actions.register({
      name: "verify_dossier",
      description: "Verify the current dossier's SHA-256 digest and ECDSA P-256 signature.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ClearRentApp.page.verifyDossier(),
    });
  }
}

export function registerActions(actions) {
  return SiteActions.registerActions(actions);
}

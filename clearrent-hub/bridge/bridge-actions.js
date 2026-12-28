// ClearRent Hub public read-only action bridge.
// Exposes only static public metadata and the bundled rules.json catalog so other
// Open Agentic Web agents can inspect what ClearRent covers without touching any
// visitor's lease text, redactions, chat history, or browser workspace state.

import { PEERS } from "../lib/peers.js";

const HUB_ORIGIN = "https://clearrent-hub-oaw.satinfable128.chatgpt.site";
const MENDBY_ORIGIN = "https://mendby.pages.dev";

let cachedRules = null;
let cachedHash = null;

async function loadPublicRules() {
  if (cachedRules && cachedHash) return { data: cachedRules, sha256: cachedHash };
  const url = new URL("../rules.json", import.meta.url).href;
  const text = await (await fetch(url)).text();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  cachedHash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  cachedRules = JSON.parse(text);
  return { data: cachedRules, sha256: cachedHash };
}

export function getPublicOverview() {
  return {
    ok: true,
    brand: "ClearRent",
    origin: HUB_ORIGIN,
    description:
      "Privacy-first lease auditor and neighborhood verifier coordinating three live peer action bridges.",
    privacy: {
      localPiiRedaction: true,
      explicitConsentPerPeerCall: true,
      selectiveDisclosureSchema: "sd-lease-merkle/v1",
      storesUserLeasesOnServer: false,
    },
    deskCount: 3,
    optionalPartnerCount: 1,
    jurisdictionCount: 12,
    limitations: [
      "Educational statutory checks only; not legal advice or legal representation.",
      "Cannot file court complaints or guarantee rental availability.",
      "Private workspace state and lease text are never exposed over the action bridge.",
    ],
  };
}

export function listDesks() {
  return {
    ok: true,
    hub: HUB_ORIGIN,
    desks: Object.values(PEERS).map((peer) => ({
      id: peer.id,
      name: peer.name,
      origin: peer.origin,
      bridgeUrl: peer.bridgeUrl,
      manifestUrl: peer.manifestUrl,
      networkUrl: peer.networkUrl,
      required: peer.id === "tenantlaw",
    })),
    optionalPartners: [
      {
        id: "mendby",
        name: "Mendby",
        origin: MENDBY_ORIGIN,
        scope: "Public New York City building records lookup (address only, separately approved).",
      },
    ],
  };
}

export async function listJurisdictions() {
  const { data, sha256 } = await loadPublicRules();
  return {
    ok: true,
    version: data.version || "2.0.0",
    publisher: data.publisher,
    rulesSha256: sha256,
    totalRules: Object.values(data.jurisdictions).reduce((sum, j) => sum + j.rules.length, 0),
    jurisdictions: Object.entries(data.jurisdictions).map(([code, j]) => ({
      code,
      label: j.label,
      currency: j.currency,
      maxDepositMonths: j.maxDepositMonths,
      depositReturnDays: j.depositReturnDays,
      maxApplicationFee: j.maxApplicationFee,
      ruleCount: j.rules.length,
    })),
  };
}

export class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_public_overview",
      description:
        "Return ClearRent's public overview, privacy guarantees, desk counts, and stated limitations. Never accesses visitor lease data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => getPublicOverview(),
    });
    actions.register({
      name: "list_desks",
      description:
        "List the three live ClearRent specialist desks (StatuteBook, GeoGuard, WalkScope) and optional NYC partner Mendby with their public origins and bridge URLs.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => listDesks(),
    });
    actions.register({
      name: "list_jurisdictions",
      description:
        "List all 12 supported rental jurisdictions (USA, UK, Canada, Australia), statutory deposit/return/fee limits, and the SHA-256 digest of rules.json.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => listJurisdictions(),
    });
  }
}

export function registerActions(actions) {
  return BridgeActions.registerActions(actions);
}

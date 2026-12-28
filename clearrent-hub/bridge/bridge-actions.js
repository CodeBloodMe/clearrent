// ClearRent Hub public read-only action bridge.
// Exposes only static public metadata and the bundled rules.json catalog so other
// Open Agentic Web agents can inspect what ClearRent covers without touching any
// visitor's lease text, redactions, chat history, or browser workspace state.

import { PEERS } from "../lib/peers.js";

import {buildMoveInChecklist} from "../lib/action-kit.js";
import {issueIds,questionsFor} from "../lib/revisions.js";

const object=(properties,required=[])=>({type:"object",properties,required,additionalProperties:false});
const jurisdiction={type:"string",enum:["US-CA","US-NY","US-MA","US-NJ","US-IL","US-FL","US-CO","US-TX","US-WA","GB-ENG","CA-ON","AU-NSW"]};
const stage={type:"string",enum:["original","lower","refundable","final"]};

const HUB_ORIGIN = "https://clearrent-hub-oaw.satinfable128.chatgpt.site";
const MENDBY_ORIGIN = "https://mendby.pages.dev";

let cachedRules = null;
let cachedHash = null;

async function loadPublicRules() {
  if (cachedRules && cachedHash) return { data: cachedRules, sha256: cachedHash };
  const url = new URL("../rules.json", import.meta.url).href;
  const res=await fetch(url);
  if(!res.ok) throw Error("Rules unavailable");
  const text=await res.text();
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
      name: "list_supported_jurisdictions",
      description: "Discover public jurisdiction codes, currencies and coverage for ClearRent.",
      effect: "read", availability: "bridge", callerOrigins: ["*"],
      inputSchema: object({}), execute: listJurisdictions
    });
    actions.register({
      name: "get_deposit_limits",
      description: "Read a jurisdiction's published deposit benchmark, exceptions and sources. A null value means no flat benchmark is available.",
      effect: "read", availability: "bridge", callerOrigins: ["*"],
      inputSchema: object({jurisdiction}, ["jurisdiction"]),
      execute: async ({jurisdiction:code}) => {
        const {data,sha256}=await loadPublicRules();
        const j=data.jurisdictions[code];
        return {ok:true, jurisdiction:code, label:j.label, currency:j.currency,
          maxDepositMonths:j.maxDepositMonths??null, depositReturnDays:j.depositReturnDays??null,
          bansDamageDeposit:j.bansDamageDeposit, exceptions:j.depositExceptionNote,
          sources:j.rules.filter(r=>/deposit|bond|security|return/i.test(r.id+" "+r.topic))
            .map(({topic,citation,sourceUrl})=>({topic,citation,sourceUrl})),
          version:data.version,rulesSha256:sha256,disclaimer:data.disclaimer};
      }
    });
    actions.register({
      name: "get_renter_checklist",
      description: "Get a public move-in checklist for a jurisdiction. No location or lease required.",
      effect: "read", availability: "bridge", callerOrigins: ["*"],
      inputSchema: object({jurisdiction}, ["jurisdiction"]),
      execute: ({jurisdiction}) => ({ok:true,jurisdiction,items:buildMoveInChecklist({jurisdiction}),educationalOnly:true})
    });
    actions.register({
      name: "compare_public_examples",
      description: "Compare the fictional California lease at two stages. Choose original, lower, refundable or final. Defaults to original versus refundable.",
      effect: "read", availability: "bridge", callerOrigins: ["*"],
      inputSchema: object({before:stage,after:stage}),
      execute: async ({before="original",after="refundable"}) => {
        const res=await fetch(new URL("./public-examples.json",import.meta.url));
        if(!res.ok) throw Error("Public examples unavailable");
        const {revisions,...meta}=await res.json();
        const a=revisions[before],b=revisions[after];
        return {ok:true,...meta,before:{stage:before,...a},after:{stage:after,...b},
          depositChange:b.deposit-a.deposit,cleared:a.issues.filter(id=>!b.issues.includes(id)),
          remaining:b.issues.filter(id=>a.issues.includes(id)),added:b.issues.filter(id=>!a.issues.includes(id))};
      }
    });
    actions.register({
      name: "get_negotiation_questions",
      description: "Get reviewed public landlord questions by issue ID, or omit issues for the complete list.",
      effect: "read", availability: "bridge", callerOrigins: ["*"],
      inputSchema: object({issues:{type:"array",items:{type:"string",enum:issueIds},maxItems:issueIds.length}}),
      execute: ({issues=issueIds}) => ({ok:true,questions:[...new Set(issues)].map(id=>({id,text:questionsFor([id])[0]}))})
    });
    actions.register({
      name: "get_agent_capabilities",
      description: "Discover public ClearRent read actions, accepted inputs and privacy boundaries.",
      effect: "read", availability: "bridge", callerOrigins: ["*"],
      inputSchema: object({}),
      execute: () => {
        const reads=[];
        BridgeActions.registerActions({register:({name,description,inputSchema})=>reads.push({name,description,inputSchema})});
        return {ok:true,network:"clearrent_hub",publicOnly:true,reads,limitations:getPublicOverview().limitations};
      }
    });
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

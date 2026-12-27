const IS_LOCAL = typeof location !== "undefined" && ["127.0.0.1", "localhost"].includes(location.hostname);
export const PEERS = IS_LOCAL ? {
  tenantlaw: {
    id: "tenantlaw",
    name: "StatuteBook Tenant Law Desk",
    origin: "http://127.0.0.1:8203",
    bridgeUrl: "http://127.0.0.1:8203/bridge/action-bridge.html",
    manifestUrl: "http://127.0.0.1:8203/agent-manifest.json",
    networkUrl: "http://127.0.0.1:8203/statutebook_tenantlaw",
  },
  hazards: {
    id: "hazards",
    name: "GeoGuard Hazard Desk",
    origin: "http://127.0.0.1:8201",
    bridgeUrl: "http://127.0.0.1:8201/bridge/action-bridge.html",
    manifestUrl: "http://127.0.0.1:8201/agent-manifest.json",
    networkUrl: "http://127.0.0.1:8201/geoguard_hazards",
  },
  livability: {
    id: "livability",
    name: "WalkScope Neighborhood Desk",
    origin: "http://127.0.0.1:8202",
    bridgeUrl: "http://127.0.0.1:8202/bridge/action-bridge.html",
    manifestUrl: "http://127.0.0.1:8202/agent-manifest.json",
    networkUrl: "http://127.0.0.1:8202/walkscope_livability",
  },
} : {
  tenantlaw: {
    id: "tenantlaw",
    name: "StatuteBook Tenant Law Desk",
    origin: "https://clearrent-tenantlaw-oaw.satinfable128.chatgpt.site",
    bridgeUrl: "https://clearrent-tenantlaw-oaw.satinfable128.chatgpt.site/bridge/action-bridge.html",
    manifestUrl: "https://clearrent-tenantlaw-oaw.satinfable128.chatgpt.site/agent-manifest.json",
    networkUrl: "https://clearrent-tenantlaw-oaw.satinfable128.chatgpt.site/statutebook_tenantlaw",
  },
  hazards: {
    id: "hazards",
    name: "GeoGuard Hazard Desk",
    origin: "https://clearrent-hazards-oaw.satinfable128.chatgpt.site",
    bridgeUrl: "https://clearrent-hazards-oaw.satinfable128.chatgpt.site/bridge/action-bridge.html",
    manifestUrl: "https://clearrent-hazards-oaw.satinfable128.chatgpt.site/agent-manifest.json",
    networkUrl: "https://clearrent-hazards-oaw.satinfable128.chatgpt.site/geoguard_hazards",
  },
  livability: {
    id: "livability",
    name: "WalkScope Neighborhood Desk",
    origin: "https://clearrent-livability-oaw.satinfable128.chatgpt.site",
    bridgeUrl: "https://clearrent-livability-oaw.satinfable128.chatgpt.site/bridge/action-bridge.html",
    manifestUrl: "https://clearrent-livability-oaw.satinfable128.chatgpt.site/agent-manifest.json",
    networkUrl: "https://clearrent-livability-oaw.satinfable128.chatgpt.site/walkscope_livability",
  },
};

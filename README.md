# ClearRent — Privacy-First Federated Lease Audit & Neighborhood Truth Desk

> **Open Agentic Web Challenge (Cognizant / Devpost) Submission**  
> Four independent, CORS-enabled Open Agentic Websites (MVP Profile 0.3) that communicate through the **real sandboxed iframe `ActionBridgeClient` (`MessageChannel`) protocol** — zero backend servers, zero hub shortcuts, real live public APIs, verbatim statutory citations, and ECDSA P-256 signed verification dossiers.

---

## Why ClearRent Exists

Renters can't paste an unredacted lease (containing their name, SSN, passport, phone, email, unit number, and bank account) into random websites — yet they still need to know whether a deposit or fee breaks the law, whether the neighborhood has air-quality/seismic risks, and whether transit & groceries are actually walkable.

**ClearRent** runs a client-side PII firewall (`sly_data`) in the browser first, then invokes **three independent peer origins** through their official `bridge/action-bridge.html` iframe bridges:

| Site | Local Origin | Real Data & Protocol Role | Exposed Bridge Actions |
|---|---|---|---|
| **ClearRent Hub** (`clearrent-hub/`) | `http://127.0.0.1:8200` | Client-side PII scrubber, `ActionBridgeClient` orchestrator, ECDSA P-256 dossier signer, BYOK AI Copilot | `get_workspace_state`, `scrub_text`, `run_peer_check`, `verify_dossier` |
| **GeoGuard Hazard Desk** (`clearrent-hazards/`) | `http://127.0.0.1:8201` | **Live** OpenStreetMap Nominatim + Open-Meteo Air Quality/Weather + USGS Earthquakes (M2.5+, 150 km / 365d) | `list_data_sources`, `check_hazards` (`callerOrigins: ["*"]`) |
| **WalkScope Desk** (`clearrent-livability/`) | `http://127.0.0.1:8202` | **Live** OpenStreetMap Overpass 800m amenity count (transit, grocery, clinic, park, school) | `list_categories`, `check_livability` (`callerOrigins: ["*"]`) |
| **StatuteBook Desk** (`clearrent-tenantlaw/`) | `http://127.0.0.1:8203` | **12 real jurisdictions** with verbatim official statutes & `.gov`/`.gov.uk`/`ontario.ca`/`legislation.nsw.gov.au` URLs (`US-CA`, `US-NY`, `US-MA`, `US-NJ`, `US-IL`, `US-FL`, `US-CO`, `US-TX`, `US-WA`, `GB-ENG`, `CA-ON`, `AU-NSW`) | `list_jurisdictions`, `get_rules`, `audit_lease_clauses` (`callerOrigins: ["*"]`) |

### Reusable Open-Source Community Library
- **`clearrent-hub/lib/clearrent-scrub.js`** — Zero-dependency ES module (works in both Browser & Node.js 22+) providing:
  - `scrubPii(text, customTerms)` & `assertNoPiiLeak(text, secretTerms)` (name, SSN, UK NI, credit card, email, phone, IBAN, account/routing/sort code, passport, unit/apt/flat, UK postcode, street address)
  - `detectPromptInjection(text)` (override attempts, `sly_data`/key exfiltration, `<system>` spoofing, BiDi Trojan Source & zero-width invisible chars)
  - `canonicalJson(value)`, `sha256Hex(str)`, `signDossier(body)`, and `verifyDossier(dossier)` (ECDSA P-256 + SHA-256)

---

## Run Locally & Test

```powershell
# 1. Automated unit, security & schema tests (Node 22+ — 36 passing tests)
node tests/run-tests.mjs

# 2. Validate all 4 Open Agentic Web manifests, networks & bridges
$b = "spec-repo\skills\agentify-website\scripts\build_network.mjs"
node $b clearrent-hazards\geoguard_hazards.hocon --manifest clearrent-hazards\agent-manifest.json --check
node $b clearrent-livability\walkscope_livability.hocon --manifest clearrent-livability\agent-manifest.json --check
node $b clearrent-tenantlaw\statutebook_tenantlaw.hocon --manifest clearrent-tenantlaw\agent-manifest.json --check
node $b clearrent-hub\clearrent_hub.hocon --manifest clearrent-hub\agent-manifest.json --check

# 3. Serve all 4 independent origins with CORS headers
node serve-clearrent.mjs
```

Open **http://127.0.0.1:8200/** and click **Run Verified Peer Check**:
1. Inspect the **live redacted copy** on the right (all PII replaced with `[REDACTED_*]` chips).
2. Approve each **Consent Card** — every call opens a **real sandboxed iframe** to the peer's `bridge/action-bridge.html` and exchanges data over `MessageChannel`.
3. Review **verbatim statutory red flags** (each linked to its official `.gov`/`.gov.uk` statute), **live Open-Meteo AQI & heat**, **live USGS earthquakes**, and **live OpenStreetMap 800m walkability**.
4. Switch to **Proof & Wire Trace** to inspect the exact `MessageChannel` bridge log and test **Simulate Tampering** against the **ECDSA P-256 signature**.
5. Switch to **AI Copilot** and connect an **Otari / OpenRouter** key (BYOK) to chat across all 4 agent networks.

*Disclaimer: StatuteBook provides educational statutory checks only — not legal advice.*

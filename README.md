# ClearRent — Check Your Lease Before You Sign

> **Open Agentic Web Challenge (Cognizant / Devpost) Submission**  
> Four live, CORS-enabled Open Agentic Websites (MVP Profile 0.3) that communicate through **sandboxed iframe `ActionBridgeClient` (`MessageChannel`) bridges** — zero backend servers, 100% live public APIs, verbatim official statutes across 12 jurisdictions, **`SD-Lease/v1` salted Merkle-tree selective disclosure**, a practical **Fix & Email Action Kit**, and an **Instant Q&A (no API key)** assistant alongside the official BYOK runtime.

**Live Demo:** https://codebloodme.github.io/clearrent/clearrent-hub/  
**Source Code:** https://github.com/CodeBloodMe/clearrent

---

## Screenshots

| Check Lease & Live Privacy Preview | Statutory Issues & Official Quotes |
|---|---|
| ![Check Lease Home](docs/screenshots/01-home-privacy.png) | ![Issues Found](docs/screenshots/02-issues-found.png) |

| Fix & Email Action Kit ($3,200 Saved) | Live Neighborhood Data & Proof |
|---|---|
| ![Fix and Email](docs/screenshots/03-fix-and-email.png) | ![Neighborhood and Proof](docs/screenshots/04-neighborhood-proof.png) |

| `SD-Lease/v1` Salted Merkle Selective Disclosure | AI Chat — Instant Q&A (Zero API Key) |
|---|---|
| ![Merkle Proof](docs/screenshots/05-merkle-proof.png) | ![Instant Q&A](docs/screenshots/06-ai-chat-instant.png) |

![Federated BYOK Runtime](docs/screenshots/07-ai-chat-byok.png)

---

## Key Features

1. **Browser-Local PII Firewall & PDF Upload (`clearrent-hub/lib/clearrent-scrub.js`)**  
   Reads `.pdf`, `.txt`, and `.md` files **100% locally** via lazy-loaded Mozilla `pdf.js` (zero bytes uploaded to any server), strips names, SSNs, UK NI numbers, emails, phone numbers, unit numbers, street addresses, UK postcodes, cards, IBANs, bank accounts/routing/sort codes, and passports before any peer call runs, and detects indirect prompt-injection & BiDi Trojan Source attacks.
   Includes a dynamic **City dropdown** for all 12 jurisdictions (plus an **`Other city…`** custom input).
2. **4-Origin Federated Verification (`ActionBridgeClient` / `MessageChannel`)**  
   | Site | Live URL | Data & Protocol Role |
   |---|---|---|
   | **ClearRent Hub** | `/clearrent-hub/` | Local PII firewall, `SD-Lease/v1` proofs, ECDSA P-256 dossiers, Action Kit, Instant Q&A + official BYOK runtime |
   | **StatuteBook Desk** | `/clearrent-tenantlaw/` | **12 verified jurisdictions** with verbatim official quotes & `.gov`/`.gov.uk`/`ontario.ca`/`legislation.nsw.gov.au` links (`US-CA`, `US-NY`, `US-MA`, `US-NJ`, `US-IL`, `US-FL`, `US-CO`, `US-TX`, `US-WA`, `GB-ENG`, `CA-ON`, `AU-NSW`) |
   | **GeoGuard Desk** | `/clearrent-hazards/` | **Live** OpenStreetMap Nominatim + Open-Meteo Air Quality & 7-Day Weather + USGS Earthquakes (`M2.5+`, 150 km / 365d) |
   | **WalkScope Desk** | `/clearrent-livability/` | **Live** OpenStreetMap Overpass 800m amenity count (transit, grocery, clinics, parks, schools) |
3. **`SD-Lease/v1` Salted Merkle-Tree Selective Disclosure (`clearrent-hub/lib/merkle-disclosure.js`)**  
   Per-clause 128-bit CSPRNG random salts (RFC 9901 SD-JWT pattern) + RFC 6962 domain separation (`0x00` leaf / `0x01` internal node) + ECDSA P-256 signed root. Tenants prove flagged clauses came verbatim from their lease while hiding PII lines behind salted hashes — verifiable completely offline.
4. **Practical Action Kit (`clearrent-hub/lib/action-kit.js`)**  
   Calculates exact overcharges above statutory caps (e.g., `$3,200` on CA example), drafts zero-PII **`To Landlord`** and **`To Legal Aid`** emails (referencing the `SD-Lease/v1` root), generates compliant replacement wording (redlines), builds a hazard- & law-aware move-in checklist, and supports `Copy`, `mailto:`, `.txt`, and `Print / PDF`.
5. **AI Chat — Instant Q&A + Official BYOK Runtime (`clearrent-hub/lib/lease-qa.js`)**  
   Default **Instant Q&A** answers questions immediately with **zero API key** strictly from verified `rules.json` and live peer results. Switch to **Use AI Key (BYOK)** to connect your own Otari, OpenRouter, Google AI Studio, Groq, OpenAI, or Anthropic key across all 3 peer desks.

---

## Run Locally & Test (`69 / 69` Passing · 21 Real PDFs Benchmarked)

Tested end-to-end against **21 original public PDF documents from the internet** (**354 pages, 967 KB** across US, UK, Canada, and Australia governments, housing authorities, legal bars, and universities):
- **21 / 21 processed** · avg **`99 ms` / doc** (83-page, 5,555-leaf PDF in `637 ms`)
- **21 / 21 `SD-Lease/v1` Merkle proofs verified offline**
- **0 / 21 prompt-injection false alarms**
- Negation-safe & FAQ-safe statutory clause matching across official forms, disclaimers, and emergency-entry clauses

```powershell
# 1. Automated tests (PII, prompt injection, 12 jurisdictions, negation safety, crypto, Merkle, Action Kit, Q&A)
node tests/run-tests.mjs

# 2. Serve all 4 independent origins locally with CORS headers (ports 8200–8203)
node serve-clearrent.mjs
```

Open **http://127.0.0.1:8200/** (or visit the live HTTPS deployment at https://codebloodme.github.io/clearrent/clearrent-hub/).

*Disclaimer: StatuteBook provides educational statutory checks only — not legal advice.*

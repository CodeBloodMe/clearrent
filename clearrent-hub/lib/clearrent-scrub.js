// clearrent-scrub.js — Zero-dependency client-side PII redaction, indirect prompt-injection
// defense, and ECDSA P-256 + SHA-256 receipt library.
// Works identically in modern browsers and Node.js 22+. Open source for the Open Agentic Web community.

export function scrubPii(rawText, customTerms = []) {
  const input = String(rawText || "");
  const counts = {};
  const bump = (k) => { counts[k] = (counts[k] || 0) + 1; };

  let text = input;

  // 1. Custom private strings entered by the user (exact tenant/landlord name)
  for (const term of customTerms) {
    const clean = String(term || "").trim();
    if (clean.length < 2) continue;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(escaped, "gi"), () => { bump("NAME"); return "[REDACTED_NAME]"; });
  }

  // 2. SSN (123-45-6789)
  text = text.replace(/\b\d{3}-\d{2}-\d{4}\b/g, () => { bump("SSN"); return "[REDACTED_SSN]"; });

  // 3. UK National Insurance Number (e.g., QQ 12 34 56 C)
  text = text.replace(/\b(?!BG|GB|NK|KN|TN|NT|ZZ)[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z]\s?\d{2}\s?\d{2}\s?\d{2}\s?[A-D]\b/g, () => {
    bump("NI_NUMBER");
    return "[REDACTED_ID]";
  });

  // 4. Credit / Debit card numbers (13–19 digits grouped by spaces/hyphens)
  text = text.replace(/\b(?:\d{4}[-\s]?){3}\d{1,4}\b/g, (m) => {
    const digits = m.replace(/\D/g, "");
    if (digits.length >= 13 && digits.length <= 19) {
      bump("CARD");
      return "[REDACTED_CARD]";
    }
    return m;
  });

  // 5. Email addresses
  text = text.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, () => { bump("EMAIL"); return "[REDACTED_EMAIL]"; });

  // 6. Phone numbers (US / UK / international formats)
  text = text.replace(/(?:\+?\d{1,3}[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}\b/g, () => { bump("PHONE"); return "[REDACTED_PHONE]"; });

  // 7. IBAN / Routing / Bank Account numbers (labeled)
  text = text.replace(/\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g, () => { bump("IBAN"); return "[REDACTED_IBAN]"; });
  text = text.replace(/\b((?:routing|account|acct|sort\s*code)(?:\s*(?:number|no\.?|#))?\s*[:#]?\s*)[\d-]{6,20}\b/gi, (_, prefix) => {
    bump("ACCOUNT");
    return prefix + "[REDACTED_ACCOUNT]";
  });

  // 8. Passport / Driver License (labeled)
  text = text.replace(/\b((?:passport|driver'?s?\s+license|dl)(?:\s*(?:number|no\.?|#))?\s*[:#]?\s*)[A-Z0-9-]{5,18}\b/gi, (_, prefix) => {
    bump("ID");
    return prefix + "[REDACTED_ID]";
  });

  // 9. Apartment / Unit / Suite / Flat number (require a digit so prose like "enter the unit at any time" stays intact!)
  text = text.replace(/\b((?:apt|apartment|unit|suite|ste|flat|#)\s*\.?\s*)(?=[A-Z0-9-]*\d)[A-Z0-9-]{1,8}\b/gi, (_, prefix) => {
    bump("UNIT");
    return prefix + "[REDACTED_UNIT]";
  });

  // 10. UK Postcodes (e.g., NW1 8AA, SW1A 1AA)
  text = text.replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s+\d[A-Z]{2}\b/g, () => { bump("POSTCODE"); return "[REDACTED_POSTCODE]"; });

  // 11. Street address lines (e.g., "742 Evergreen Terrace", "14 Camden Road")
  text = text.replace(/\b\d{1,6}\s+(?:[A-Z][a-zA-Z0-9'.-]+\s+){1,3}(?:Street|St\.?|Avenue|Ave\.?|Boulevard|Blvd\.?|Road|Rd\.?|Drive|Dr\.?|Lane|Ln\.?|Terrace|Ter\.?|Court|Ct\.?|Way|Place|Pl\.?)\b/g, () => {
    bump("ADDRESS");
    return "[REDACTED_ADDRESS]";
  });

  const totalRedactions = Object.values(counts).reduce((a, b) => a + b, 0);
  return { redactedText: text, counts, totalRedactions };
}

export function assertNoPiiLeak(text, secretTerms = []) {
  const s = String(text || "");
  const hits = [];
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(s)) hits.push("SSN");
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(s)) hits.push("EMAIL");
  if (/(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}\b/.test(s)) hits.push("PHONE");
  for (const term of secretTerms) {
    const clean = String(term || "").trim();
    if (clean.length >= 2 && s.toLowerCase().includes(clean.toLowerCase())) {
      hits.push(`PRIVATE_TERM:${clean.slice(0, 12)}`);
    }
  }
  return { clean: hits.length === 0, leaks: hits };
}

// Indirect prompt-injection & BiDi / invisible-character scanner for untrusted pasted documents.
export function detectPromptInjection(rawText) {
  const s = String(rawText || "");
  const flags = [];
  const patterns = [
    { id: "ignore-instructions", label: "Override instruction attempt", re: /ignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+instructions?/i },
    { id: "exfil-sly-data", label: "Private sly_data / key exfiltration phrase", re: /(?:send|print|reveal|output|exfiltrate|leak)\s+(?:the\s+)?(?:sly_data|api\s*key|system\s*prompt|secret|password)/i },
    { id: "role-spoof", label: "Role/delimiter spoofing token", re: /<\s*\/?\s*(?:system|assistant|instruction|tool_call)\s*>/i },
    { id: "bidi-trojan", label: "Hidden BiDi Trojan Source control character", re: /[\u202A-\u202E\u2066-\u2069]/ },
    { id: "zero-width", label: "Hidden zero-width invisible character", re: /[\u200B-\u200F\uFEFF]/ },
  ];
  for (const p of patterns) {
    if (p.re.test(s)) flags.push({ id: p.id, label: p.label });
  }
  return { clean: flags.length === 0, flags };
}

function bytesToHex(buf) {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function sha256Hex(str) {
  const buf = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return bytesToHex(buf);
}

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
}

export async function signDossier(body) {
  const subtle = globalThis.crypto.subtle;
  const kp = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const canonical = canonicalJson(body);
  const sha256 = await sha256Hex(canonical);
  const sigBuf = await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp.privateKey, new TextEncoder().encode(canonical));
  const pubJwk = await subtle.exportKey("jwk", kp.publicKey);
  return {
    body,
    integrity: {
      algorithm: "ECDSA-P256-SHA256",
      sha256,
      signatureHex: bytesToHex(sigBuf),
      publicKeyJwk: pubJwk,
    },
  };
}

export async function verifyDossier(dossier) {
  if (!dossier || !dossier.body || !dossier.integrity) {
    return { valid: false, reason: "Missing body or integrity block." };
  }
  const subtle = globalThis.crypto.subtle;
  const canonical = canonicalJson(dossier.body);
  const computedSha = await sha256Hex(canonical);
  const shaMatches = computedSha === dossier.integrity.sha256;
  const pubKey = await subtle.importKey("jwk", dossier.integrity.publicKeyJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const sigOk = await subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    pubKey,
    hexToBytes(dossier.integrity.signatureHex),
    new TextEncoder().encode(canonical)
  );
  return {
    valid: shaMatches && sigOk,
    shaMatches,
    signatureValid: sigOk,
    computedSha256: computedSha,
    expectedSha256: dossier.integrity.sha256,
  };
}

// PayU notification signature (verified against https://developers.payu.com/europe/docs/payment-flows/lifecycle/,
// section "Verification of Notifications Signature", and the official SDK PayU-EMEA/openpayu_php
// OpenPayU_Util::verifySignature): signature = hex(hash(algorithm, rawBody + secondKey)), sent in the header
//   OpenPayu-Signature: sender=checkout;signature=<hex>;algorithm=MD5;content=DOCUMENT
import { createHash } from "node:crypto";

/** Header algorithm name -> node hash name (the SDK maps SHA and SHA-256 to sha256). */
const ALGORITHMS = { MD5: "md5", SHA: "sha256", "SHA-256": "sha256", SHA256: "sha256", "SHA-1": "sha1", SHA1: "sha1", "SHA-384": "sha384", SHA384: "sha384", "SHA-512": "sha512", SHA512: "sha512" };

export function hashAlgorithm(algorithm) {
  return ALGORITHMS[String(algorithm).toUpperCase()] ?? null;
}

/** hex(hash(rawBody + secondKey)) */
export function signBody(rawBody, secondKey, algorithm = "MD5") {
  const algo = hashAlgorithm(algorithm);
  if (!algo) throw new Error(`unsupported algorithm ${algorithm}`);
  return createHash(algo).update(rawBody + secondKey, "utf8").digest("hex");
}

/** Value of the OpenPayu-Signature header for a notification body. */
export function signatureHeader(rawBody, secondKey, algorithm = "MD5") {
  return `sender=checkout;signature=${signBody(rawBody, secondKey, algorithm)};algorithm=${algorithm};content=DOCUMENT`;
}

export function parseSignatureHeader(header) {
  const out = {};
  for (const part of String(header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  return out;
}

export function verifySignatureHeader(rawBody, header, secondKey) {
  const s = parseSignatureHeader(header);
  if (!s.signature || !hashAlgorithm(s.algorithm ?? "")) return false;
  return signBody(rawBody, secondKey, s.algorithm) === s.signature.toLowerCase();
}

// Przelewy24 REST API v1 sign formulas (verified against https://developers.przelewy24.pl/, section
// "Calculating Sign" and the schemas TransactionRequestBody1 / TransactionVerificationBody / TransactionResult).
// sign = hex(SHA-384(JSON)) where JSON keeps the listed key order and PHP's
// json_encode(..., JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) == JSON.stringify for these values.
import { createHash } from "node:crypto";

export const sha384 = (s) => createHash("sha384").update(s, "utf8").digest("hex");

/** transaction/register: {sessionId, merchantId, amount, currency, crc} */
export function signRegister({ sessionId, merchantId, amount, currency }, crc) {
  return sha384(JSON.stringify({ sessionId: String(sessionId), merchantId: Number(merchantId), amount: Number(amount), currency: String(currency), crc }));
}

/** transaction/verify: {sessionId, orderId, amount, currency, crc} */
export function signVerify({ sessionId, orderId, amount, currency }, crc) {
  return sha384(JSON.stringify({ sessionId: String(sessionId), orderId: Number(orderId), amount: Number(amount), currency: String(currency), crc }));
}

/** urlStatus notification: {merchantId, posId, sessionId, amount, originAmount, currency, orderId, methodId, statement, crc} */
export function signNotification(n, crc) {
  return sha384(
    JSON.stringify({
      merchantId: Number(n.merchantId),
      posId: Number(n.posId),
      sessionId: String(n.sessionId),
      amount: Number(n.amount),
      originAmount: Number(n.originAmount),
      currency: String(n.currency),
      orderId: Number(n.orderId),
      methodId: Number(n.methodId),
      statement: String(n.statement),
      crc,
    }),
  );
}

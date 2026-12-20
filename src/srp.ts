// Cognito USER_SRP_AUTH with native BigInt and WebCrypto: the password never
// leaves the browser, only a proof derived from it. Follows the parameters
// of AWS's reference client (3072-bit RFC 3526 group, g = 2, SHA-256, HKDF
// with "Caldera Derived Key").
const N = BigInt(
  "0x" +
    "FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DD" +
    "EF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7ED" +
    "EE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F" +
    "83655D23DCA3AD961C62F356208552BB9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3B" +
    "E39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF6955817183995497CEA956AE515D2261898FA0510" +
    "15728E5A8AAAC42DAD33170D04507A33A85521ABDF1CBA64ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7" +
    "ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6BF12FFA06D98A0864D87602733EC86A64521F2B18177B200C" +
    "BBE117577A615D6C770988C0BAD946E208E24FA074E5AB3143DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF",
);
const g = 2n;
const enc = new TextEncoder();

const mod = (a: bigint, m: bigint) => ((a % m) + m) % m;
function powMod(base: bigint, exp: bigint, m: bigint) {
  let r = 1n;
  base = mod(base, m);
  while (exp > 0n) {
    if (exp & 1n) r = (r * base) % m;
    base = (base * base) % m;
    exp >>= 1n;
  }
  return r;
}
// Even-length hex with a leading 00 when the top bit is set (non-negative only).
export function padHex(n: bigint) {
  let h = n.toString(16);
  if (h.length % 2) h = "0" + h;
  return /^[89a-f]/i.test(h) ? "00" + h : h;
}
const hexToBytes = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (b) => parseInt(b, 16));
const bytesToHex = (b: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) out.set(p, (i += p.length) - p.length);
  return out;
};
const sha256 = async (data: Uint8Array) =>
  bytesToHex(await crypto.subtle.digest("SHA-256", data as BufferSource)).padStart(64, "0");
async function hmac(key: Uint8Array, data: Uint8Array) {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data as BufferSource));
}
const b64 = {
  from: (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
  to: (b: Uint8Array) => btoa(String.fromCharCode(...b)),
};

let kCache: bigint | undefined;
async function k() {
  return (kCache ??= BigInt("0x" + (await sha256(hexToBytes(padHex(N) + padHex(g))))));
}

// Cognito's timestamp: "Sun Dec 20 14:05:03 UTC 2026" (day not zero-padded).
export function cognitoTime(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()];
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  return `${day} ${month} ${d.getUTCDate()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} UTC ${d.getUTCFullYear()}`;
}

export class Srp {
  private a: bigint;
  readonly A: bigint;
  constructor(private poolId: string) {
    // 128 random bytes, reduced into the group; A mod N must not be 0.
    let a = 0n;
    while (a === 0n) a = mod(BigInt("0x" + bytesToHex(crypto.getRandomValues(new Uint8Array(128)))), N);
    this.a = a;
    this.A = powMod(g, a, N);
  }
  get srpA() {
    return this.A.toString(16);
  }
  // Answers the PASSWORD_VERIFIER challenge.
  async verify(
    params: { USER_ID_FOR_SRP: string; SRP_B: string; SALT: string; SECRET_BLOCK: string },
    password: string,
    now = new Date(),
  ) {
    const pool = this.poolId.split("_")[1];
    const B = BigInt("0x" + params.SRP_B);
    if (mod(B, N) === 0n) throw Error("Invalid server value");
    const u = BigInt("0x" + (await sha256(hexToBytes(padHex(this.A) + padHex(B)))));
    if (u === 0n) throw Error("Invalid server value");
    const inner = await sha256(enc.encode(`${pool}${params.USER_ID_FOR_SRP}:${password}`));
    const x = BigInt("0x" + (await sha256(hexToBytes(padHex(BigInt("0x" + params.SALT)) + inner))));
    const S = powMod(mod(B - (await k()) * powMod(g, x, N), N), this.a + u * x, N);
    const prk = await hmac(hexToBytes(padHex(u)), hexToBytes(padHex(S)));
    const key = (await hmac(prk, concat(enc.encode("Caldera Derived Key"), new Uint8Array([1])))).slice(0, 16);
    const timestamp = cognitoTime(now);
    const signature = await hmac(
      key,
      concat(enc.encode(pool), enc.encode(params.USER_ID_FOR_SRP), b64.from(params.SECRET_BLOCK), enc.encode(timestamp)),
    );
    return {
      USERNAME: params.USER_ID_FOR_SRP,
      PASSWORD_CLAIM_SECRET_BLOCK: params.SECRET_BLOCK,
      PASSWORD_CLAIM_SIGNATURE: b64.to(signature),
      TIMESTAMP: timestamp,
    };
  }
}

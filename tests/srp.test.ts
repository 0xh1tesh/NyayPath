// Checks the browser SRP client against an independent server-side
// computation of the same protocol (what Cognito does with the verifier).
import { createHash, createHmac, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { Srp, cognitoTime, padHex } from "../src/srp";

const N = BigInt(
  "0xFFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DDEF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7EDEE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F83655D23DCA3AD961C62F356208552BB9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3BE39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF6955817183995497CEA956AE515D2261898FA051015728E5A8AAAC42DAD33170D04507A33A85521ABDF1CBA64ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6BF12FFA06D98A0864D87602733EC86A64521F2B18177B200CBBE117577A615D6C770988C0BAD946E208E24FA074E5AB3143DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF",
);
const g = 2n;
const H = (hex: string) => createHash("sha256").update(Buffer.from(hex, "hex")).digest("hex");
const pow = (b: bigint, e: bigint) => {
  let r = 1n;
  b %= N;
  for (; e > 0n; e >>= 1n, b = (b * b) % N) if (e & 1n) r = (r * b) % N;
  return r;
};

describe("SRP client", () => {
  it("pads hex like the reference client", () => {
    expect(padHex(20n)).toBe("14");
    expect(padHex(236n)).toBe("00ec");
    expect(padHex(0x123n)).toBe("0123");
  });
  it("formats Cognito timestamps without zero-padding the day", () => {
    expect(cognitoTime(new Date(Date.UTC(2026, 11, 6, 4, 5, 9)))).toBe("Sun Dec 6 04:05:09 UTC 2026");
  });
  it("produces the signature a server holding the verifier expects", async () => {
    const pool = "ap-south-1_Ab12Cd34", userId = "c1934d3a-80a1-7008-9b7c-55f97904e89d", password = "Correct-horse-9";
    const salt = randomBytes(16).toString("hex");
    const inner = createHash("sha256").update(`${pool.split("_")[1]}${userId}:${password}`).digest("hex");
    const x = BigInt("0x" + H(padHex(BigInt("0x" + salt)) + inner));
    const v = pow(g, x);
    const k = BigInt("0x" + H(padHex(N) + padHex(g)));
    const b = BigInt("0x" + randomBytes(32).toString("hex"));
    const B = (k * v + pow(g, b)) % N;
    const secret = randomBytes(64).toString("base64");

    const client = new Srp(pool);
    const now = new Date();
    const reply = await client.verify({ USER_ID_FOR_SRP: userId, SRP_B: B.toString(16), SALT: salt, SECRET_BLOCK: secret }, password, now);

    const u = BigInt("0x" + H(padHex(client.A) + padHex(B)));
    const S = pow(client.A * pow(v, u), b);
    const prk = createHmac("sha256", Buffer.from(padHex(u), "hex")).update(Buffer.from(padHex(S), "hex")).digest();
    const key = createHmac("sha256", prk).update(Buffer.concat([Buffer.from("Caldera Derived Key"), Buffer.from([1])])).digest().subarray(0, 16);
    const expected = createHmac("sha256", key)
      .update(Buffer.concat([Buffer.from(pool.split("_")[1]), Buffer.from(userId), Buffer.from(secret, "base64"), Buffer.from(cognitoTime(now))]))
      .digest("base64");
    expect(reply).toEqual({ USERNAME: userId, PASSWORD_CLAIM_SECRET_BLOCK: secret, PASSWORD_CLAIM_SIGNATURE: expected, TIMESTAMP: cognitoTime(now) });

    const wrong = await new Srp(pool).verify({ USER_ID_FOR_SRP: userId, SRP_B: B.toString(16), SALT: salt, SECRET_BLOCK: secret }, "wrong-password-1", now);
    expect(wrong.PASSWORD_CLAIM_SIGNATURE).not.toBe(expected);
  });
});

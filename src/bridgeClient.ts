// Browser client for the live Bridge: Cognito sign-in over its JSON API and an
// authenticated fetch wrapper. ID tokens stay in memory; only the refresh token
// is kept in this tab's sessionStorage.
export type BridgeConfig = { url: string; clientId: string; region: string };
export class BridgeError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export async function loadBridgeConfig(): Promise<BridgeConfig | null> {
  try {
    const res = await fetch("/nyaypath.json", { cache: "no-store", credentials: "omit" });
    const { bridge } = await res.json();
    if (
      bridge &&
      /^https:\/\/[a-z0-9]+\.execute-api\.ap-south-1\.amazonaws\.com$/.test(bridge.url) &&
      /^[a-z0-9]{20,30}$/.test(bridge.clientId) &&
      bridge.region === "ap-south-1"
    )
      return bridge;
  } catch {
    /* local or offline build */
  }
  return null;
}
type Claims = { sub: string; email: string; name?: string; exp: number; "cognito:groups"?: string[] };
const decode = (token: string): Claims =>
  JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
const KEY = "bridge-refresh";

export class BridgeSession {
  private idToken = "";
  claims: Claims | null = null;
  constructor(public config: BridgeConfig) {}
  get lawyer() {
    return !!this.claims?.["cognito:groups"]?.includes("lawyer");
  }
  private async cognito(target: string, body: Record<string, unknown>) {
    const res = await fetch(`https://cognito-idp.${this.config.region}.amazonaws.com/`, {
      method: "POST",
      credentials: "omit",
      headers: {
        "content-type": "application/x-amz-json-1.1",
        "x-amz-target": "AWSCognitoIdentityProviderService." + target,
      },
      body: JSON.stringify({ ClientId: this.config.clientId, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new BridgeError(res.status, String(data.__type ?? "cognito_error").split("#").pop()!, data.message ?? "Sign-in service error");
    return data;
  }
  private accept(result: { IdToken: string; RefreshToken?: string }) {
    this.idToken = result.IdToken;
    this.claims = decode(result.IdToken);
    if (result.RefreshToken) sessionStorage.setItem(KEY, result.RefreshToken);
  }
  signUp(email: string, password: string, name: string) {
    return this.cognito("SignUp", {
      Username: email,
      Password: password,
      UserAttributes: [
        { Name: "email", Value: email },
        { Name: "name", Value: name },
      ],
    });
  }
  confirm(email: string, code: string) {
    return this.cognito("ConfirmSignUp", { Username: email, ConfirmationCode: code });
  }
  resend(email: string) {
    return this.cognito("ResendConfirmationCode", { Username: email });
  }
  async signIn(email: string, password: string) {
    const out = await this.cognito("InitiateAuth", {
      AuthFlow: "USER_PASSWORD_AUTH",
      AuthParameters: { USERNAME: email, PASSWORD: password },
    });
    if (!out.AuthenticationResult)
      throw new BridgeError(400, out.ChallengeName ?? "challenge", "This account needs a step this demo does not support. Ask the organiser to reset it.");
    this.accept(out.AuthenticationResult);
  }
  async resume() {
    const refresh = sessionStorage.getItem(KEY);
    if (!refresh) return false;
    try {
      const out = await this.cognito("InitiateAuth", {
        AuthFlow: "REFRESH_TOKEN_AUTH",
        AuthParameters: { REFRESH_TOKEN: refresh },
      });
      this.accept(out.AuthenticationResult);
      return true;
    } catch {
      sessionStorage.removeItem(KEY);
      return false;
    }
  }
  async signOut() {
    const refresh = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    this.idToken = "";
    this.claims = null;
    if (refresh) await this.cognito("RevokeToken", { Token: refresh }).catch(() => {});
  }
  async call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    if (!this.claims || this.claims.exp * 1000 < Date.now() + 60000)
      if (!(await this.resume())) throw new BridgeError(401, "signed_out", "Please sign in again.");
    const res = await fetch(this.config.url + path, {
      method,
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      headers: {
        authorization: this.idToken,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new BridgeError(res.status, data.error ?? "error", data.message ?? "Request failed");
    return data as T;
  }
  async upload(url: string, file: File, type: string) {
    const res = await fetch(url, {
      method: "PUT",
      body: file,
      credentials: "omit",
      headers: { "content-type": type },
    });
    if (!res.ok) throw new BridgeError(res.status, "upload_failed", "Upload failed. Try again.");
  }
}

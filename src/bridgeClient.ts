// Browser client for the live Bridge: Cognito sign-in over its JSON API and an
// authenticated fetch wrapper. Sign-in uses SRP, so the password is never sent.
// ID and access tokens stay in memory; only the refresh token is kept in this
// tab's sessionStorage.
import { Srp } from "./srp";
// authDomain is set only when Google sign-in is configured on the stack.
export type BridgeConfig = { url: string; clientId: string; region: string; userPoolId: string; authDomain?: string };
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
      /^ap-south-1_[A-Za-z0-9]{6,12}$/.test(bridge.userPoolId) &&
      bridge.region === "ap-south-1" &&
      (bridge.authDomain === undefined || /^https:\/\/[a-z0-9-]+\.auth\.ap-south-1\.amazoncognito\.com$/.test(bridge.authDomain))
    )
      return bridge;
  } catch {
    /* local or offline build */
  }
  return null;
}
type Claims = { sub: string; email: string; name?: string; exp: number; "cognito:groups"?: string[]; identities?: { providerName: string }[] };
const decode = (token: string): Claims =>
  JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
const KEY = "bridge-refresh";
const OAUTH = "bridge-oauth";
const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));
// The OAuth redirect comes back to the site root; Cognito matches it exactly.
const redirectUri = () => location.origin + "/";
/** True when this page load is the return leg of a Google sign-in. */
export const oauthReturn = () => {
  const q = new URLSearchParams(location.search);
  return !!(q.get("state") && (q.get("code") || q.get("error")) && sessionStorage.getItem(OAUTH));
};

export class BridgeSession {
  private idToken = "";
  private accessToken = "";
  private pending: { session: string; username: string } | null = null;
  claims: Claims | null = null;
  constructor(public config: BridgeConfig) {}
  get google() {
    return !!this.claims?.identities?.some((i) => i.providerName === "Google");
  }
  get lawyer() {
    return !!this.claims?.["cognito:groups"]?.includes("lawyer");
  }
  private async cognito(target: string, body: Record<string, unknown>, client = true) {
    const res = await fetch(`https://cognito-idp.${this.config.region}.amazonaws.com/`, {
      method: "POST",
      credentials: "omit",
      headers: {
        "content-type": "application/x-amz-json-1.1",
        "x-amz-target": "AWSCognitoIdentityProviderService." + target,
      },
      body: JSON.stringify(client ? { ClientId: this.config.clientId, ...body } : body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new BridgeError(res.status, String(data.__type ?? "cognito_error").split("#").pop()!, data.message ?? "Sign-in service error");
    return data;
  }
  private accept(result: { IdToken: string; AccessToken: string; RefreshToken?: string }) {
    this.idToken = result.IdToken;
    this.accessToken = result.AccessToken;
    this.claims = decode(result.IdToken);
    if (result.RefreshToken) sessionStorage.setItem(KEY, result.RefreshToken);
  }
  /** OAuth 2.0 authorization code flow with PKCE, through Cognito, to Google. */
  async startGoogle() {
    const domain = this.config.authDomain;
    if (!domain) throw new BridgeError(400, "no_oauth", "Google sign-in is not configured.");
    const verifier = random(48);
    const state = random(16);
    const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    sessionStorage.setItem(OAUTH, JSON.stringify({ verifier, state }));
    const url = new URL("/oauth2/authorize", domain);
    url.search = new URLSearchParams({
      identity_provider: "Google",
      response_type: "code",
      client_id: this.config.clientId,
      redirect_uri: redirectUri(),
      scope: "openid email profile",
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    }).toString();
    location.assign(url.toString());
  }
  /** Finishes the redirect: checks state, swaps the code for tokens, cleans the URL. */
  async completeOAuth() {
    const q = new URLSearchParams(location.search);
    const saved = JSON.parse(sessionStorage.getItem(OAUTH) || "null") as { verifier: string; state: string } | null;
    sessionStorage.removeItem(OAUTH);
    history.replaceState(null, "", location.pathname);
    if (q.get("error")) throw new BridgeError(400, "oauth_error", q.get("error_description") || "Google sign-in was cancelled.");
    if (!saved || saved.state !== q.get("state") || !this.config.authDomain)
      throw new BridgeError(400, "oauth_state", "Sign-in could not be verified. Please try again.");
    const res = await fetch(new URL("/oauth2/token", this.config.authDomain), {
      method: "POST",
      credentials: "omit",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: this.config.clientId,
        code: q.get("code")!,
        redirect_uri: redirectUri(),
        code_verifier: saved.verifier,
      }),
    });
    const t = await res.json().catch(() => ({}));
    if (!res.ok || !t.id_token) throw new BridgeError(res.status, "oauth_token", "Google sign-in failed. Please try again.");
    this.accept({ IdToken: t.id_token, AccessToken: t.access_token, RefreshToken: t.refresh_token });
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
  // Returns "mfa" when an authenticator code is needed to finish signing in.
  async signIn(email: string, password: string): Promise<"done" | "mfa"> {
    const srp = new Srp(this.config.userPoolId);
    const start = await this.cognito("InitiateAuth", {
      AuthFlow: "USER_SRP_AUTH",
      AuthParameters: { USERNAME: email, SRP_A: srp.srpA },
    });
    if (start.ChallengeName !== "PASSWORD_VERIFIER") return this.finish(start, email);
    const username = start.ChallengeParameters.USER_ID_FOR_SRP;
    const out = await this.cognito("RespondToAuthChallenge", {
      ChallengeName: "PASSWORD_VERIFIER",
      ChallengeResponses: await srp.verify(start.ChallengeParameters, password),
      ...(start.Session ? { Session: start.Session } : {}),
    });
    return this.finish(out, username);
  }
  async answerMfa(code: string) {
    if (!this.pending) throw new BridgeError(400, "signed_out", "Start signing in again.");
    const out = await this.cognito("RespondToAuthChallenge", {
      ChallengeName: "SOFTWARE_TOKEN_MFA",
      Session: this.pending.session,
      ChallengeResponses: { USERNAME: this.pending.username, SOFTWARE_TOKEN_MFA_CODE: code },
    });
    return this.finish(out, this.pending.username);
  }
  // Cognito does not repeat the user ID in the MFA challenge, so it is carried here.
  private finish(out: { AuthenticationResult?: any; ChallengeName?: string; Session?: string }, username: string) {
    if (out.AuthenticationResult) {
      this.pending = null;
      this.accept(out.AuthenticationResult);
      return "done" as const;
    }
    if (out.ChallengeName === "SOFTWARE_TOKEN_MFA" && out.Session) {
      this.pending = { session: out.Session, username };
      return "mfa" as const;
    }
    throw new BridgeError(400, out.ChallengeName ?? "challenge", "This account needs a step this demo does not support. Ask the organiser to reset it.");
  }
  // Authenticator-app (TOTP) two-step verification.
  async mfaEnabled() {
    const out = await this.cognito("GetUser", { AccessToken: await this.access() }, false);
    return (out.UserMFASettingList ?? []).includes("SOFTWARE_TOKEN_MFA");
  }
  async startTotp() {
    const out = await this.cognito("AssociateSoftwareToken", { AccessToken: await this.access() }, false);
    const label = encodeURIComponent("NyayPath Bridge:" + (this.claims?.email ?? ""));
    return { secret: out.SecretCode as string, uri: `otpauth://totp/${label}?secret=${out.SecretCode}&issuer=NyayPath%20Bridge` };
  }
  async confirmTotp(code: string) {
    const AccessToken = await this.access();
    const out = await this.cognito("VerifySoftwareToken", { AccessToken, UserCode: code, FriendlyDeviceName: "Authenticator" }, false);
    if (out.Status !== "SUCCESS") throw new BridgeError(400, "mfa_invalid", "That code did not match. Try the next one.");
    await this.cognito("SetUserMFAPreference", { AccessToken, SoftwareTokenMfaSettings: { Enabled: true, PreferredMfa: true } }, false);
  }
  async disableTotp() {
    await this.cognito("SetUserMFAPreference", { AccessToken: await this.access(), SoftwareTokenMfaSettings: { Enabled: false, PreferredMfa: false } }, false);
  }
  private async access() {
    if (!this.claims || this.claims.exp * 1000 < Date.now() + 60000)
      if (!(await this.resume())) throw new BridgeError(401, "signed_out", "Please sign in again.");
    return this.accessToken;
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
    this.accessToken = "";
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

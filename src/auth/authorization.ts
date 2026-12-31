import { ApiError, api } from "@/api/client";
import { activate, active, candidate, type Signer } from "@/api/signature";
import type { components } from "@/types/openapi";
import { encrypt } from "./crypto/jwe";
import { checkPassword } from "./crypto/password";

type Schema = components["schemas"];
type Scene = "login" | "recover" | "reset" | "phone" | "change";
let encryptionKeys: { owner: string; value: Schema["Keys"]; expires: number } | undefined;

async function fetchEncryptionKeys(signer: Signer) {
	const { crv, x, y } = signer.signingKey;
	const value = await api.post("/api/v1/auth/bootstrap", { crv, x, y });
	encryptionKeys = { owner: signer.keyThumbprint, value, expires: Date.now() + 240_000 };
	return value;
}

export class Authorization {
	private authorizationId = "";
	private grant = "";
	private challengeId = "";
	me: Schema["Login"]["me"] = null;

	private constructor(
		private scene: Scene,
		private signer: Signer,
		private keys: Schema["Keys"],
	) {}

	static clearInitialization() {
		encryptionKeys = undefined;
	}

	static async open(scene: Scene) {
		return navigator.locks.request("tastien.auth", async () => {
			const existing = await active();
			const signer = existing ?? (await candidate());
			const keys =
				encryptionKeys?.owner === signer.keyThumbprint && Date.now() < encryptionKeys.expires
					? encryptionKeys.value
					: await fetchEncryptionKeys(signer);
			if (!existing) await activate(signer);
			return new Authorization(scene, signer, keys);
		});
	}

	private seal<T extends Record<string, unknown>>(body: T, fields: Partial<Record<keyof T, string>>) {
		return encrypt(this.keys, this.signer, body, fields);
	}

	captcha(signal: AbortSignal) {
		return api.post("/api/v1/auth/captcha", undefined, { signal });
	}

	private async authenticate(
		body: Schema["LoginRequest"],
		fields: Partial<Record<keyof Schema["LoginRequest"], string>>,
	) {
		const previous = this.keys;
		const result = await api.post("/api/v1/auth/login", await this.seal(body, fields)).catch(async (error: unknown) => {
			if (!(error instanceof ApiError) || error.code !== 40001) throw error;
			const latest = await navigator.locks.request("tastien.auth", () => fetchEncryptionKeys(this.signer));
			if (latest.kid === previous.kid && latest.n === previous.n && latest.e === previous.e) throw error;
			this.keys = latest;
			return api.post("/api/v1/auth/login", await this.seal(body, fields));
		});
		if (result.me) this.me = result.me;
		return result;
	}

	async login(password: string, credentials?: Required<Pick<Schema["LoginRequest"], "username" | "captcha">>) {
		const result = credentials
			? await this.authenticate(
					{
						username: credentials.username,
						captcha: credentials.captcha,
						password,
						...(this.scene === "recover" && { scene: "recover" }),
					},
					{ password: `login.password:${credentials.username}` },
				)
			: await api.post(
					"/api/v1/auth/verify",
					await this.seal({ scene: this.scene, password }, { password: `verifyPassword.password:${this.scene}` }),
				);
		this.authorizationId = result.authorizationId ?? "";
		this.grant = result.grant ?? "";
		if (result.next === "phone") {
			await api.post(
				"/api/v1/me/phone/start",
				await this.seal({ authorizationId: this.authorizationId, grant: this.grant }, { grant: "startPhone.grant" }),
			);
			this.grant = "";
		}
		return result;
	}

	async sms({ phone, captcha }: Pick<Schema["SmsSendRequest"], "phone" | "captcha">) {
		const body = {
			...(this.authorizationId ? { authorizationId: this.authorizationId } : { scene: this.scene }),
			...(phone !== undefined && { phone }),
			...(captcha !== undefined && { captcha }),
			...(this.grant && { grant: this.grant }),
		};
		const sent = await api.post(
			"/api/v1/auth/sms/send",
			await this.seal(body, this.grant ? { grant: "sendSms.grant" } : {}),
		);
		this.authorizationId = sent.authorizationId;
		this.challengeId = sent.challengeId;
		this.grant = "";
		return sent;
	}

	async verify(code: string, scene: "sms" | "reset" | "activate" | "recover" | "old" | "new") {
		const fields = { authorizationId: this.authorizationId, challengeId: this.challengeId, code };
		if (scene === "sms") return (await this.authenticate(fields, { code: "login.code" })).next;
		const action = {
			reset: "verifyReset",
			activate: "verifyActivation",
			recover: "verifyRecovery",
			old: "verifyPhone",
			new: "finishPhone",
		}[scene];
		const body = await this.seal(fields, { code: `${action}.code` });
		if (scene === "old") return (await api.post("/api/v1/me/phone/verify", body)).next;
		if (scene === "new") return (await api.post("/api/v1/me/phone/finish", body)).next;
		const result =
			scene === "activate"
				? await api.post("/api/v1/auth/activate/verify", body)
				: scene === "recover"
					? await api.post("/api/v1/auth/recover/verify", body)
					: await api.post("/api/v1/auth/reset/verify", body);
		this.grant = result.grant;
		return result.next;
	}

	async issue(authorization: Schema["Grant"], password: string) {
		this.authorizationId = authorization.authorizationId;
		this.grant = authorization.grant;
		await this.register(password);
	}

	async register(password: string) {
		checkPassword(password);
		await api.post(
			"/api/v1/auth/password/set",
			await this.seal(
				{ authorizationId: this.authorizationId, grant: this.grant, password },
				{ grant: "setPassword.grant", password: "setPassword.password" },
			),
		);
		this.grant = "";
	}
}

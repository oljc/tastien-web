import type { components } from "@/types/openapi";

const encoder = new TextEncoder();
type Key = components["schemas"]["BootstrapRequest"];
export type Signer = { privateKey: CryptoKey; signingKey: Key; keyThumbprint: string };
const base64url = (data: ArrayBuffer) =>
	btoa(String.fromCharCode(...new Uint8Array(data)))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "");
const digest = (text: string) => crypto.subtle.digest("SHA-256", encoder.encode(text));

export async function candidate(): Promise<Signer> {
	if (!crypto.subtle) throw new Error("登录需要 HTTPS 安全连接");
	const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
	const { x, y } = await crypto.subtle.exportKey("jwk", pair.publicKey);
	if (!x || !y) throw new Error("无法生成签名公钥");
	const signingKey = { crv: "P-256", x, y };
	return {
		privateKey: pair.privateKey,
		signingKey,
		keyThumbprint: base64url(await digest(JSON.stringify({ crv: signingKey.crv, kty: "EC", x, y }))),
	};
}

function store(mode: "read" | "write" | "delete", signer?: Signer): Promise<Signer | undefined> {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open("tastien.session.signing", 1);
		open.onupgradeneeded = () => open.result.createObjectStore("keys");
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db = open.result;
			try {
				const tx = db.transaction("keys", mode === "read" ? "readonly" : "readwrite");
				const keys = tx.objectStore("keys");
				const read = keys.get("active");
				if (mode === "write") keys.put(signer, "active");
				if (mode === "delete") keys.delete("active");
				tx.oncomplete = () => resolve(read.result);
				tx.onabort = () => reject(tx.error);
			} catch (error) {
				reject(error);
			} finally {
				db.close();
			}
		};
	});
}
export const activate = (signer: Signer) => store("write", signer);
export const forget = () => store("delete");
export const active = () => store("read");
export function stamp(signer: Signer) {
	return { timestamp: Math.floor(Date.now() / 1000), nonce: crypto.randomUUID(), keyThumbprint: signer.keyThumbprint };
}
const pending = new WeakMap<object, { signer: Signer; proof: ReturnType<typeof stamp> }>();
export function bind<T extends object>(body: T, signer: Signer, proof = stamp(signer)) {
	pending.set(body, { signer, proof });
	return body;
}
export async function signed(method: string, url: URL, body: unknown, context: string, idempotencyKey = "") {
	if (url.origin !== location.origin) throw new Error("拒绝跨源签名");
	const supplied = body && typeof body === "object" ? pending.get(body) : undefined;
	const signer = supplied?.signer ?? (await active());
	if (!signer) return null;
	const { timestamp, nonce } = supplied?.proof ?? stamp(signer);
	const data = JSON.stringify(body);
	const type = data === undefined ? "" : "application/json";
	const hex = Array.from(new Uint8Array(await digest(data ?? "")), (n) => n.toString(16).padStart(2, "0")).join("");
	const base = [
		"TASTIEN-SIGN-V1",
		method.toUpperCase(),
		url.host,
		url.pathname,
		url.search.slice(1),
		type,
		hex,
		String(timestamp),
		nonce,
		context,
		idempotencyKey,
	].join("\n");
	const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signer.privateKey, encoder.encode(base));
	return {
		data,
		headers: {
			"Content-Type": type || false,
			"X-Timestamp": String(timestamp),
			"X-Nonce": nonce,
			"X-Signature": base64url(sig),
			...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
			...(context && { "X-Context-Version": context }),
		},
	};
}

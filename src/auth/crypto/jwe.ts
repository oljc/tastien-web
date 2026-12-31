import { CompactEncrypt, importJWK } from "jose";
import { bind, type Signer, stamp } from "@/api/signature";
import type { components } from "@/types/openapi";

type Keys = components["schemas"]["Keys"];
const encoder = new TextEncoder();

export async function encrypt<T extends Record<string, unknown>>(
	keys: Keys,
	signer: Signer,
	body: T,
	purposes: Partial<Record<keyof T, string>>,
) {
	const proof = stamp(signer);
	const key = await importJWK({ ...keys, kty: "RSA" }, "RSA-OAEP-256");
	const request = { ...body };
	for (const property in purposes) {
		const action = purposes[property];
		if (!action) continue;
		const plaintext = encoder.encode(JSON.stringify({ ...proof, action, value: body[property] }));
		const ciphertext = await new CompactEncrypt(plaintext)
			.setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A256GCM", kid: keys.kid })
			.encrypt(key);
		Object.assign(request, { [property]: ciphertext });
	}
	return bind(request, signer, proof);
}

type PersistEnvelope<T> = { state?: T };

/** 生成存储 key */
export function storageKey(scope: string) {
	return `tastien-${scope}`;
}

export function readPersistedState<T>(storage: Storage, key: string): T | undefined {
	try {
		const raw = storage.getItem(key);
		if (!raw) return undefined;
		const parsed = JSON.parse(raw) as PersistEnvelope<T>;
		return parsed.state;
	} catch {
		return undefined;
	}
}

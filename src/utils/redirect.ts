/** Only accept same-origin application paths as post-login destinations. */
export function safeRedirectPath(value: string | null | undefined): string | undefined {
	if (
		!value?.startsWith("/") ||
		value.startsWith("//") ||
		value.includes("\\") ||
		Array.from(value).some((char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127)
	)
		return undefined;
	return value;
}

export const env = {
	title: import.meta.env.VITE_APP_TITLE || "塔斯汀一体化运营平台",
	shortTitle: import.meta.env.VITE_APP_SHORT_TITLE || "塔斯汀一体化运营平台",
	apiBaseUrl: import.meta.env.VITE_API_BASE_URL || "/",
	timeout: Number(import.meta.env.VITE_REQUEST_TIMEOUT || 30000),
	version: import.meta.env.VITE_APP_VERSION,
};

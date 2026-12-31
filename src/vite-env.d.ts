/// <reference types="vite/client" />

interface ImportMetaEnv {
	readonly VITE_APP_TITLE: string;
	readonly VITE_APP_SHORT_TITLE: string;
	readonly VITE_APP_VERSION: string;
	readonly VITE_API_BASE_URL: string;
	readonly VITE_REQUEST_TIMEOUT: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}

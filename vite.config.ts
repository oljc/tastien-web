import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import babel from "@rolldown/plugin-babel";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf-8")) as {
	version: string;
};

export default defineConfig({
	plugins: [
		{
			name: "iam-production-csp",
			apply: "build",
			transformIndexHtml: {
				order: "post",
				handler(html) {
					const theme = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
					if (!theme) throw new Error("缺少主题初始化脚本");
					const hash = createHash("sha256").update(theme).digest("base64");
					const policy = `default-src 'self'; script-src 'self' 'sha256-${hash}'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'`;
					return html.replace("<head>", `<head><meta http-equiv="Content-Security-Policy" content="${policy}">`);
				},
			},
		},
		react(),
		babel({ presets: [reactCompilerPreset()] }),
	],
	define: {
		"import.meta.env.VITE_APP_VERSION": JSON.stringify(pkg.version),
	},
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
	optimizeDeps: {
		include: ["antd", "antd/locale/zh_CN", "@ant-design/icons", "@tanstack/react-query"],
	},
	server: {
		port: 5176,
		strictPort: true,
		host: "localhost",
		proxy: {
			"/api/v1": {
				target: `http://127.0.0.1:${process.env.VITE_API_PORT || 8080}`,
			},
		},
	},
	build: {
		target: "es2023",
	},
});

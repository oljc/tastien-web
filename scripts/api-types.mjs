import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [source, option, ...extra] = process.argv.slice(2);
const check = option === "--check";
if (!source || source.startsWith("-") || (option && !check) || extra.length) {
	console.error("用法 pnpm api:types <openapi.json> [--check]");
	process.exit(1);
}

const target = "src/types/openapi.d.ts";
const input = readFileSync(source);
const spec = JSON.parse(input, (key, value) => {
	if (key === "$ref" && !value.startsWith("#/")) throw new Error("契约必须自包含，不接受外部引用");
	return value;
});
const version = spec.info?.version;
if (!spec.openapi?.startsWith("3.1.") || !spec.paths || typeof version !== "string" || !/^[\w.+-]+$/.test(version))
	throw new Error("请提供带版本的 OpenAPI 3.1 JSON 契约");

function run(args, input) {
	return execFileSync("pnpm", ["--silent", ...args], {
		input,
		encoding: "utf8",
		maxBuffer: 32 * 1024 * 1024,
	});
}

const sha = createHash("sha256").update(input).digest("hex");
const types = run(["dlx", "openapi-typescript@7.13.0"], input);
const output = run(
	["exec", "biome", "format", `--stdin-file-path=${target}`],
	`// API ${version} · SHA-256 ${sha}\n${types}`,
);
if (check) {
	if (readFileSync(target, "utf8") !== output) throw new Error("接口类型已过期，请对同一文件重新运行 pnpm api:types");
} else {
	writeFileSync(target, output);
}
console.log(`${check ? "已核对" : "已生成"} ${target} · API ${version}`);

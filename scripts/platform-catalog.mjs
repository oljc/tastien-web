import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const [output, flag] = process.argv.slice(2);
if (!output || (flag && flag !== "--check")) {
	throw new Error("用法: node scripts/platform-catalog.mjs <platform-catalog.json> [--check]");
}
const require = createRequire(import.meta.url);
const icons = Object.keys(require("@ant-design/icons"))
	.filter((name) => /^[A-Z][A-Za-z0-9]*(?:Outlined|Filled|TwoTone)$/.test(name))
	.sort();
const pages = JSON.parse(await readFile(new URL("../src/app/platform-pages.json", import.meta.url), "utf8"));
const manifest = {
	components: pages.map(({ key, name, permission }) => ({ key, name, permission })),
	icons,
};
const json = `${JSON.stringify(manifest, null, 2)}\n`;
if (flag === "--check") {
	if ((await readFile(output, "utf8")) !== json) throw new Error("页面目录或图标清单未同步");
} else {
	await writeFile(output, json);
}

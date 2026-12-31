import type { JSONContent } from "@tiptap/react";

type RichTextDoc = JSONContent & { type: "doc" };

function textDoc(text: string): RichTextDoc {
	const lines = text.replaceAll("\r\n", "\n").split("\n");
	return {
		type: "doc",
		content: lines.map((line) =>
			line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" },
		),
	};
}

function isDoc(value: object): value is RichTextDoc {
	return (value as { type?: unknown }).type === "doc";
}

function hasVisibleText(node: JSONContent): boolean {
	if (node.type === "text") return Boolean(node.text?.trim());
	return node.content?.some(hasVisibleText) ?? false;
}

function parseDoc(value: unknown): RichTextDoc | undefined {
	if (!value || typeof value !== "object" || !isDoc(value)) return undefined;
	return hasVisibleText(value) ? value : undefined;
}

/** 接受 JSON 字符串、文档对象或纯文本；空白返回 undefined。 */
export function readRichDoc(value: unknown): RichTextDoc | undefined {
	if (typeof value === "string") {
		const text = value.trim();
		if (!text) return undefined;
		if (text.startsWith("{")) {
			try {
				return parseDoc(JSON.parse(text));
			} catch {
				// 不是 JSON，按纯文本处理
			}
		}
		return textDoc(text);
	}
	return parseDoc(value);
}

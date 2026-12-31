import { TextAlign } from "@tiptap/extension-text-align";
import { Placeholder } from "@tiptap/extensions";
import type { JSONContent } from "@tiptap/react";
import { EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import clsx from "clsx";
import { useEffect, useRef } from "react";
import { readRichDoc } from "./document";
import { Toolbar } from "./toolbar";
import styles from "./index.module.css";

// 已保存的 JSON 依赖这组扩展定义的 schema，增删扩展前需确认历史数据仍可解析。
const EXTENSIONS = [
	StarterKit.configure({ link: { openOnClick: false } }),
	TextAlign.configure({ types: ["heading", "paragraph"] }),
];

function toContent(value: JSONContent | string | undefined) {
	if (typeof value === "string") return readRichDoc(value) ?? "";
	return value ?? "";
}

export function Editor({
	value,
	onChange,
	placeholder = "请输入内容",
	disabled = false,
	minHeight = 200,
}: {
	/** 文档对象，或后端存的 JSON 字符串。 */
	value?: JSONContent | string;
	onChange?: (doc: JSONContent | undefined) => void;
	placeholder?: string;
	disabled?: boolean;
	minHeight?: number;
}) {
	const emittedRef = useRef(value);

	const editor = useEditor({
		extensions: [...EXTENSIONS, Placeholder.configure({ placeholder })],
		content: toContent(value),
		editable: !disabled,
		shouldRerenderOnTransaction: false,
		onUpdate: ({ editor }) => {
			const doc = editor.isEmpty ? undefined : editor.getJSON();
			emittedRef.current = doc;
			onChange?.(doc);
		},
	});

	// 仅在外部写入（回填、重置）时同步，自身 onChange 回流的值引用相同会被跳过。
	useEffect(() => {
		if (value === emittedRef.current) return;
		emittedRef.current = value;
		editor.commands.setContent(toContent(value), { emitUpdate: false });
	}, [editor, value]);

	useEffect(() => {
		editor.setEditable(!disabled, false);
	}, [editor, disabled]);

	return (
		<div className={clsx(styles.root, disabled && styles.readonly)}>
			{disabled ? null : <Toolbar editor={editor} />}
			<EditorContent editor={editor} className={styles.content} style={disabled ? undefined : { minHeight }} />
		</div>
	);
}

/** 用同一套扩展只读渲染，适合详情回显。 */
export function RichTextPreview({ value }: { value: unknown }) {
	const doc = readRichDoc(value);
	if (!doc) return null;
	return <Editor value={doc} disabled />;
}

import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import type { ButtonProps } from "antd";
import { Button, Divider, Dropdown, Input, Popover, Space, Tooltip } from "antd";
import { type MouseEvent, useState } from "react";
import { Icon } from "@/components/Icon";
import styles from "./index.module.css";

const LEVELS = [1, 2, 3] as const;
const ALIGNS = ["center", "right", "justify"] as const;
const HEADING_ITEMS = [
	{ key: "0", label: "正文" },
	...LEVELS.map((level) => ({ key: String(level), label: `标题 ${level}` })),
];

// 透传其余 props，Popover 注入的触发事件与 ref 才能落到 Button 上。
function Tool({ title, isActive = false, ...props }: ButtonProps & { title: string; isActive?: boolean }) {
	return (
		<Tooltip title={title} destroyOnHidden>
			<Button
				{...props}
				aria-label={title}
				aria-pressed={isActive}
				size="small"
				color={isActive ? "primary" : "default"}
				variant={isActive ? "filled" : "text"}
			/>
		</Tooltip>
	);
}

function LinkTool({ editor, isActive }: { editor: Editor; isActive: boolean }) {
	const [open, setOpen] = useState(false);
	const [url, setUrl] = useState("");

	const handleOpenChange = (next: boolean) => {
		if (next) setUrl(editor.getAttributes("link").href ?? "");
		setOpen(next);
	};

	const handleSubmit = () => {
		const href = url.trim();
		const chain = editor.chain().focus().extendMarkRange("link");
		(href ? chain.setLink({ href }) : chain.unsetLink()).run();
		setOpen(false);
	};

	return (
		<Popover
			open={open}
			onOpenChange={handleOpenChange}
			trigger="click"
			destroyOnHidden
			content={
				<Space.Compact>
					<Input
						autoFocus
						size="small"
						className={styles.linkInput}
						placeholder="https://，留空则移除链接"
						value={url}
						onChange={(event) => setUrl(event.target.value)}
						onPressEnter={handleSubmit}
					/>
					<Button size="small" type="primary" onClick={handleSubmit}>
						确定
					</Button>
				</Space.Compact>
			}
		>
			<Tool title="链接" icon={<Icon name="LinkOutlined" />} isActive={isActive} />
		</Popover>
	);
}

export function Toolbar({ editor }: { editor: Editor }) {
	const state = useEditorState({
		editor,
		selector: ({ editor }) => ({
			heading: LEVELS.find((level) => editor.isActive("heading", { level })) ?? 0,
			bold: editor.isActive("bold"),
			italic: editor.isActive("italic"),
			underline: editor.isActive("underline"),
			strike: editor.isActive("strike"),
			code: editor.isActive("code"),
			bulletList: editor.isActive("bulletList"),
			orderedList: editor.isActive("orderedList"),
			blockquote: editor.isActive("blockquote"),
			codeBlock: editor.isActive("codeBlock"),
			link: editor.isActive("link"),
			align: ALIGNS.find((align) => editor.isActive({ textAlign: align })) ?? "left",
			canUndo: editor.can().undo(),
			canRedo: editor.can().redo(),
		}),
	});

	const run = () => editor.chain().focus();

	const handleHeadingChange = (key: string) => {
		const level = LEVELS.find((item) => String(item) === key);
		(level ? run().setHeading({ level }) : run().setParagraph()).run();
	};

	// 阻止工具栏（含 Portal 中的下拉菜单）抢走焦点，保证操作后可继续在编辑器内输入；链接输入框除外。
	const handleMouseDown = (event: MouseEvent) => {
		if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
	};

	return (
		<div role="toolbar" aria-label="编辑工具栏" className={styles.toolbar} onMouseDown={handleMouseDown}>
			<Dropdown
				trigger={["click"]}
				menu={{
					items: HEADING_ITEMS,
					selectable: true,
					selectedKeys: [String(state.heading)],
					onClick: ({ key }) => handleHeadingChange(key),
				}}
			>
				<Button size="small" type="text" className={styles.headingTrigger}>
					{state.heading ? `标题 ${state.heading}` : "正文"}
					<Icon name="DownOutlined" />
				</Button>
			</Dropdown>
			<Divider orientation="vertical" />
			<Tool
				title="加粗"
				icon={<Icon name="BoldOutlined" />}
				isActive={state.bold}
				onClick={() => run().toggleBold().run()}
			/>
			<Tool
				title="斜体"
				icon={<Icon name="ItalicOutlined" />}
				isActive={state.italic}
				onClick={() => run().toggleItalic().run()}
			/>
			<Tool
				title="下划线"
				icon={<Icon name="UnderlineOutlined" />}
				isActive={state.underline}
				onClick={() => run().toggleUnderline().run()}
			/>
			<Tool
				title="删除线"
				icon={<Icon name="StrikethroughOutlined" />}
				isActive={state.strike}
				onClick={() => run().toggleStrike().run()}
			/>
			<LinkTool editor={editor} isActive={state.link} />
			<Tool
				title="行内代码"
				icon={<Icon name="CodeOutlined" />}
				isActive={state.code}
				onClick={() => run().toggleCode().run()}
			/>
			<Divider orientation="vertical" />
			<Tool
				title="左对齐"
				icon={<Icon name="AlignLeftOutlined" />}
				isActive={state.align === "left"}
				onClick={() => run().unsetTextAlign().run()}
			/>
			<Tool
				title="居中对齐"
				icon={<Icon name="AlignCenterOutlined" />}
				isActive={state.align === "center"}
				onClick={() => run().setTextAlign("center").run()}
			/>
			<Tool
				title="右对齐"
				icon={<Icon name="AlignRightOutlined" />}
				isActive={state.align === "right"}
				onClick={() => run().setTextAlign("right").run()}
			/>
			<Tool
				title="两端对齐"
				icon={<Icon name="MenuOutlined" />}
				isActive={state.align === "justify"}
				onClick={() => run().setTextAlign("justify").run()}
			/>
			<Divider orientation="vertical" />
			<Tool
				title="无序列表"
				icon={<Icon name="UnorderedListOutlined" />}
				isActive={state.bulletList}
				onClick={() => run().toggleBulletList().run()}
			/>
			<Tool
				title="有序列表"
				icon={<Icon name="OrderedListOutlined" />}
				isActive={state.orderedList}
				onClick={() => run().toggleOrderedList().run()}
			/>
			<Tool
				title="引用"
				icon={<span className={styles.glyph}>“</span>}
				isActive={state.blockquote}
				onClick={() => run().toggleBlockquote().run()}
			/>
			<Tool
				title="代码块"
				icon={<span className={styles.glyph}>{"{}"}</span>}
				isActive={state.codeBlock}
				onClick={() => run().toggleCodeBlock().run()}
			/>
			<Tool title="分割线" icon={<Icon name="MinusOutlined" />} onClick={() => run().setHorizontalRule().run()} />
			<Divider orientation="vertical" />
			<Tool
				title="清除格式"
				icon={<Icon name="ClearOutlined" />}
				onClick={() => run().unsetAllMarks().clearNodes().unsetTextAlign().run()}
			/>
			<Tool
				title="撤销"
				icon={<Icon name="UndoOutlined" />}
				disabled={!state.canUndo}
				onClick={() => run().undo().run()}
			/>
			<Tool
				title="重做"
				icon={<Icon name="RedoOutlined" />}
				disabled={!state.canRedo}
				onClick={() => run().redo().run()}
			/>
		</div>
	);
}

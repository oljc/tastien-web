export type TableExportFormat = "xlsx" | "csv" | "json";

function sanitizeFileName(name: string): string {
	const cleaned = name.replace(/[\\/:*?"<>|]+/g, "_").trim();
	return cleaned || "export";
}

function withExtension(fileName: string, format: TableExportFormat): string {
	const stripped = sanitizeFileName(fileName).replace(/\.(xlsx|xls|csv|json)$/i, "");
	if (format === "xlsx") return `${stripped}.xls`;
	return `${stripped}.${format}`;
}

function csvCell(value: string): string {
	if (/[",\n\r]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
	return value;
}

function escapeHtml(value: string): string {
	return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function triggerDownload(blob: Blob, fileName: string) {
	const href = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = href;
	link.download = fileName;
	link.click();
	URL.revokeObjectURL(href);
}

export function downloadTableFile(params: {
	fileName: string;
	format: TableExportFormat;
	headers: string[];
	rows: string[][];
}) {
	const fileName = withExtension(params.fileName, params.format);
	if (params.format === "json") {
		const records = params.rows.map((row) =>
			Object.fromEntries(params.headers.map((header, index) => [header, row[index] ?? ""])),
		);
		triggerDownload(new Blob([JSON.stringify(records, null, 2)], { type: "application/json;charset=utf-8" }), fileName);
		return;
	}
	if (params.format === "csv") {
		const lines = [
			params.headers.map(csvCell).join(","),
			...params.rows.map((row) => row.map((cell) => csvCell(cell ?? "")).join(",")),
		];
		triggerDownload(new Blob([`\uFEFF${lines.join("\n")}`], { type: "text/csv;charset=utf-8" }), fileName);
		return;
	}
	const head = params.headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("");
	const body = params.rows
		.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell ?? "")}</td>`).join("")}</tr>`)
		.join("");
	const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8" /></head><body><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`;
	triggerDownload(new Blob([`\uFEFF${html}`], { type: "application/vnd.ms-excel;charset=utf-8" }), fileName);
}

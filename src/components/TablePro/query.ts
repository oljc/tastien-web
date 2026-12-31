import { useRef } from "react";
import { useSearchParams } from "react-router";
import { useAlive } from "@/hooks/useAlive";

export type TableQuery = {
	pageNo: number;
	pageSize: number;
	[key: string]: string | number | undefined;
};

export type TableQueryPatch = {
	[K in keyof TableQuery]?: TableQuery[K] | undefined;
};

const PAGE_KEYS = new Set(["pageNo", "pageSize"]);

export function pickFilterParams(query: TableQuery): Record<string, string> {
	const next: Record<string, string> = {};
	for (const [key, value] of Object.entries(query)) {
		if (PAGE_KEYS.has(key) || key === "sortBy" || key === "sortOrder") continue;
		if (value === undefined || value === "") continue;
		next[key] = String(value);
	}
	return next;
}

function parseQuery(search: string, defaults?: Partial<TableQuery>): TableQuery {
	const current = new URLSearchParams(search);
	const pageNo = Number(current.get("pageNo") ?? defaults?.pageNo ?? 1);
	const pageSize = Number(current.get("pageSize") ?? defaults?.pageSize ?? 10);
	const next: TableQuery = {
		pageNo: Number.isFinite(pageNo) && pageNo > 0 ? pageNo : 1,
		pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 10,
	};
	current.forEach((value, key) => {
		if (PAGE_KEYS.has(key) || !value) return;
		next[key] = value;
	});
	if (defaults) {
		for (const [key, value] of Object.entries(defaults)) {
			if (PAGE_KEYS.has(key) || next[key] !== undefined || value === undefined || value === "") continue;
			next[key] = value;
		}
	}
	return next;
}

export function useTableQuery(defaults?: Partial<TableQuery>) {
	const alive = useAlive();
	const [params, setParams] = useSearchParams();
	const liveSearch = params.toString();
	const frozenSearch = useRef(liveSearch);
	if (alive) frozenSearch.current = liveSearch;
	const search = alive ? liveSearch : frozenSearch.current;

	const query = parseQuery(search, defaults);

	const setQuery = (patch: TableQueryPatch) => {
		if (!alive) return;
		const next = new URLSearchParams();
		const merged: TableQueryPatch = { ...query, ...patch };
		for (const [key, value] of Object.entries(merged)) {
			if (PAGE_KEYS.has(key)) continue;
			if (value === undefined || value === "") continue;
			next.set(key, String(value));
		}
		next.set("pageNo", String(merged.pageNo ?? 1));
		next.set("pageSize", String(merged.pageSize ?? 10));
		if (next.toString() === search) return;
		setParams(next, { replace: true });
	};

	const setFilters = (values: Record<string, string | number | undefined>) => {
		setQuery({ ...values, pageNo: 1 });
	};

	return { query, setQuery, setFilters };
}

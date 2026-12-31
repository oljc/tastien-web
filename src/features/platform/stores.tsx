import { useQuery } from "@tanstack/react-query";
import { Button } from "antd";
import { useState } from "react";
import { api } from "@/api/client";
import { FilterBar } from "@/components/FilterBar";
import { ModalForm } from "@/components/ModalForm";
import { pickFilterParams, TablePro, useTableQuery } from "@/components/TablePro";
import { usePermissionCodes } from "@/session/permissions";
import type { components } from "@/types/openapi";
import { usePlatformAction } from "./actions";
import { PlatformPage, StateLabel } from "./shared";

type Store = components["schemas"]["Store"];
type Values = { orgId: string; code: string; name: string; address?: string; formatCode: string; status: string };
const key = ["platform", "stores"] as const;
export default function StoresPage() {
	const can = usePermissionCodes();
	const { run } = usePlatformAction();
	const { query, setQuery, setFilters } = useTableQuery({ pageSize: 20 });
	const { keyword, formatCode } = pickFilterParams(query);
	const page = Math.max(1, Math.trunc(query.pageNo));
	const pageSize = Math.max(1, Math.min(100, Math.trunc(query.pageSize)));
	const [editor, setEditor] = useState<"create" | Store>();
	const list = useQuery({
		queryKey: [...key, keyword, formatCode, page, pageSize],
		queryFn: () =>
			api.get("/api/v1/stores", {
				query: { ...(keyword ? { keyword } : {}), ...(formatCode ? { formatCode } : {}), page, pageSize },
			}),
	});
	const options = useQuery({
		queryKey: [...key, "format"],
		queryFn: () => api.get("/api/v1/dictionaries/{code}/items", { path: { code: "STORE_FORMAT" } }),
	});
	const orgs = useQuery({
		queryKey: [...key, "orgs"],
		enabled: editor === "create" && can("iam:organization:view"),
		queryFn: () => api.get("/api/v1/admin/organizations", { query: { type: "STORE", enabled: true } }),
	});
	const activeOptions = options.data?.items.map((item) => ({ value: item.code, label: item.label })) ?? [];
	const filterOptions = new Map(activeOptions.map((option) => [option.value, option.label]));
	for (const store of list.data?.items ?? []) filterOptions.set(store.formatCode, store.formatName);
	return (
		<PlatformPage
			title="门店资料"
			actions={
				can("store:profile:edit") && (
					<Button type="primary" onClick={() => setEditor("create")}>
						新建门店
					</Button>
				)
			}
		>
			<FilterBar
				schema={[
					{ name: "keyword", label: "门店名称或编号", type: "input" },
					{
						name: "formatCode",
						label: "门店形态",
						type: "select",
						options: Array.from(filterOptions, ([value, label]) => ({ value, label })),
					},
				]}
				value={query}
				onChange={setFilters}
				flush
			/>
			<TablePro<Store>
				rowKey="id"
				dataSource={list.data?.items ?? []}
				loading={list.isFetching}
				error={list.error}
				onRefresh={() => list.refetch()}
				total={list.data?.total ?? 0}
				query={{ ...query, pageNo: page, pageSize }}
				onQueryChange={setQuery}
				columns={[
					{ title: "编号", dataIndex: "code" },
					{ title: "门店", dataIndex: "name" },
					{ title: "门店形态", dataIndex: "formatName" },
					{ title: "地址", dataIndex: "address" },
					{
						title: "状态",
						dataIndex: "status",
						render: (value: string) => <StateLabel enabled={value === "active"} />,
					},
					{
						title: "操作",
						key: "actions",
						render: (_, store) =>
							can("store:profile:edit") && (
								<Button type="link" onClick={() => setEditor(store)}>
									编辑
								</Button>
							),
					},
				]}
			/>
			{editor && (
				<ModalForm<Values>
					title={editor === "create" ? "新建门店" : "编辑门店"}
					onClose={() => setEditor(undefined)}
					initialValues={editor === "create" ? { status: "active" } : { ...editor, address: editor.address ?? "" }}
					onSubmit={(body) =>
						run(
							() =>
								editor === "create"
									? api.post("/api/v1/admin/stores", {
											orgId: body.orgId,
											code: body.code,
											name: body.name,
											formatCode: body.formatCode,
											address: body.address ?? "",
										})
									: api.patch(
											"/api/v1/admin/stores/{id}",
											{
												name: body.name,
												formatCode: body.formatCode,
												address: body.address ?? "",
												status: body.status,
												version: editor.version,
											},
											{ path: { id: editor.id } },
										),
							key,
						)
					}
					open
					mode={editor === "create" ? "create" : "edit"}
					schema={[
						{
							name: "orgId",
							label: "门店",
							type: "department",
							required: true,
							props: { units: orgs.data ?? [] },
							hidden: editor !== "create",
						},
						{ name: "code", label: "门店编号", type: "input", required: true, max: 48, hidden: editor !== "create" },
						{ name: "name", label: "名称", type: "input", required: true, max: 120 },
						{
							name: "formatCode",
							label: "门店形态",
							type: "select",
							required: true,
							props: {
								loading: options.isFetching,
								options:
									editor !== "create" && !activeOptions.some((item) => item.value === editor.formatCode)
										? [
												...activeOptions,
												{ value: editor.formatCode, label: `${editor.formatName}（已停用）`, disabled: true },
											]
										: activeOptions,
							},
						},
						{ name: "address", label: "地址", type: "input", max: 250 },
						{
							name: "status",
							label: "状态",
							type: "select",
							required: true,
							options: [
								{ value: "active", label: "启用" },
								{ value: "inactive", label: "停用" },
							],
							hidden: editor === "create",
						},
					]}
				/>
			)}
		</PlatformPage>
	);
}

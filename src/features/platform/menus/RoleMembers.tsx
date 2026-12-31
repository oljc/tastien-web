import { Tag } from "antd";
import { TablePro } from "@/components/TablePro";
import { useMe } from "@/session";
import { useRoleBindings } from "./useRoleBindings";
export function RoleMembers({ roleId }: { roleId: string }) {
	const me = useMe();
	const bindings = useRoleBindings(roleId);
	return (
		<TablePro
			rowKey="membershipId"
			dataSource={bindings.data?.rows ?? []}
			loading={bindings.isFetching}
			error={bindings.error}
			onRefresh={() => bindings.refetch()}
			columns={[
				{
					title: "账号",
					dataIndex: "username",
					render: (_, row) => (
						<>
							{row.username} {row.accountId === me?.account.id && <Tag>本人</Tag>}
						</>
					),
				},
				{ title: "昵称", dataIndex: "nickname" },
				{ title: "任职组织", dataIndex: "organizationName" },
				{ title: "默认角色", dataIndex: "preferred", render: (_, row) => (row.preferred ? "是" : "否") },
			]}
		/>
	);
}

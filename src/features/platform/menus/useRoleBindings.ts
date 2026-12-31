import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { usePermissionCodes } from "@/session";

export function useCanReadBindings() {
	const can = usePermissionCodes();
	return can("iam:account:view") && can("iam:organization:view") && can("iam:membership:view") && can("iam:role:view");
}

export function useRoleBindings(roleId?: string) {
	const enabled = useCanReadBindings();
	return useQuery({
		queryKey: ["platform", "directory", "role-bindings", roleId],
		enabled,
		queryFn: ({ signal }) => api.get("/api/v1/admin/role-bindings", { query: roleId ? { roleId } : {}, signal }),
		select: (rows) => {
			const byAccount = new Map<string, typeof rows>();
			for (const row of rows) {
				const group = byAccount.get(row.accountId);
				if (group) group.push(row);
				else byAccount.set(row.accountId, [row]);
			}
			return { rows, byAccount };
		},
	});
}

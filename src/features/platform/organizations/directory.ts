import type { Department } from "@/components/DepartmentPicker";
import type { FormField } from "@/components/FormPro";
import type { components } from "@/types/openapi";

type S = components["schemas"];
export type Post = S["MemberPost"];
export type Job = S["Position"];
export type Role = S["Role"];
export type Employee = S["Employee"];
export type Member = { account: S["Summary"]; employee: Employee | undefined; posts: Post[] };
export type Directory = { units: Department[]; jobs: Job[]; roles: Role[] };
export const directoryKey = ["platform", "directory"] as const;
export function groupMembers(posts: Post[], employees: Employee[]) {
	const staff = new Map(employees.map((e) => [e.accountId, e]));
	const groups = new Map<string, Member>();
	for (const post of posts) {
		let member = groups.get(post.accountId);
		if (!member) {
			member = {
				account: {
					id: post.accountId,
					name: post.nickname,
					username: post.username,
					status: post.status,
					phoneMask: post.phoneMask,
					version: post.accountVersion,
				},
				employee: staff.get(post.accountId),
				posts: [],
			};
			groups.set(post.accountId, member);
		}
		member.posts.push(post);
	}
	return [...groups.values()];
}
export function descendants(units: Department[], root: string, include = true) {
	const result = new Set([root]);
	if (include) {
		const children = new Map<string, string[]>();
		for (const u of units)
			if (u.parentId) {
				const group = children.get(u.parentId) ?? [];
				group.push(u.id);
				children.set(u.parentId, group);
			}
		for (const key of result) for (const child of children.get(key) ?? []) result.add(child);
	}
	return result;
}
export function suggestedRoles({ units, roles }: Directory, id: string | undefined) {
	const lookup = new Map(units.map((o) => [o.id, o]));
	const ancestors = new Set<string>();
	for (let k = id; k && !ancestors.has(k); k = lookup.get(k)?.parentId ?? undefined) ancestors.add(k);
	return roles.filter(
		(r) =>
			r.enabled &&
			(r.kind === "system" ? id && lookup.get(id)?.type === "HQ" : r.delegable && r.orgId && ancestors.has(r.orgId)),
	);
}
export function departmentField(
	units: Department[],
	name = "orgId",
	label = "所属部门",
	extra: Partial<FormField> = {},
): FormField {
	return { type: "department", name, label, wide: true, required: true, ...extra, props: { units, ...extra.props } };
}

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { message } from "@/components/Feedback";

export function formatTime(value: string | null | undefined) {
	return value ? new Date(value).toLocaleString("zh-CN") : "—";
}

export function usePlatformAction() {
	const client = useQueryClient();
	const [pending, setPending] = useState(false);
	async function run(work: () => Promise<unknown>, key?: readonly string[]) {
		setPending(true);
		try {
			await work();
			if (key) await client.invalidateQueries({ queryKey: key });
			message.success("操作成功");
			return true;
		} catch (error) {
			message.error(error instanceof Error ? error.message : "操作失败");
			return false;
		} finally {
			setPending(false);
		}
	}
	return { run, pending };
}

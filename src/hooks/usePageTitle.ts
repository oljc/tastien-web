import { useEffect } from "react";
import { env } from "@/app/env";

export function usePageTitle(title: string): void {
	useEffect(() => {
		document.title = `${title} - ${env.shortTitle}`;
	}, [title]);
}

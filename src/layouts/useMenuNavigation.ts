import { useNavigate } from "react-router";

export function useMenuNavigation() {
	const navigate = useNavigate();
	return (path: string) => {
		if (/^https?:\/\//i.test(path)) {
			window.open(path, "_blank", "noopener,noreferrer");
		} else if (path.startsWith("/")) {
			void navigate(path);
		}
	};
}

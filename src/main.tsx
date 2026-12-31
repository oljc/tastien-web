import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppProviders } from "@/app/providers";
import "@/styles/global.css";

const el = document.getElementById("root");
if (!el) throw new Error("未找到根节点");

createRoot(el).render(
	<StrictMode>
		<AppProviders />
	</StrictMode>,
);

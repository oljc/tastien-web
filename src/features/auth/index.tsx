import { useQueryClient } from "@tanstack/react-query";
import { Button, Checkbox, Form, Input, Modal, Tabs, Typography } from "antd";
import { lazy, useEffect, useEffectEvent, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { ApiError, isCancelError } from "@/api/client";
import { Authorization } from "@/auth/authorization";
import { feedbackScope, message } from "@/components/Feedback";
import type { FormSchema } from "@/components/FormPro";
import { Icon } from "@/components/Icon";
import { completeLogout, startSession } from "@/session";
import { notifySession } from "@/session/queries";
import type { components } from "@/types/openapi";
import { safeRedirectPath } from "@/utils/redirect";
import { CaptchaSuffix } from "./components/CaptchaSuffix";
import { LoginSubmit } from "./components/LoginSubmit";
import { SmsCodeInput } from "./components/SmsCodeInput";
import styles from "./index.module.css";

type Stage =
	"login" | "sms" | "reset" | "recover" | "activate" | "password" | "recoveryCode" | "change" | "phone" | "old" | "new";
type Sms = { phone: string | undefined; resendAt: number; expiresAt: number };
type Captcha = { image: HTMLImageElement; expiresAt: number };
type Values = { username: string; password: string; phone: string; code: string; captcha: string; confirm: string };
// 仅个人安全操作使用弹窗，登录页不依赖业务表单控件。
const AuthModal = lazy(async () => {
	const { ModalForm } = await import("@/components/ModalForm");
	return { default: ModalForm<Values> };
});
const titles = {
	reset: "找回密码",
	recover: "人工恢复账号",
	activate: "首次激活",
	recoveryCode: "验证新手机",
	password: "设置新密码",
	change: "验证当前密码",
	phone: "验证当前密码",
	old: "验证原手机号",
	new: "绑定新手机号",
};
const actions = {
	login: "登录",
	sms: "登录",
	reset: "验证手机号",
	recover: "验证恢复口令",
	activate: "下一步",
	recoveryCode: "下一步",
	password: "确认设置",
	change: "下一步",
	phone: "下一步",
	old: "下一步",
	new: "确认换绑",
};

async function decodeCaptcha(source: string) {
	const image = new Image();
	image.src = source;
	await image.decode();
	return image;
}

function reportError(error: unknown, fallback = "身份验证失败，请重试。") {
	message.error(error instanceof ApiError ? error.message : fallback);
}

export function AuthForm({
	initial = "login",
	onClose,
}: {
	initial?: "login" | "change" | "phone";
	onClose?: () => void;
}) {
	const [form] = Form.useForm<Values>();
	const [view, setView] = useState<{ stage: Stage }>({ stage: initial });
	const { stage } = view;
	const [flow, setFlow] = useState<Authorization>();
	const [image, setImage] = useState<HTMLImageElement>();
	const [mask, setMask] = useState("");
	const [submitting, setSubmitting] = useState(false);
	const [sending, setSending] = useState(false);
	const smsRequest = useRef<AbortSignal | undefined>(undefined);
	const captchaRequest = useRef<AbortSignal | undefined>(undefined);
	const phoneVersion = useRef(0);
	const viewRequest = useRef<AbortController | null>(null);
	const [submitPhase, setSubmitPhase] = useState<"idle" | "shrinking" | "waiting" | "expanding">("idle");
	const [submitResult, setSubmitResult] = useState<"success" | "failure">();
	const [captchaState, setCaptchaState] = useState<"loading" | "ready" | "failed">("loading");
	const [sentSms, setSentSms] = useState<Sms>();
	const [smsNeedsCaptcha, setSmsNeedsCaptcha] = useState(false);
	const smsDraft = useRef<{ flow: Authorization; sms: Sms }>(undefined);
	const loginCaptcha = useRef<Captcha & { flow: Authorization }>(undefined);
	const enteredPhone = Form.useWatch("phone", form);
	const [agreed, setAgreed] = useState(false);
	const [agreementError, setAgreementError] = useState(false);
	const [showAgreement, setShowAgreement] = useState(false);
	const agreementRow = useRef<HTMLDivElement>(null);
	const agreementMotion = useRef<Animation | undefined>(undefined);
	const operation = useRef(false);

	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [params] = useSearchParams();
	const entry = stage === "login" || stage === "sms";
	const needSms =
		stage === "sms" ||
		stage === "activate" ||
		stage === "reset" ||
		stage === "old" ||
		stage === "new" ||
		stage === "recoveryCode";
	const username = stage === "login" || stage === "recover";
	const phone = stage === "sms" || stage === "reset" || stage === "new" || stage === "recoveryCode";
	const sent = !!sentSms && (!phone || sentSms.phone === enteredPhone);
	const needImage = stage === "login" || stage === "reset" || stage === "recover";
	const showCaptcha = (needImage || (stage === "sms" && smsNeedsCaptcha)) && !sent;
	const captchaBlocked = showCaptcha && captchaState !== "ready";
	const locked = submitting || submitPhase !== "idle";
	const canSend = !!flow || stage === "sms" || stage === "reset";
	const requestedPath = safeRedirectPath(params.get("redirect")) ?? "/";
	const redirect = /^\/login\/*$/i.test(new URL(requestedPath, window.location.origin).pathname) ? "/" : requestedPath;
	const visibleResult = submitPhase === "waiting" ? submitResult : undefined;
	useEffect(() => {
		const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		let timer: number;
		if (submitPhase === "shrinking") {
			timer = window.setTimeout(() => setSubmitPhase("waiting"), reduce ? 0 : 200);
		} else if (visibleResult) {
			timer = window.setTimeout(
				() => {
					if (visibleResult === "success") void navigate(redirect, { replace: true });
					else setSubmitPhase("expanding");
				},
				reduce ? 0 : 400,
			);
		} else if (submitPhase === "expanding") {
			timer = window.setTimeout(() => setSubmitPhase("idle"), reduce ? 0 : 200);
		} else {
			return;
		}
		return () => window.clearTimeout(timer);
	}, [submitPhase, visibleResult, navigate, redirect]);
	useEffect(() => {
		const { stage } = view;
		const controller = new AbortController();
		viewRequest.current = controller;
		const { signal } = controller;
		if (stage === "sms") {
			const draft = smsDraft.current;
			if (draft && draft.sms.expiresAt > Date.now()) {
				setFlow(draft.flow);
				setSentSms(draft.sms);
				form.setFieldValue("phone", draft.sms.phone);
			}
			return () => controller.abort();
		}
		if (stage !== "login" && stage !== "reset" && stage !== "recover" && stage !== "change" && stage !== "phone")
			return () => controller.abort();
		const initialize = async () => {
			const cached = loginCaptcha.current;
			if (stage === "login" && cached && cached.expiresAt > Date.now()) {
				setFlow(cached.flow);
				setImage(cached.image);
				setCaptchaState("ready");
				return;
			}
			const next = await Authorization.open(stage);
			if (signal.aborted) return;
			setFlow(next);
			if (!needImage) return;
			try {
				loginCaptcha.current = undefined;
				const challenge = await next.captcha(signal);
				const expiresAt = Date.now() + challenge.captchaExpiresIn * 1000;
				const decoded = await decodeCaptcha(challenge.captchaImage);
				if (!signal.aborted) {
					if (stage === "login") loginCaptcha.current = { flow: next, image: decoded, expiresAt };
					setImage(decoded);
					setCaptchaState("ready");
				}
			} catch (e) {
				if (signal.aborted) return;
				if (e instanceof ApiError && e.code === 40102) Authorization.clearInitialization();
				setCaptchaState("failed");
			}
		};
		void initialize().catch((e) => {
			if (!signal.aborted) {
				setCaptchaState("failed");
				reportError(e, "验证服务暂不可用，请稍后重试。");
			}
		});
		return () => {
			controller.abort();
		};
	}, [view, needImage, form]);
	const expireSms = useEffectEvent(() => {
		if (stage === "sms") smsDraft.current = undefined;
		form.setFieldValue("code", undefined);
		setSentSms(undefined);
		if (stage === "sms" || stage === "reset") setFlow(undefined);
		if (stage === "reset") void refresh();
	});
	useEffect(() => {
		if (!sentSms) return;
		const timer = window.setTimeout(() => expireSms(), Math.max(0, sentSms.expiresAt - Date.now()));
		return () => window.clearTimeout(timer);
	}, [sentSms]);

	function move(next: Stage, reset = false) {
		if (next === "reset" || (stage === "sms" && next === "sms")) smsDraft.current = undefined;
		if (stage !== next) setSubmitPhase("idle");
		viewRequest.current?.abort();
		setAgreementError(false);
		setCaptchaState("loading");
		setSmsNeedsCaptcha(false);
		form.resetFields();
		setSentSms(undefined);
		setSending(false);
		setImage(undefined);
		setView({ stage: next });
		if (reset) {
			setFlow(undefined);
		}
	}
	async function refresh(assemble?: (next?: HTMLImageElement) => Promise<void>) {
		if (!needImage && stage !== "sms") return;
		const scene = stage === "sms" ? "login" : stage;
		if (scene !== "login" && scene !== "reset" && scene !== "recover") return;
		const signal = viewRequest.current?.signal;
		if (!signal || signal.aborted || captchaRequest.current === signal) return;
		captchaRequest.current = signal;
		loginCaptcha.current = undefined;
		setCaptchaState("loading");
		form.setFields([{ name: "captcha", value: "", errors: [] }]);
		try {
			let current = flow ?? (await Authorization.open(scene));
			let challenge: components["schemas"]["Challenge"];
			try {
				challenge = await current.captcha(signal);
			} catch (e) {
				if (signal.aborted || !(e instanceof ApiError) || e.code !== 40102) throw e;
				Authorization.clearInitialization();
				current = await Authorization.open(scene);
				challenge = await current.captcha(signal);
			}
			const expiresAt = Date.now() + challenge.captchaExpiresIn * 1000;
			const decoded = await decodeCaptcha(challenge.captchaImage);
			if (signal.aborted) return;
			await assemble?.(decoded);
			if (signal.aborted) return;
			if (current !== flow) setFlow(current);
			if (stage === "login") loginCaptcha.current = { flow: current, image: decoded, expiresAt };
			setImage(decoded);
			setCaptchaState("ready");
		} catch {
			if (signal.aborted) return;
			await assemble?.();
			if (!signal.aborted) setCaptchaState("failed");
		} finally {
			if (captchaRequest.current === signal) captchaRequest.current = undefined;
		}
	}
	async function send() {
		const signal = viewRequest.current?.signal;
		if (!signal || signal.aborted || smsRequest.current === signal || !canSend || operation.current || locked) return;
		smsRequest.current = signal;
		let targetPhone: string | undefined;
		const version = phoneVersion.current;
		const phoneChanged = () => phone && version !== phoneVersion.current;
		try {
			const values = await form
				.validateFields([...(phone ? ["phone" as const] : []), ...(showCaptcha ? ["captcha" as const] : [])])
				.catch(() => null);
			if (!values || captchaBlocked || signal.aborted) return;
			targetPhone = phone ? values.phone : undefined;
			if (phoneChanged()) return;
			setSending(true);
			// 短信登录与找回密码的发送授权绑定号码，换号后重新发起授权。
			const publicScene = stage === "sms" ? "login" : stage === "reset" ? "reset" : undefined;
			const newChallenge = !sentSms || sentSms.phone !== targetPhone || sentSms.expiresAt <= Date.now();
			const current = publicScene && (!flow || newChallenge) ? await Authorization.open(publicScene) : flow;
			if (!current || signal.aborted || phoneChanged()) return;
			const result = await current.sms({
				...(targetPhone !== undefined ? { phone: targetPhone } : {}),
				...(showCaptcha ? { captcha: values.captcha.trim() } : {}),
			});
			if (signal.aborted) return;
			if (phoneChanged()) {
				if (showCaptcha) void refresh();
				return;
			}
			const now = Date.now();
			const sms = {
				phone: targetPhone,
				resendAt: now + result.retryAfter * 1000,
				expiresAt: now + result.expiresIn * 1000,
			};
			setFlow(current);
			setSentSms(sms);
			if (stage === "sms") {
				smsDraft.current = { flow: current, sms };
				setSmsNeedsCaptcha(false);
			}
			message.success("若该手机号符合验证条件，您将收到短信验证码。");
		} catch (e) {
			if (signal.aborted || phoneChanged() || isCancelError(e)) return;
			if (e instanceof ApiError && e.code === 42202 && stage === "sms") {
				setSmsNeedsCaptcha(true);
				message.info("请先完成图形验证，再获取短信验证码。");
				void refresh();
				return;
			}
			reportError(e, "短信验证码发送失败，请稍后重试。");
			if (e instanceof ApiError && (e.code === 42202 || (e.code === 42901 && needImage && !sent))) void refresh();
			if (e instanceof ApiError && (e.code === 40013 || e.code === 40102)) {
				if (e.code === 40102) Authorization.clearInitialization();
				if (stage === "sms" || stage === "reset") {
					smsDraft.current = undefined;
					setFlow(undefined);
					setSentSms(undefined);
					setCaptchaState("failed");
				} else {
					move(initial, true);
				}
			}
		} finally {
			if (smsRequest.current === signal) smsRequest.current = undefined;
			if (!signal.aborted) setSending(false);
		}
	}
	function checkAgreement(focus = true) {
		if (!entry || agreed) return true;
		setAgreementError(true);
		if (focus) agreementRow.current?.querySelector("input")?.focus();
		if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			agreementMotion.current?.cancel();
			agreementMotion.current = agreementRow.current?.animate(
				[{ translate: "0" }, { translate: "-3px" }, { translate: "3px" }, { translate: "-1px" }, { translate: "0" }],
				{ duration: 260, easing: "ease-out" },
			);
		}
		return false;
	}
	async function submit(v: Values) {
		if (operation.current || locked || captchaBlocked || !checkAgreement()) return;
		if (smsRequest.current && smsRequest.current === viewRequest.current?.signal) {
			message.info("正在发送短信验证码，请稍后提交。");
			return;
		}
		if (needSms && (!sentSms || sentSms.expiresAt <= Date.now() || (phone && sentSms.phone !== v.phone))) {
			form.setFields([{ name: "code", errors: [phone ? "请先获取该手机号的短信验证码" : "请先获取短信验证码"] }]);
			return;
		}
		if (!flow) return;
		if (stage === "login") loginCaptcha.current = undefined;
		const signal = viewRequest.current?.signal;
		const inScope = feedbackScope();
		const active = () => !signal?.aborted && inScope();
		operation.current = true;
		setSubmitting(true);
		if (entry) {
			setSubmitResult(undefined);
			setSubmitPhase("shrinking");
		}
		try {
			if (stage === "password") {
				await flow.register(v.password);
				if (!active()) return;
				if (onClose) await completeLogout(queryClient);
				else notifySession("revalidate");
				message.success("新密码已设置，请使用新密码登录。");
				if (onClose) void navigate("/login", { replace: true });
				else move("login", true);
				return;
			}
			if (needSms) {
				const next = await flow.verify(v.code, stage === "recoveryCode" ? "recover" : stage);
				if (!active()) return;
				if (next === "password" || next === "new") {
					move(next);
					return;
				}
				if (next === "login") {
					await completeLogout(queryClient);
					message.success("手机号已更新，请重新登录。");
					void navigate("/login", { replace: true });
					return;
				}
			} else {
				const result = await flow.login(
					v.password,
					username ? { username: v.username.trim(), captcha: v.captcha.trim() } : undefined,
				);
				if (!active()) return;
				if (result.next === "activate" || result.next === "recover") {
					setMask(result.phoneMask ?? "");
					move(result.next === "activate" ? "activate" : "recoveryCode");
					return;
				}
				if (result.next === "phone" || result.next === "password") {
					move(result.next === "phone" ? "old" : "password");
					return;
				}
			}
			if (!flow.me) throw new Error("登录未完成，请重试。");
			startSession(queryClient, flow.me);
			if (entry) setSubmitResult("success");
			else navigate(redirect, { replace: true });
		} catch (e) {
			if (!active()) return;
			if (entry) setSubmitResult("failure");
			reportError(e, entry ? "登录未完成，请重试。" : undefined);
			if (e instanceof ApiError && e.code === 40102) Authorization.clearInitialization();
			if (e instanceof ApiError && (e.code === 42202 || e.captcha)) {
				if (e.captcha) {
					form.setFields([{ name: "captcha", value: "", errors: [] }]);
					const decoded = await decodeCaptcha(e.captcha.captchaImage).catch(() => undefined);
					if (!active()) return;
					if (stage === "login" && decoded) {
						loginCaptcha.current = { flow, image: decoded, expiresAt: Date.now() + e.captcha.captchaExpiresIn * 1000 };
					}
					setImage(decoded);
					setCaptchaState(decoded ? "ready" : "failed");
				} else {
					void refresh();
				}
				return;
			}
			if (e instanceof ApiError && e.code === 40012) {
				form.resetFields(["code"]);
				return;
			}
			if (stage === "password" && !(e instanceof ApiError)) {
				form.resetFields(["password", "confirm"]);
				return;
			}
			if (!entry) {
				move(initial, true);
			} else if (e instanceof ApiError && (e.code === 40102 || e.code === 40013)) {
				// 重新初始化认证流程，同时让失败动效走完。
				move(stage, true);
			} else if (stage === "login" && e instanceof ApiError && e.code === 40101) {
				void refresh();
			}
		} finally {
			operation.current = false;
			setSubmitting(false);
		}
	}
	if (onClose) {
		const schema: FormSchema = needSms
			? [
					...(phone
						? [
								{
									name: "phone",
									label: "新手机号",
									type: "mobile",
									required: true,
									props: {
										prefix: "+86",
										onChange: () => {
											form.setFields([{ name: "code", value: "", errors: [] }]);
											phoneVersion.current++;
										},
									},
								},
							]
						: []),
					{
						name: "code",
						label: "短信验证码",
						type: "input",
						required: true,
						pattern: /^\d{6}$/,
						render: ({ disabled }) => (
							<SmsCodeInput
								disabled={disabled}
								onSend={send}
								isSending={sending}
								canSend={canSend && !locked}
								resendAt={sent ? sentSms?.resendAt : undefined}
							/>
						),
					},
				]
			: [
					{
						name: "password",
						label: stage === "password" ? "新密码" : "当前密码",
						type: "password",
						required: true,
						autoComplete: stage === "password" ? "new-password" : "current-password",
					},
					{
						name: "confirm",
						label: "确认新密码",
						type: "password",
						required: true,
						hidden: stage !== "password",
						autoComplete: "new-password",
						rules: [
							({ getFieldValue }) => ({
								validator: (_, value) =>
									value === getFieldValue("password")
										? Promise.resolve()
										: Promise.reject(new Error("两次输入的密码不一致")),
							}),
						],
					},
				];

		return (
			<AuthModal
				open
				mode="action"
				form={form}
				columns={1}
				title={initial === "phone" ? "更换手机号" : "修改密码"}
				intro={
					stage === "password" ? "请使用 15 至 128 个字符，建议使用独立长口令。" : !entry ? titles[stage] : undefined
				}
				schema={schema}
				okText={actions[stage]}
				onClose={onClose}
				submitting={submitting}
				onSubmit={async (values) => {
					await submit(values);
					return false;
				}}
			/>
		);
	}

	return (
		<>
			{!entry && (
				<Typography.Title level={2} className={styles.title} data-reset={stage === "reset" || undefined}>
					{titles[stage]}
				</Typography.Title>
			)}
			{entry && (
				<Tabs
					centered
					activeKey={stage}
					className={styles.tabs}
					tabBarStyle={{ marginBottom: 0 }}
					onChange={(key) => {
						if (!locked) move(key === "sms" ? "sms" : "login", true);
					}}
					items={[
						{ key: "login", label: "账号密码", disabled: stage !== "login" && locked },
						{ key: "sms", label: "短信验证码", disabled: stage !== "sms" && locked },
					]}
				/>
			)}
			{stage === "activate" && <Typography.Paragraph>请验证预留手机 {mask}，然后设置正式密码。</Typography.Paragraph>}
			{stage === "password" && (
				<Typography.Paragraph type="secondary">请使用 15 至 128 个字符，建议使用独立长口令。</Typography.Paragraph>
			)}
			<Form
				form={form}
				layout="vertical"
				variant="filled"
				name="login"
				className={styles.form}
				requiredMark={false}
				validateTrigger={initial === "login" ? [] : ["onChange", "onBlur"]}
				onFinish={submit}
				onFinishFailed={() => {
					checkAgreement(false);
				}}
				onValuesChange={(changed: Partial<Values>) => {
					if (Object.hasOwn(changed, "phone")) {
						form.setFields([{ name: "code", value: "", errors: [] }]);
						phoneVersion.current++;
						if (stage === "sms" || stage === "reset") {
							smsDraft.current = undefined;
							if (sentSms) {
								setSentSms(undefined);
								setFlow(undefined);
								if (stage === "reset") void refresh();
							}
						}
					}
					if (initial !== "login") return;
					let name: keyof Values;
					for (name in changed) {
						if (Object.hasOwn(changed, name) && form.getFieldError(name).length) {
							form.setFields([{ name, errors: [] }]);
						}
					}
				}}
				scrollToFirstError={{ focus: true }}
				disabled={locked}
				autoComplete="on"
				preserve={false}
			>
				<div key={entry ? stage : "fields"} className={styles.fields} data-login-fields={entry || undefined}>
					{username && (
						<Form.Item name="username" rules={[{ required: true, whitespace: true, message: "请输入平台账号" }]}>
							<Input
								aria-label="平台账号"
								autoComplete="username"
								placeholder="请输入平台账号"
								autoCapitalize="none"
								spellCheck={false}
								prefix={<Icon name="UserOutlined" />}
							/>
						</Form.Item>
					)}
					{!needSms && (
						<Form.Item name="password" rules={[{ required: true, message: "请输入密码" }]}>
							<Input.Password
								aria-label={stage === "recover" ? "恢复口令" : stage === "password" ? "新密码" : "密码"}
								autoComplete={stage === "password" ? "new-password" : "current-password"}
								placeholder={
									stage === "recover" ? "请输入恢复口令" : stage === "password" ? "请输入新密码" : "请输入密码"
								}
								prefix={<Icon name="LockOutlined" />}
							/>
						</Form.Item>
					)}
					{stage === "password" && (
						<Form.Item
							name="confirm"
							dependencies={initial === "login" ? [] : ["password"]}
							rules={[
								{ required: true, message: "请再次输入密码" },
								({ getFieldValue }) => ({
									validator: (_, value) =>
										value === getFieldValue("password")
											? Promise.resolve()
											: Promise.reject(new Error("两次输入的密码不一致")),
								}),
							]}
						>
							<Input.Password aria-label="确认新密码" placeholder="确认新密码" autoComplete="new-password" />
						</Form.Item>
					)}
					{phone && (
						<Form.Item
							name="phone"
							rules={[{ required: true, pattern: /^1[3-9]\d{9}$/, message: "请输入有效的 11 位手机号" }]}
						>
							<Input
								aria-label="手机号"
								prefix="+86"
								type="tel"
								autoComplete="tel-national"
								maxLength={11}
								placeholder={stage === "sms" ? "请输入手机号" : stage === "reset" ? "请输入已绑定的手机号" : "新手机号"}
							/>
						</Form.Item>
					)}
					{showCaptcha && (
						<Form.Item name="captcha" rules={[{ required: true, len: 4, message: "请输入 4 位图形验证码" }]}>
							<Input
								aria-label="图形验证码"
								styles={{ root: { paddingInlineEnd: 0 }, suffix: { marginInlineStart: 0 } }}
								autoComplete="off"
								placeholder="请输入图形验证码"
								maxLength={4}
								autoCapitalize="characters"
								spellCheck={false}
								readOnly={captchaBlocked}
								suffix={<CaptchaSuffix image={image} state={captchaState} disabled={locked} onRefresh={refresh} />}
							/>
						</Form.Item>
					)}
					{needSms && (
						<Form.Item name="code" rules={[{ required: true, pattern: /^\d{6}$/, message: "请输入 6 位短信验证码" }]}>
							<SmsCodeInput
								onSend={send}
								isSending={sending}
								canSend={canSend && !locked}
								resendAt={sent ? sentSms?.resendAt : undefined}
							/>
						</Form.Item>
					)}
				</div>
				{entry && (
					<div className={styles.agreement}>
						<div className={styles.agreementRow} ref={agreementRow}>
							<Checkbox
								checked={agreed}
								disabled={locked}
								styles={{ label: { paddingInlineEnd: 0, color: "var(--ant-color-text-secondary)" } }}
								aria-label="我已阅读并同意服务协议"
								aria-invalid={agreementError}
								onChange={(event) => {
									setAgreed(event.target.checked);
									if (event.target.checked) {
										setAgreementError(false);
										agreementMotion.current?.cancel();
									}
								}}
							>
								我已阅读并同意
							</Checkbox>
							<Typography.Link
								href="#service-agreement"
								style={{ color: "var(--ant-color-text-secondary)" }}
								aria-haspopup="dialog"
								aria-disabled={locked}
								tabIndex={locked ? -1 : 0}
								onClick={(event) => {
									event.preventDefault();
									if (!locked) setShowAgreement(true);
								}}
							>
								《服务协议》
							</Typography.Link>
						</div>
						{stage === "login" && (
							<Typography.Link
								className={styles.forgot}
								href="#reset-password"
								aria-disabled={locked}
								tabIndex={locked ? -1 : 0}
								onClick={(event) => {
									event.preventDefault();
									if (!locked) move("reset", true);
								}}
							>
								忘记密码
							</Typography.Link>
						)}
					</div>
				)}
				{entry ? (
					<LoginSubmit
						state={submitPhase === "waiting" ? (visibleResult ?? "loading") : submitPhase}
						blocked={captchaBlocked || (!flow && stage !== "sms")}
					/>
				) : (
					<Button
						type="primary"
						block
						htmlType="submit"
						loading={submitting}
						disabled={!flow || (locked && !submitting)}
					>
						{actions[stage]}
					</Button>
				)}
			</Form>
			<Modal
				title="服务协议"
				open={showAgreement}
				onCancel={() => setShowAgreement(false)}
				footer={
					<Button type="primary" onClick={() => setShowAgreement(false)}>
						关闭
					</Button>
				}
			>
				<Typography.Paragraph id="service-agreement">
					请使用本人获授权的账号登录，并在授权范围内使用平台及处理数据。
				</Typography.Paragraph>
				<Typography.Paragraph>请妥善保管账号、密码和验证码。发现账号异常时，请联系平台管理员。</Typography.Paragraph>
			</Modal>
			{!entry && (
				<div className={styles.links} data-center>
					<Button type="link" disabled={locked} onClick={() => move("login", true)}>
						返回登录
					</Button>
				</div>
			)}
		</>
	);
}

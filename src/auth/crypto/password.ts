export function checkPassword(password: string) {
	const length = Array.from(password).length;
	if (length < 15 || length > 128) throw new Error("请设置 15 至 128 个字符的密码");
	if (/^(.)\1+$|^(?:1234567890?|qwerty|password|admin|12345)+[!@0-9]*$/i.test(password.trim()) || !password.trim())
		throw new Error("密码过于常见，请使用更长的独立口令");
}

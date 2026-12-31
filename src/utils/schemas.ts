import { z } from "zod";

/**
 * 国内常用姓名：
 * - 中文 2–20 字；少数民族可用间隔号 ·（不在首尾、不连续）
 * - 英文 2–40 字符（字母，可含空格 / ' / - / .）
 */
export const PERSON_NAME_PATTERN =
	/^(?:[\u4e00-\u9fa5]{2,20}|[\u4e00-\u9fa5]+(?:·[\u4e00-\u9fa5]+)+|[A-Za-z][A-Za-z\s.'-]{0,38}[A-Za-z.])$/;

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 中国大陆 11 位手机号（第二位 3–9）。 */
export const MOBILE_PATTERN = /^1[3-9]\d{9}$/;

export const CREDIT_CODE_PATTERN = /^[0-9A-HJ-NP-RT-UW-Y]{2}\d{6}[0-9A-HJ-NP-RT-UW-Y0-9]{10}$/;

const ID_NUMBER_PATTERN = /^[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]$/;

function isValidIdChecksum(id: string): boolean {
	const weights = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
	const codes = ["1", "0", "X", "9", "8", "7", "6", "5", "4", "3", "2"];
	const sum = weights.reduce((acc, weight, index) => acc + Number(id[index]) * weight, 0);
	return codes[sum % 11] === id[17]?.toUpperCase();
}

export const idNumberSchema = z
	.string()
	.regex(ID_NUMBER_PATTERN, "请输入真实的 18 位身份证号码")
	.refine(isValidIdChecksum, "身份证号码校验位不正确");

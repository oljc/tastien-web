// Offline operator tool. Use a protected directory outside the checkout.
// The server only receives a registration record. Never pipe a temporary password into server logs.
import * as crypto from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [command, dir, kid = "v1"] = process.argv.slice(2);
if (!dir || !/^[a-zA-Z0-9_]{1,32}$/.test(kid))
	throw Error("node scripts/iam.mjs init|rotate|bootstrap <directory> [kid]");
const write = (name, data) => writeFileSync(join(dir, name), data, { flag: "wx", mode: 0o600 });
const read = (name) => readFileSync(join(dir, name));
if (command === "init" || command === "rotate") {
	if (command === "init") {
		mkdirSync(dir, { mode: 0o700 });
		write("index.key", crypto.randomBytes(32));
		write("data.key", crypto.randomBytes(32));
	}
	const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
	write(`${kid}.jwk`, JSON.stringify({ ...privateKey.export({ format: "jwk" }), kid }));
} else if (command === "bootstrap") {
	if (!process.stdout.isTTY) throw Error("请使用受信终端，仅在屏幕上查看临时密码");
	const phone = process.env.IAM_PHONE;
	if (!/^\+861[3-9]\d{9}$/.test(phone ?? "")) throw Error("IAM_PHONE 应为 +86 和 11 位手机号");
	const account = crypto.randomUUIDv7(),
		credential = crypto.randomUUIDv7(),
		org = crypto.randomUUIDv7();
	const password = crypto.randomBytes(15).toString("base64url");
	const salt = crypto.randomBytes(16);
	const derived = crypto.argon2Sync("argon2id", {
		message: password,
		nonce: salt,
		memory: 65536,
		passes: 3,
		parallelism: 1,
		tagLength: 32,
	});
	const b64 = (buf) => buf.toString("base64").replace(/=+$/, "");
	const hash = `$argon2id$v=19$m=65536,t=3,p=1$${b64(salt)}$${b64(derived)}`;
	derived.fill(0);
	const digest = crypto.createHmac("sha256", read("index.key")).update(`phone\0${phone}`).digest("hex");
	const iv = crypto.randomBytes(12);
	const cipher = crypto.createCipheriv("aes-256-gcm", read("data.key"), iv);
	cipher.setAAD(Buffer.from(`phone${account}`));
	const encrypted = Buffer.concat([iv, cipher.update(phone), cipher.final(), cipher.getAuthTag()]).toString("hex");
	write(
		"bootstrap.sql",
		`BEGIN;
LOCK TABLE iam.account IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM iam.membership_role mr JOIN iam.role r ON r.id=mr.role_id WHERE r.code='SUPER_ADMIN') THEN
 RAISE EXCEPTION 'IAM administrator already exists';
 END IF;
END $$;
INSERT INTO iam.account(id,username,nickname) VALUES('${account}','tastien','超级管理员');
INSERT INTO iam.phone(account_id,cipher,digest,tail,key_id,status)
 VALUES('${account}',decode('${encrypted}','hex'),decode('${digest}','hex'),'${phone.slice(-4)}','data1','reserved');
INSERT INTO iam.credential(id,account_id,type,hash,expires_at)
 VALUES('${credential}','${account}', 'temporary','${hash}',now()+interval '24 hours');
INSERT INTO iam.organization(id,name,type) VALUES('${org}','塔斯汀总部','HQ');
INSERT INTO iam.membership(account_id,organization_id) VALUES('${account}','${org}');
INSERT INTO iam.membership_role VALUES('${account}','${org}',(select id from iam.role where code='SUPER_ADMIN'));
COMMIT;
`,
	);
	console.log("首位管理员 tastien 的临时密码，仅本次显示", password);
} else throw Error("未知命令");

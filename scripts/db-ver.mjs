import { readFileSync } from "node:fs";
import pg from "pg";

const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index), line.slice(index + 1)];
    })
);

const client = new pg.Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();
const sql = process.argv[2] ? readFileSync(process.argv[2], "utf8") : "";
const res = await client.query(sql);
const lista = Array.isArray(res) ? res : [res];
for (const item of lista) {
  if (item.rows?.length) console.log(JSON.stringify(item.rows, null, 1));
  else console.log(item.command, item.rowCount ?? "");
}
await client.end();

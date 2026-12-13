import pg from "pg";

const url = process.env.DATABASE_URL?.trim() ?? "";
if (url === "") {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

for (let attempt = 1; attempt <= 30; attempt += 1) {
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
    await client.query("select 1");
    await client.end();
    process.exit(0);
  } catch {
    await client.end().catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

console.error("database did not become ready");
process.exit(1);

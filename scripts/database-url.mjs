const { POSTGRES_USER, POSTGRES_DB, POSTGRES_PASSWORD } = process.env;
if (!POSTGRES_USER || !POSTGRES_DB || !POSTGRES_PASSWORD)
  throw new Error("Missing database configuration");
const url = new URL("postgresql://db:5432/");
url.username = encodeURIComponent(POSTGRES_USER);
url.password = encodeURIComponent(POSTGRES_PASSWORD);
url.pathname = encodeURIComponent(POSTGRES_DB);
console.log(url.href);

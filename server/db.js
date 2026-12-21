require('dotenv').config();
const sql = require('mssql');

const dbConfig = {
  server: process.env.DB_SERVER || 'localhost',
  database: process.env.DB_DATABASE || 'TLU_Cinema',
  user: process.env.DB_USER || 'sa',
  password: process.env.DB_PASSWORD || '',
  ...(process.env.DB_INSTANCE
    ? { options: { instanceName: process.env.DB_INSTANCE } }
    : { port: Number(process.env.DB_PORT || 1433) }),
  options: {
    ...(process.env.DB_INSTANCE ? { instanceName: process.env.DB_INSTANCE } : {}),
    encrypt: String(process.env.DB_ENCRYPT || 'false').toLowerCase() === 'true',
    trustServerCertificate: String(process.env.DB_TRUST_CERT || 'true').toLowerCase() !== 'false',
    useUTC: false,
    enableArithAbort: true,
  },
  pool: {
    max: 15,
    min: 0,
    idleTimeoutMillis: 30000,
  },
};

let poolPromise = null;

async function getPool() {
  if (!poolPromise) {
    poolPromise = sql.connect(dbConfig).catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

function formatDateTime(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatDateOnly(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function nowLocalISO() {
  return formatDateTime(new Date());
}

function normalizeValue(val) {
  if (val instanceof Date) {
    const pad = (n) => String(n).padStart(2, '0');
    const isMidnight = val.getHours() === 0 && val.getMinutes() === 0 && val.getSeconds() === 0;
    const datePart = `${val.getFullYear()}-${pad(val.getMonth() + 1)}-${pad(val.getDate())}`;
    if (isMidnight) return datePart;
    return `${datePart} ${pad(val.getHours())}:${pad(val.getMinutes())}:${pad(val.getSeconds())}`;
  }
  if (typeof val === 'boolean') return val ? 1 : 0;
  return val;
}

function normalizeRow(row) {
  if (!row) return null;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = normalizeValue(v);
  }
  return out;
}

async function createRequest(tx = null) {
  if (tx) return new sql.Request(tx);
  const pool = await getPool();
  return pool.request();
}

function bindParams(request, params = {}) {
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined) {
      request.input(key, null);
    } else {
      request.input(key, val);
    }
  }
  return request;
}

async function query(text, params = {}, tx = null) {
  const req = bindParams(await createRequest(tx), params);
  const result = await req.query(text);
  return (result.recordset || []).map(normalizeRow);
}

async function queryOne(text, params = {}, tx = null) {
  const rows = await query(text, params, tx);
  return rows[0] || null;
}

async function exec(text, params = {}, tx = null) {
  const req = bindParams(await createRequest(tx), params);
  return req.query(text);
}

async function insertGetId(text, params = {}, tx = null) {
  const res = await exec(text, params, tx);
  const id = res.recordset?.[0]?.id;
  return id !== undefined ? Number(id) : null;
}

async function transaction(fn) {
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
  try {
    const result = await fn(tx);
    await tx.commit();
    return result;
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // ignore rollback errors if already aborted
    }
    throw err;
  }
}

async function testConnection() {
  const pool = await getPool();
  await pool.request().query('SELECT 1 AS ok');
  return true;
}

async function closePool() {
  if (poolPromise) {
    const pool = await poolPromise;
    await pool.close();
    poolPromise = null;
  }
}

module.exports = {
  sql,
  dbConfig,
  getPool,
  query,
  queryOne,
  exec,
  insertGetId,
  transaction,
  testConnection,
  closePool,
  nowLocalISO,
  formatDateTime,
  formatDateOnly,
};

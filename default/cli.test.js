const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const BIN = path.join(__dirname, '..', 'bin', 'vault-tpl');

const CREDENTIALS = {
  VAULT_TOKEN: 'test-vault-token',
  CF_ACCESS_CLIENT_ID: 'test-cf-client-id',
  CF_ACCESS_CLIENT_SECRET: 'test-cf-client-secret',
};

let server;
let workDir;

function run(vaultAddr, { file = 'secrets.yaml', env = CREDENTIALS } = {}) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [BIN, file],
      {
        cwd: workDir,
        // Only what the CLI needs, so no real token or .env can be picked up
        env: { PATH: process.env.PATH, HOME: workDir, VAULT_ADDR: vaultAddr, ...env },
      },
      (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr })
    );
  });
}

function expectNoCredentials(output) {
  for (const value of Object.values(CREDENTIALS)) {
    expect(output).not.toContain(value);
  }
}

beforeAll(async () => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-tpl-cli-'));
  fs.writeFileSync(path.join(workDir, 'secrets.yaml'), 'KEY: (( vault "app/db:PASSWORD@1" ))\n');
  fs.writeFileSync(path.join(workDir, 'secrets.env'), 'KEY=(( vault "app/db:PASSWORD@1" ))\nOTHER=plain\n');

  server = http.createServer((req, res) => {
    // An optional /<status> prefix before /v1/ picks the response; any other path is a 404
    const status = { '': 200, '/500': 500, '/404': 404, '/403': 403 }[req.url.split('/v1/')[0]] || 404;
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(status === 200 ? { data: { data: { PASSWORD: 'hunter2' } } } : { errors: [] }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(workDir, { recursive: true, force: true });
});

function vaultAddr(prefix = '') {
  return `http://127.0.0.1:${server.address().port}${prefix}`;
}

test('renders a secret', async () => {
  const result = await run(vaultAddr());

  expect(result.code).toBe(0);
  expect(result.stdout).toBe('KEY: hunter2\n\n');
});

test('renders a file that is not YAML as text', async () => {
  const result = await run(vaultAddr(), { file: 'secrets.env' });

  expect(result.code).toBe(0);
  expect(result.stdout).toBe('KEY=hunter2\nOTHER=plain\n\n');
});

test('accepts a VAULT_ADDR with a trailing slash', async () => {
  const result = await run(`${vaultAddr()}/`);

  expect(result.code).toBe(0);
  expect(result.stdout).toBe('KEY: hunter2\n\n');
});

test('explains a missing token on stderr', async () => {
  const result = await run(vaultAddr(), { env: {} });

  expect(result.code).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain('VAULT_TOKEN is not set in the environment');
});

test.each([
  ['/404', 'Secret not found: app/db:PASSWORD@1'],
  ['/403', 'Permission denied (usually an invalid token)'],
  ['/500', 'Could not read app/db:PASSWORD@1 from Vault: Request failed with status code 500'],
])('reports a %s response without printing credentials', async (prefix, message) => {
  const result = await run(vaultAddr(prefix));

  expect(result.code).toBe(1);
  expect(result.stderr).toContain(message);
  expectNoCredentials(result.stdout + result.stderr);
});

test('reports a connection failure without printing credentials', async () => {
  const result = await run('http://127.0.0.1:1');

  expect(result.code).toBe(1);
  expect(result.stderr).toContain('Could not read app/db:PASSWORD@1 from Vault: connect ECONNREFUSED');
  expectNoCredentials(result.stdout + result.stderr);
});

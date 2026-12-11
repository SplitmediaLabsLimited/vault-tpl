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
let login;
let loginRequests;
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
  fs.writeFileSync(path.join(workDir, 'typo.yaml'), 'KEY: (( vault "app/db:PASWORD@1" ))\n');

  // Stands in for a login page on another origin, such as Cloudflare Access
  login = http.createServer((req, res) => {
    loginRequests.push(req.headers);
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<html><body>Sign in</body></html>');
  });
  await new Promise((resolve) => login.listen(0, '127.0.0.1', resolve));

  server = http.createServer((req, res) => {
    const [prefix, rest] = req.url.split('/v1/');

    // Vault redirecting to its own address, as during a rollover
    if (prefix === '/redirect-same-origin') {
      res.writeHead(307, { location: `/v1/${rest}` });
      return res.end();
    }

    if (prefix === '/redirect-other-origin') {
      res.writeHead(302, { location: `http://127.0.0.1:${login.address().port}/cdn-cgi/access/login?kid=x` });
      return res.end();
    }

    if (prefix === '/html') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end('<html><body>Sign in</body></html>');
    }

    // An optional /<status> prefix before /v1/ picks the response; any other path is a 404
    const status = { '': 200, '/500': 500, '/404': 404, '/403': 403 }[prefix] || 404;
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(status === 200 ? { data: { data: { PASSWORD: 'hunter2' } } } : { errors: [] }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
});

beforeEach(() => {
  loginRequests = [];
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await new Promise((resolve) => login.close(resolve));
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

test('follows a redirect to the same origin', async () => {
  const result = await run(vaultAddr('/redirect-same-origin'));

  expect(result.code).toBe(0);
  expect(result.stdout).toBe('KEY: hunter2\n\n');
});

test('refuses a redirect to another origin and names it', async () => {
  const result = await run(vaultAddr('/redirect-other-origin'));

  expect(result.code).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain(`redirected to http://127.0.0.1:${login.address().port}`);
  expect(result.stderr).toContain('CF_ACCESS_CLIENT_ID');
  expect(loginRequests).toEqual([]);
  expectNoCredentials(result.stdout + result.stderr);
});

test('fails on a response that is not from Vault', async () => {
  const result = await run(vaultAddr('/html'));

  expect(result.code).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain('Unexpected response from Vault for app/db:PASSWORD@1 (HTTP 200, text/html)');
  expect(result.stderr).not.toContain('Sign in');
});

test('warns about a field the secret does not have', async () => {
  const result = await run(vaultAddr(), { file: 'typo.yaml' });

  expect(result.code).toBe(0);
  expect(result.stdout).toBe("KEY: ''\n\n");
  expect(result.stderr).toContain('WARNING: app/db@1 has no field PASWORD; rendering an empty value');
});

test('reports a connection failure without printing credentials', async () => {
  const result = await run('http://127.0.0.1:1');

  expect(result.code).toBe(1);
  expect(result.stderr).toContain('Could not read app/db:PASSWORD@1 from Vault: connect ECONNREFUSED');
  expectNoCredentials(result.stdout + result.stderr);
});

const YAML = require('js-yaml');
const parse = require('./parse');
const { replaceSecretsYaml } = require('./replace-secrets-yaml');

const VALUES = {
  'app/db:PASSWORD@1': 'hunter2',
  'app/db:USER@1': 'svc',
  'app/db:PORT@1': 5432,
  'app/db:HOST@1': 'db.internal',
};

function render(source) {
  const secrets = parse(source).map((match) => ({ ...match, secret: VALUES[match.id] }));

  return replaceSecretsYaml(YAML.load(source), secrets);
}

test('replaces top-level values and keeps the secret type', () => {
  const output = render(`
PASSWORD: (( vault "app/db:PASSWORD@1" ))
PORT: (( vault "app/db:PORT@1" ))
PLAIN: untouched
COUNT: 12
`);

  expect(output).toEqual({ PASSWORD: 'hunter2', PORT: 5432, PLAIN: 'untouched', COUNT: 12 });
});

test('replaces values in nested maps', () => {
  const output = render(`
database:
  credentials:
    user: (( vault "app/db:USER@1" ))
    password: (( vault "app/db:PASSWORD@1" ))
`);

  expect(output).toEqual({ database: { credentials: { user: 'svc', password: 'hunter2' } } });
});

test('replaces values in lists without changing their shape', () => {
  const output = render(`
users:
  - (( vault "app/db:USER@1" ))
  - static
  - name: (( vault "app/db:USER@1" ))
`);

  expect(output).toEqual({ users: ['svc', 'static', { name: 'svc' }] });
});

test('replaces a reference inside a longer string', () => {
  const output = render(`
URL: postgres://(( vault "app/db:USER@1" )):(( vault "app/db:PASSWORD@1" ))@(( vault "app/db:HOST@1" )):(( vault "app/db:PORT@1" ))/app
`);

  expect(output).toEqual({ URL: 'postgres://svc:hunter2@db.internal:5432/app' });
});

test('leaves documents without references unchanged', () => {
  expect(render('a: 1\nb: [x, y]\nc: { d: e }\n')).toEqual({ a: 1, b: ['x', 'y'], c: { d: 'e' } });
});

const parse = require('./parse');

test('two secrets on one line', () => {
  expect(parse(`url: (( vault "app/db:USER@1" )):(( vault "app/db:PASSWORD@2" ))`)).toEqual([
    { id: 'app/db:USER@1', secret: 'app/db', field: 'USER', version: '1' },
    { id: 'app/db:PASSWORD@2', secret: 'app/db', field: 'PASSWORD', version: '2' },
  ]);
});

test('empty string', () => {
  expect(parse(``)).toMatchSnapshot();
});

test('no secrets', () => {
  expect(parse(`hello world`)).toMatchSnapshot();
});

test('1 secret', () => {
  const content = `
  secret: (( vault "version-test:secret@2" ))
  secret2: (( vault "version-test:secret2@3" ))
  secret3: "raw"
  `;
  expect(parse(content)).toMatchSnapshot();
});

test('multiple secrets', () => {
  const content = `
  secret: (( vault "version-test:secret@2" ))
  secret2: (( vault "version-test:secret2@3" ))
  secret3: "raw"
  `;
  expect(parse(content)).toMatchSnapshot();
});

test('multiple and duplicate secrets, should deduplicate', () => {
  const content = `
  secret: (( vault "version-test:secret@2" ))
  secret: (( vault "version-test:secret@2" ))
  secret: (( vault "version-test:secret@2" ))
  secret2: (( vault "version-test:secret2@3" ))
  secret3: "raw"
  `;
  expect(parse(content)).toMatchSnapshot();
});

test('no spaces', () => {
  const content = `
  secret: ((vault "version-test:secret@2"))
  secret: ((vault "version-test:secret@2"))
  secret: ((vault "version-test:secret@2"))
  secret2: ((vault "version-test:secret2@3"))
  secret3: "raw"
  `;
  expect(parse(content)).toMatchSnapshot();
});

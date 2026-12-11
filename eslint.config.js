const js = require('@eslint/js');
const globals = require('globals');
const jest = require('eslint-plugin-jest');
const prettier = require('eslint-plugin-prettier/recommended');

module.exports = [
  js.configs.recommended,
  {
    files: ['**/*.js', 'bin/vault-tpl'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: globals.node,
    },
    rules: {
      'no-unused-vars': 'warn',
      'no-console': 'off',
      camelcase: ['warn', { properties: 'never' }],
      'no-const-assign': 'warn',
      'no-this-before-super': 'warn',
      'no-unreachable': 'warn',
      'constructor-super': 'warn',
      'valid-typeof': 'warn',
    },
  },
  {
    files: ['**/*.test.js'],
    ...jest.configs['flat/recommended'],
  },
  prettier,
];

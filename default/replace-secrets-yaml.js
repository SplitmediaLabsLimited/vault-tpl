const parse = require('./parse');
const { replaceSecrets } = require('./replace-secrets');
const { keyBy, get } = require('lodash');

function replaceValue(value, secrets, keyedSecrets) {
  if (Array.isArray(value)) {
    return value.map((item) => replaceValue(item, secrets, keyedSecrets));
  }

  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      value[key] = replaceValue(item, secrets, keyedSecrets);
    }

    return value;
  }

  if (typeof value !== 'string') {
    return value;
  }

  const matches = parse(value);

  if (matches.length === 0) {
    return value;
  }

  // A value that is only a single reference becomes the secret itself, so a
  // number stored in Vault stays a number in the output
  if (matches.length === 1 && replaceSecrets(value, []).trim() === '') {
    return get(keyedSecrets, [matches[0].id, 'secret'], '');
  }

  return replaceSecrets(value, secrets);
}

module.exports.replaceSecretsYaml = function (yamlObj, secrets) {
  return replaceValue(yamlObj, secrets, keyBy(secrets, 'id'));
};

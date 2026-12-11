const Promise = require('bluebird');

const { yellow } = require('colorette');
const { get, isPlainObject } = require('lodash');
const vault = require('../utils/client');

async function readSecret({ id, secret, version }) {
  try {
    return await vault.get(`secret/data/${secret}`, {
      params: {
        version,
      },
    });
  } catch (err) {
    const statusCode = get(err, 'response.status');

    if (statusCode === 404) {
      throw new Error(`Secret not found: ${id}`, { cause: err });
    }

    if (statusCode === 403) {
      throw new Error(`Permission denied (usually an invalid token)`, { cause: err });
    }

    throw new Error(`Could not read ${id} from Vault: ${err.message}`, { cause: err });
  }
}

async function fetchSecret(match) {
  const { id, secret, field, version } = match;
  const response = await readSecret(match);
  const data = get(response, ['data', 'data', 'data']);

  // Anything but a KV v2 read, such as a login page, would otherwise
  // render as empty values
  if (!isPlainObject(data)) {
    const contentType = get(response, ['headers', 'content-type']) || 'no content type';
    throw new Error(
      `Unexpected response from Vault for ${id} (HTTP ${response.status}, ${contentType}). ` +
        `Check that VAULT_ADDR points at Vault and not at a login page or proxy.`
    );
  }

  if (field === '*') {
    return {
      ...match,
      secret: JSON.stringify(data, null, 2),
    };
  }

  if (!Object.prototype.hasOwnProperty.call(data, field)) {
    const name = version ? `${secret}@${version}` : secret;
    console.error(`${yellow('WARNING:')} ${name} has no field ${field}; rendering an empty value.`);
  }

  return {
    ...match,
    secret: data[field],
  };
}

module.exports.fetchSecret = fetchSecret;

module.exports.fetchSecrets = function (matches = []) {
  return Promise.map(matches, fetchSecret);
};

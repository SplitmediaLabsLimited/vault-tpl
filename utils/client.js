const config = require('./config');
const axios = require('axios');

const headers = {
  'x-vault-token': config.VAULT_TOKEN,
};

if (config['CF-Access-Client-Id'] && config['CF-Access-Client-Secret']) {
  headers['CF-Access-Client-Id'] = config['CF-Access-Client-Id'];
  headers['CF-Access-Client-Secret'] = config['CF-Access-Client-Secret'];
}

const vaultOrigin = new URL(config.VAULT_ADDR).origin;

const instance = axios.create({
  baseURL: `${config.VAULT_ADDR}/v1/`,
  timeout: 100000,
  headers,
  // Vault redirects to its own address, e.g. while a new instance takes
  // over. A redirect elsewhere is usually an auth proxy's login page, so
  // stop there instead of sending the credentials on.
  beforeRedirect(options) {
    const target = new URL(options.href).origin;

    if (target !== vaultOrigin) {
      throw new Error(
        `Vault at ${vaultOrigin} redirected to ${target}. Not following it. ` +
          `If Vault is behind Cloudflare Access, check CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET.`
      );
    }
  },
});

module.exports = instance;

require('dotenv').config({ silent: true });
const { readFileSync } = require('fs');
const { homedir } = require('os');
const { resolve } = require('path');

function getToken() {
  if (process.env.VAULT_TOKEN) {
    return process.env.VAULT_TOKEN.trim();
  }

  if (process.env.VAULT_TOKEN_PATH) {
    return readFileSync(process.env.VAULT_TOKEN_PATH, 'utf8').trim();
  }

  try {
    return readFileSync(resolve(homedir(), '.vault-token'), 'utf8').trim();
  } catch (err) {
    // No token file is the same as no token; validate() explains what to set
    if (err.code === 'ENOENT') {
      return undefined;
    }

    throw err;
  }
}

const config = {
  // Without the trailing slash, so `${VAULT_ADDR}/v1/` has no empty path segment
  VAULT_ADDR: process.env.VAULT_ADDR && process.env.VAULT_ADDR.replace(/\/+$/, ''),
  VAULT_TOKEN: getToken(),
  'CF-Access-Client-Id': process.env.CF_ACCESS_CLIENT_ID,
  'CF-Access-Client-Secret': process.env.CF_ACCESS_CLIENT_SECRET,
};

module.exports = config;

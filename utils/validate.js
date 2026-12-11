const { red, yellow, magenta } = require('colorette');

module.exports = async function validate() {
  const config = require('./config');

  if (!config.VAULT_ADDR) {
    console.error(`${red(`ERROR:`)} ${yellow(`VAULT_ADDR`)} is not set in the environment.`);
    process.exit(1);
  }

  try {
    new URL(config.VAULT_ADDR);
  } catch {
    console.error(`${red(`ERROR:`)} ${yellow(`VAULT_ADDR`)} is not a URL, e.g. https://vault.example.com`);
    process.exit(1);
  }

  if (!config.VAULT_TOKEN) {
    console.error(`${red(`ERROR:`)} ${yellow(`VAULT_TOKEN`)} is not set in the environment.`);
    console.error(`You can either:`);
    console.error(` - Write a ${magenta(`.vault-token`)} file in your home directory`);
    console.error(` - Set it => ${magenta(`VAULT_TOKEN=token`)}`);
    console.error(` - Set a path for it => ${magenta(`VAULT_TOKEN_PATH=path/to/token`)}`);
    process.exit(1);
  }

  return config;
};

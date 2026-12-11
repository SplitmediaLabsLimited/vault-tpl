const prog = require('commander');
const { red } = require('colorette');

prog
  .option('--write', 'Writes output file')
  .option('--output <file>', 'Output file name, if not provided, defaults to <filename>-output.<ext>')
  .argument('<file>', 'File with secrets to parse')
  .action(require('./default'));

// Print only the message. Left unhandled, Node prints the whole error,
// and an axios error carries the request headers: the Vault token and
// the Cloudflare Access credentials.
prog.parseAsync().catch((err) => {
  console.error(`${red('ERROR:')} ${err.message}`);
  process.exitCode = 1;
});

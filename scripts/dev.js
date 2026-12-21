const { spawn } = require('child_process');

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const server = spawn(process.execPath, ['server/index.js'], { stdio: 'inherit' });
const client = spawn(npmCmd, ['run', 'client'], { stdio: 'inherit', shell: isWin });

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
server.on('exit', (code) => {
  if (code !== 0 && code !== null) console.error(`Server exited with code ${code}`);
});
client.on('exit', (code) => {
  if (code !== 0 && code !== null) console.error(`Client exited with code ${code}`);
});

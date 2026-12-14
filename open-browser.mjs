import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export function openBrowser(path, platform = process.platform) {
  const url = pathToFileURL(path).href;
  let command, args, env;
  if (platform === 'darwin') {
    command = '/usr/bin/open';
    args = [url];
  } else if (platform === 'linux') {
    command = 'xdg-open';
    args = [url];
  } else if (platform === 'win32') {
    const systemRoot = process.env.SystemRoot;
    if (!systemRoot) throw Error('Windows SystemRoot is unavailable.');
    command = join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    // Keep the path out of the PowerShell program. Invoke the registered HTML handler.
    args = ['-NoProfile', '-NonInteractive', '-Command',
      "$ErrorActionPreference = 'Stop'; Invoke-Item -LiteralPath $env:CONTEXTCANVAS_REPORT"];
    env = {...process.env, CONTEXTCANVAS_REPORT: path};
  } else {
    throw Error(`Browser opening is unavailable on ${platform}.`);
  }

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {env, stdio: 'ignore', detached: true, windowsHide: true});
    // Some desktop launchers stay alive for the lifetime of the browser. Wait briefly
    // for an immediate failure, then let the CLI exit independently.
    const timer = setTimeout(() => {
      child.unref();
      resolve();
    }, 2500);
    child.once('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('exit', (code, signal) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(Error(`${command} exited with ${signal || `status ${code}`}.`));
    });
  });
}

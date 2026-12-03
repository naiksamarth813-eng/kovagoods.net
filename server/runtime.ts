import fs from 'node:fs';
import path from 'node:path';

export interface StaticModeOptions {
  nodeEnv?: string;
  npmLifecycleEvent?: string;
  execArgv?: string[];
  hasDistBuild: boolean;
  kService?: string;
}

export interface ServerPortOptions {
  defaultAppPort?: string;
  nginxPort?: string;
}

function parseValidPort(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return null;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535 ? parsed : null;
}

export function hasExplicitPortFlag(argv: string[] = []): boolean {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && i + 1 < argv.length && parseValidPort(argv[i + 1]) !== null) {
      return true;
    }
    if (arg.startsWith('--port=') && parseValidPort(arg.slice('--port='.length)) !== null) {
      return true;
    }
  }
  return false;
}

export function resolveServerPort(
  envPort: string | undefined,
  argv: string[] = [],
  options: ServerPortOptions = {}
): number {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && i + 1 < argv.length) {
      const parsed = parseValidPort(argv[i + 1]);
      if (parsed !== null) {
        return parsed;
      }
    } else if (arg.startsWith('--port=')) {
      const parsed = parseValidPort(arg.slice('--port='.length));
      if (parsed !== null) {
        return parsed;
      }
    }
  }

  const parsedEnvPort = parseValidPort(envPort);
  const parsedNginxPort = parseValidPort(options.nginxPort);
  const parsedDefaultAppPort = parseValidPort(options.defaultAppPort);

  if (parsedEnvPort !== null) {
    if (
      parsedNginxPort !== null &&
      parsedDefaultAppPort !== null &&
      parsedEnvPort === parsedNginxPort &&
      parsedDefaultAppPort !== parsedEnvPort
    ) {
      return parsedDefaultAppPort;
    }
    return parsedEnvPort;
  }

  if (parsedDefaultAppPort !== null) {
    return parsedDefaultAppPort;
  }

  return 3000;
}

export function shouldServeStaticDist(options: StaticModeOptions): boolean {
  if (options.nodeEnv === 'production') {
    return true;
  }
  if (options.npmLifecycleEvent === 'dev') {
    return false;
  }
  if ((options.execArgv ?? []).some((arg) => arg.includes('tsx'))) {
    return false;
  }
  if (options.kService && options.kService.trim() !== '') {
    return true;
  }
  return options.hasDistBuild;
}

export function resolveExistingDistDir(candidates: string[]): string {
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return candidates[0] || path.resolve(process.cwd(), 'dist');
}

export function resolveWritableDir(candidates: string[], probePrefix = '.kva-write-probe'): string {
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probeFile = path.join(dir, `${probePrefix}-${process.pid}-${Date.now()}`);
      fs.writeFileSync(probeFile, '1');
      fs.unlinkSync(probeFile);
      return dir;
    } catch {
      // Try next directory candidate
    }
  }
  return candidates[candidates.length - 1];
}

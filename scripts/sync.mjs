#!/usr/bin/env node
/**
 * Multi-PC synchronization script (Windows PowerShell 5.1 & macOS/Linux compatible)
 *
 * Usage:
 *   node scripts/sync.mjs [--install] [--skip-migrate]
 *
 * Workflow:
 *   1. Git fast-forward pull (skipped safely if uncommitted local changes exist)
 *   2. Conditional npm install (when node_modules is missing, package hashes changed, or --install)
 *   3. Vercel Development env pull into .env.local (auto-links dockc/astra-tower if unlinked; never logs values)
 *   4. Conditional DB migration if package.json defines "db:migrate" (unless --skip-migrate)
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as nodeUtil from 'node:util';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const VERCEL_SCOPE = 'dockc';
const VERCEL_PROJECT = 'astra-tower';

const isWin = process.platform === 'win32';
const NPM_BIN = isWin ? 'npm.cmd' : 'npm';
const NPX_BIN = isWin ? 'npx.cmd' : 'npx';

function parseArgs(argv) {
  const flags = {
    forceInstall: false,
    skipMigrate: false,
    help: false,
  };

  for (const arg of argv) {
    if (arg === '--install') {
      flags.forceInstall = true;
    } else if (arg === '--skip-migrate') {
      flags.skipMigrate = true;
    } else if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else {
      throw new Error(`알 수 없는 옵션입니다: ${arg} (사용 가능: --install, --skip-migrate)`);
    }
  }

  return flags;
}

function quoteWinArg(arg) {
  const str = String(arg);
  if (str.length === 0) return '""';
  if (!/[\s"&|<>^()]/.test(str)) return str;
  return `"${str.replace(/"/g, '""')}"`;
}

function runCommand(bin, args = [], options = {}) {
  const { stdio = 'pipe', input } = options;
  const needsCmdShell = isWin && /\.(cmd|bat)$/i.test(bin);

  if (needsCmdShell) {
    const cmdLine = [quoteWinArg(bin), ...args.map(quoteWinArg)].join(' ');
    return spawnSync(cmdLine, {
      cwd: ROOT,
      encoding: 'utf8',
      shell: true,
      stdio,
      input,
    });
  }

  return spawnSync(bin, args, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: false,
    stdio,
    input,
  });
}

function redactSecrets(text) {
  if (!text) return '';
  return String(text)
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED]')
    .replace(/\b(sk|pk|rk|ghp|gho|github_pat|vcp|vercel|xox[baprs])_[A-Za-z0-9_-]{10,}\b/gi, '[REDACTED]')
    .replace(/([A-Z0-9_]{2,}\s*=\s*)(['"]?)[^\r\n'"]+\2/g, '$1[REDACTED]');
}

function sha256File(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const buf = fs.readFileSync(filePath);
  return createHash('sha256').update(buf).digest('hex');
}

function readPackageJson() {
  const pkgPath = path.join(ROOT, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  return JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
}

function stepGitSync() {
  console.log('\n[1/4] Git 저장소 동기화 점검...');

  const insideGit = runCommand('git', ['rev-parse', '--is-inside-work-tree']);
  if (insideGit.status !== 0) {
    console.warn('  ⚠ Git 저장소가 초기화되어 있지 않아 git pull을 건너뜁니다.');
    return;
  }

  const statusRes = runCommand('git', ['status', '--porcelain']);
  if (statusRes.status !== 0) {
    throw new Error(`git status 실패: ${redactSecrets(statusRes.stderr || statusRes.stdout).trim()}`);
  }

  if ((statusRes.stdout || '').trim().length > 0) {
    console.warn('  ⚠ 커밋되지 않은 로컬 변경사항이 감지되어 덮어쓰기 방지를 위해 git pull --ff-only를 건너뜁니다.');
    return;
  }

  const remotesRes = runCommand('git', ['remote']);
  const remotes = (remotesRes.stdout || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (remotes.length === 0) {
    console.warn('  ⚠ 연결된 Git 원격 저장소(remote)가 없어 git pull을 건너뜁니다.');
    return;
  }

  const upstreamRes = runCommand('git', ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  if (upstreamRes.status === 0) {
    const pullRes = runCommand('git', ['pull', '--ff-only']);
    if (pullRes.status !== 0) {
      throw new Error(`git pull --ff-only 실패: ${redactSecrets(pullRes.stderr || pullRes.stdout).trim()}`);
    }
    const msg = (pullRes.stdout || '').trim() || 'Already up to date.';
    console.log(`  ✓ Git 동기화 완료 (${msg.split(/\r?\n/)[0]})`);
    return;
  }

  // Fallback when current branch has no upstream configured yet
  const branchRes = runCommand('git', ['branch', '--show-current']);
  const currentBranch = (branchRes.stdout || '').trim() || 'main';
  const defaultRemote = remotes.includes('origin') ? 'origin' : remotes[0];
  const lsRemoteRes = runCommand('git', ['ls-remote', '--heads', defaultRemote, currentBranch]);

  if (lsRemoteRes.status === 0 && (lsRemoteRes.stdout || '').trim().length > 0) {
    const pullRes = runCommand('git', ['pull', '--ff-only', defaultRemote, currentBranch]);
    if (pullRes.status !== 0) {
      throw new Error(`git pull --ff-only 실패: ${redactSecrets(pullRes.stderr || pullRes.stdout).trim()}`);
    }
    console.log(`  ✓ Git 동기화 완료 (${defaultRemote}/${currentBranch})`);
  } else {
    console.log(`  ℹ 원격 브랜치(${defaultRemote}/${currentBranch})에 아직 커밋이 없어 git pull을 건너뜁니다.`);
  }
}

function stepInstallDependencies(beforeHashes, forceInstall) {
  console.log('\n[2/4] 의존성 변경 여부 확인...');

  const nodeModulesDir = path.join(ROOT, 'node_modules');
  const afterHashes = {
    pkg: sha256File(path.join(ROOT, 'package.json')),
    lock: sha256File(path.join(ROOT, 'package-lock.json')),
  };

  const missingNodeModules = !fs.existsSync(nodeModulesDir);
  const hashChanged =
    beforeHashes.pkg !== afterHashes.pkg || beforeHashes.lock !== afterHashes.lock;

  if (!forceInstall && !missingNodeModules && !hashChanged) {
    console.log('  ✓ 의존성 변경 없음 (node_modules 유지, npm install 건너뜀)');
    return;
  }

  const reason = forceInstall
    ? '--install 플래그 지정'
    : missingNodeModules
      ? 'node_modules 폴더 없음'
      : 'package.json / package-lock.json 해시 변경 감지';

  console.log(`  → npm install 실행 중 (${reason})...`);
  const installRes = runCommand(NPM_BIN, ['install'], { stdio: 'inherit' });
  if (installRes.status !== 0) {
    throw new Error(`npm install 실패 (exit code: ${installRes.status ?? 'unknown'})`);
  }
  console.log('  ✓ 의존성 설치 완료');
}

function stepVercelEnvPull() {
  console.log('\n[3/4] Vercel Development 환경변수 동기화...');

  const whoamiRes = runCommand(NPX_BIN, ['vercel', 'whoami']);
  if (whoamiRes.status !== 0) {
    throw new Error(
      `Vercel 로그인이 필요합니다. 먼저 'npx.cmd vercel login'을 실행해주세요. (${redactSecrets(whoamiRes.stderr).trim()})`
    );
  }
  const vercelUser = (whoamiRes.stdout || '').trim().split(/\r?\n/).pop() || 'authenticated';
  console.log(`  ✓ Vercel 인증 확인 (${vercelUser})`);

  const projectJsonPath = path.join(ROOT, '.vercel', 'project.json');
  if (!fs.existsSync(projectJsonPath)) {
    console.log(`  → .vercel/project.json 없음 — Vercel 프로젝트(${VERCEL_SCOPE}/${VERCEL_PROJECT}) 자동 연결 중...`);
    const linkRes = runCommand(NPX_BIN, [
      'vercel',
      'link',
      '--yes',
      '--scope',
      VERCEL_SCOPE,
      '--project',
      VERCEL_PROJECT,
    ]);
    if (linkRes.status !== 0) {
      throw new Error(
        `vercel link 실패: ${redactSecrets(linkRes.stderr || linkRes.stdout).trim()}`
      );
    }
    console.log(`  ✓ Vercel 프로젝트 연결 완료 (${VERCEL_SCOPE}/${VERCEL_PROJECT})`);
  }

  const pullRes = runCommand(NPX_BIN, [
    'vercel',
    'env',
    'pull',
    '.env.local',
    '--environment',
    'development',
    '--yes',
    '--scope',
    VERCEL_SCOPE,
  ]);

  if (pullRes.status !== 0) {
    throw new Error(
      `vercel env pull 실패: ${redactSecrets(pullRes.stderr || pullRes.stdout).trim()}`
    );
  }

  try {
    const pJsonPath = path.join(ROOT, '.vercel', 'project.json');
    const envLocalPath = path.join(ROOT, '.env.local');
    if (fs.existsSync(pJsonPath) && fs.existsSync(envLocalPath)) {
      const info = JSON.parse(fs.readFileSync(pJsonPath, 'utf8'));
      if (info?.projectId) {
        const normalized = fs
          .readFileSync(envLocalPath, 'utf8')
          .replace(/^\uFEFF/, '')
          .replace(/\r\n/g, '\n')
          .replace(/\r/g, '\n');
        const parsed = typeof nodeUtil.parseEnv === 'function' ? nodeUtil.parseEnv(normalized) : {};
        const excludedRe = /^(VERCEL$|VERCEL_|TURBO_|NX_|TURSO_|BLOB_|POSTGRES_|KV_)/i;
        const validRe = /^[A-Za-z_][A-Za-z0-9_]*$/;
        const keyHashes = {};
        for (const [rk, rv] of Object.entries(parsed)) {
          const k = rk.trim();
          const v = String(rv ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '');
          if (!k || excludedRe.test(k) || !v.trim() || !validRe.test(k)) continue;
          keyHashes[k] = createHash('sha256').update(`${k}\0${v}`, 'utf8').digest('hex');
        }
        fs.writeFileSync(
          path.join(ROOT, '.vercel', '.env-sync-cache.json'),
          `${JSON.stringify(
            {
              version: 1,
              projectBinding: `${info.orgId || ''}:${info.projectId}`,
              envFile: '.env.local',
              updatedAt: new Date().toISOString(),
              keyHashes,
            },
            null,
            2
          )}\n`,
          { encoding: 'utf8', mode: 0o600 }
        );
      }
    }
  } catch {
    // non-fatal
  }

  console.log('  ✓ .env.local 갱신 완료 (environment: development, 비밀 값 비노출)');
}

function stepDbMigrate(skipMigrate) {
  console.log('\n[4/4] DB 마이그레이션 확인...');

  const pkg = readPackageJson();
  const hasMigrateScript = Boolean(pkg && pkg.scripts && pkg.scripts['db:migrate']);

  if (!hasMigrateScript) {
    console.log('  ✓ package.json에 db:migrate 스크립트가 없어 건너뜁니다.');
    return;
  }

  if (skipMigrate) {
    console.log('  ℹ --skip-migrate 플래그가 지정되어 db:migrate를 건너뜁니다.');
    return;
  }

  console.log('  → npm run db:migrate 실행 중...');
  const migrateRes = runCommand(NPM_BIN, ['run', 'db:migrate'], { stdio: 'inherit' });
  if (migrateRes.status !== 0) {
    throw new Error(`db:migrate 실행 실패 (exit code: ${migrateRes.status ?? 'unknown'})`);
  }
  console.log('  ✓ DB 마이그레이션 완료');
}

function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help) {
    console.log('Usage: node scripts/sync.mjs [--install] [--skip-migrate]');
    process.exit(0);
  }

  console.log(`=== [${VERCEL_SCOPE}/${VERCEL_PROJECT}] 멀티 PC 동기화 시작 ===`);

  const beforeHashes = {
    pkg: sha256File(path.join(ROOT, 'package.json')),
    lock: sha256File(path.join(ROOT, 'package-lock.json')),
  };

  stepGitSync();
  stepInstallDependencies(beforeHashes, flags.forceInstall);
  stepVercelEnvPull();
  stepDbMigrate(flags.skipMigrate);

  console.log('\n=== 동기화 완료 ===');
}

try {
  main();
} catch (err) {
  const safeMessage = redactSecrets(err instanceof Error ? err.message : String(err));
  console.error(`\n[sync 오류] ${safeMessage}`);
  process.exit(1);
}

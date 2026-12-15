#!/usr/bin/env node
/**
 * Safe Vercel Development Environment Variable Uploader
 *
 * Usage:
 *   node scripts/env-push.mjs [--dry-run] [--file <path>]
 *
 * Guarantees:
 *   1. Strips UTF-8 BOM, parses via util.parseEnv (with fallback), normalizes CRLF,
 *      and pipes values exclusively via stdin (`input: value`) to prevent CLI leak & `\r\n` pollution.
 *   2. Automatically excludes empty values and system prefixes:
 *      VERCEL, VERCEL_*, TURBO_*, NX_*, TURSO_*, BLOB_*, POSTGRES_*, KV_*
 *   3. Queries `vercel env list --json --scope dockc` and protects keys shared with
 *      Production or Preview (`skippedProtected`).
 *   4. Updates existing Development-only keys with `--force`; sets `--type config`
 *      for `NEXT_PUBLIC_*` and `VITE_*` keys.
 *   5. Masks all secret values and token patterns as `[REDACTED]` across all output/error logs;
 *      prints only key names and counts.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as nodeUtil from 'node:util';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const VERCEL_SCOPE = 'dockc';
const VERCEL_PROJECT = 'astra-tower';

const isWin = process.platform === 'win32';
const NPX_BIN = isWin ? 'npx.cmd' : 'npx';

const EXCLUDED_KEY_REGEX = /^(VERCEL$|VERCEL_|TURBO_|NX_|TURSO_|BLOB_|POSTGRES_|KV_)/i;
const PUBLIC_CONFIG_KEY_REGEX = /^(NEXT_PUBLIC_|VITE_)/;
const VALID_ENV_KEY_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;

const knownSecrets = new Set();

function registerSecret(val) {
  if (typeof val !== 'string') return;
  const trimmed = val.trim();
  if (trimmed.length >= 3) {
    knownSecrets.add(val);
    knownSecrets.add(trimmed);
    const jsonEscaped = JSON.stringify(trimmed).slice(1, -1);
    if (jsonEscaped.length >= 3) knownSecrets.add(jsonEscaped);
  }
}

function redact(input) {
  if (!input) return '';
  let out = String(input);

  // Replace any known secret values (longest first to avoid partial residue)
  const secrets = Array.from(knownSecrets).sort((a, b) => b.length - a.length);
  for (const secret of secrets) {
    if (secret && out.includes(secret)) {
      out = out.split(secret).join('[REDACTED]');
    }
  }

  // Mask common token, JWT, Bearer, JSON value, and KEY=VALUE patterns
  out = out
    .replace(/"value"\s*:\s*"(?:\\.|[^"\\])*"/gi, '"value":"[REDACTED]"')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED]')
    .replace(/\b(sk|pk|rk|ghp|gho|github_pat|vcp|vercel|AIza|xox[baprs])[A-Za-z0-9_-]{10,}\b/g, '[REDACTED]')
    .replace(/([A-Z0-9_]{2,}\s*=\s*)(['"]?)[^\r\n'"]+\2/g, '$1[REDACTED]');

  return out;
}

function parseArgs(argv) {
  const options = {
    dryRun: false,
    force: false,
    file: '.env.local',
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--file') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('--file 옵션 뒤에 파일 경로를 지정해주세요.');
      }
      options.file = next;
      i += 1;
    } else if (arg.startsWith('--file=')) {
      const val = arg.slice('--file='.length).trim();
      if (!val) {
        throw new Error('--file 옵션에 유효한 파일 경로를 지정해주세요.');
      }
      options.file = val;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`알 수 없는 옵션입니다: ${arg} (사용 가능: --dry-run, --file <path>)`);
    }
  }

  return options;
}

function quoteWinArg(arg) {
  const str = String(arg);
  if (str.length === 0) return '""';
  if (!/[\s"&|<>^()]/.test(str)) return str;
  return `"${str.replace(/"/g, '""')}"`;
}

function runCommand(bin, args = [], options = {}) {
  const { input } = options;
  const needsCmdShell = isWin && /\.(cmd|bat)$/i.test(bin);

  if (needsCmdShell) {
    const cmdLine = [quoteWinArg(bin), ...args.map(quoteWinArg)].join(' ');
    return spawnSync(cmdLine, {
      cwd: ROOT,
      encoding: 'utf8',
      shell: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      input,
    });
  }

  return spawnSync(bin, args, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: false,
    stdio: ['pipe', 'pipe', 'pipe'],
    input,
  });
}

function fallbackParseEnv(content) {
  const result = {};
  const lines = content.split('\n');

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const normalized = trimmed.startsWith('export ')
      ? trimmed.slice('export '.length).trim()
      : trimmed;

    const eqIdx = normalized.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = normalized.slice(0, eqIdx).trim();
    if (!key) continue;

    let value = normalized.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2) ||
      (value.startsWith('`') && value.endsWith('`') && value.length >= 2)
    ) {
      const quote = value[0];
      value = value.slice(1, -1);
      if (quote === '"') {
        value = value
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');
      }
    } else {
      const commentIdx = value.indexOf(' #');
      if (commentIdx >= 0) {
        value = value.slice(0, commentIdx).trim();
      }
    }

    result[key] = value;
  }

  return result;
}

function parseEnvFile(filePath) {
  const rawBytes = fs.readFileSync(filePath, 'utf8');
  // Strip UTF-8 BOM and normalize Windows CRLF to LF before parsing
  const normalized = rawBytes
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const parsed =
    typeof nodeUtil.parseEnv === 'function'
      ? nodeUtil.parseEnv(normalized)
      : fallbackParseEnv(normalized);

  const cleaned = {};
  for (const [rawKey, rawVal] of Object.entries(parsed)) {
    const key = rawKey.trim();
    const val = String(rawVal ?? '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '');
    registerSecret(val);
    cleaned[key] = val;
  }

  return cleaned;
}

function ensureVercelReady() {
  const whoami = runCommand(NPX_BIN, ['vercel', 'whoami']);
  if (whoami.status !== 0) {
    throw new Error(
      `Vercel 로그인이 필요합니다. 먼저 'npx.cmd vercel login'을 실행해주세요. (${redact(whoami.stderr).trim()})`
    );
  }

  const projectJsonPath = path.join(ROOT, '.vercel', 'project.json');
  if (!fs.existsSync(projectJsonPath)) {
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
      throw new Error(`vercel link 실패: ${redact(linkRes.stderr || linkRes.stdout).trim()}`);
    }
  }
}

function extractTargets(entry) {
  const raw =
    entry?.target ??
    entry?.targets ??
    entry?.environment ??
    entry?.environments ??
    [];
  const arr = Array.isArray(raw) ? raw : [raw];
  return arr
    .filter((item) => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().toLowerCase());
}

function fetchExistingVercelEnvs() {
  const listRes = runCommand(NPX_BIN, [
    'vercel',
    'env',
    'list',
    '--json',
    '--scope',
    VERCEL_SCOPE,
  ]);

  if (listRes.status !== 0) {
    throw new Error(
      `vercel env list 조회 실패: ${redact(listRes.stderr || listRes.stdout).trim()}`
    );
  }

  const stdout = listRes.stdout || '';
  const firstBrace = stdout.search(/[\[{]/);
  if (firstBrace < 0) {
    return [];
  }

  let parsed;
  try {
    parsed = JSON.parse(stdout.slice(firstBrace));
  } catch {
    throw new Error('vercel env list --json 응답을 파싱하지 못했습니다.');
  }

  const entries = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.envs)
      ? parsed.envs
      : Array.isArray(parsed?.data)
        ? parsed.data
        : [];

  for (const entry of entries) {
    if (typeof entry?.value === 'string') {
      registerSecret(entry.value);
    }
  }

  return entries;
}

function uploadDevEnvKey(key, value, { force, isPublicConfig }) {
  if (!VALID_ENV_KEY_REGEX.test(key)) {
    throw new Error(`유효하지 않은 환경변수 키 이름입니다: ${key}`);
  }

  const args = [
    'vercel',
    'env',
    'add',
    key,
    '--environment',
    'development',
    '--yes',
    '--scope',
    VERCEL_SCOPE,
  ];

  if (force) {
    args.push('--force');
  }
  if (isPublicConfig) {
    args.push('--type', 'config');
  }

  // Pass secret value strictly via stdin to avoid CLI exposure and Windows CRLF injection
  const res = runCommand(NPX_BIN, args, { input: value });
  if (res.status !== 0) {
    throw new Error(
      `키 '${key}' 업로드 실패: ${redact(res.stderr || res.stdout).trim()}`
    );
  }
}

function formatKeyList(keys) {
  return keys.length > 0 ? keys.join(', ') : '(없음)';
}

const CACHE_REL_PATH = path.join('.vercel', '.env-sync-cache.json');

function computeEnvKeyHash(key, value) {
  const clean = String(value ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '');
  return createHash('sha256').update(`${key}\0${clean}`, 'utf8').digest('hex');
}

function readProjectBinding() {
  const p = path.join(ROOT, '.vercel', 'project.json');
  if (!fs.existsSync(p)) return null;
  try {
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    return j?.projectId ? `${j.orgId || ''}:${j.projectId}` : null;
  } catch {
    return null;
  }
}

function readEnvHashCache(envRelFile) {
  const binding = readProjectBinding();
  if (!binding) return null;
  const cachePath = path.join(ROOT, CACHE_REL_PATH);
  if (!fs.existsSync(cachePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    if (
      parsed?.version === 1 &&
      parsed?.projectBinding === binding &&
      parsed?.envFile === envRelFile &&
      parsed?.keyHashes &&
      typeof parsed.keyHashes === 'object'
    ) {
      return parsed.keyHashes;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeEnvHashCache(envRelFile, keyHashes) {
  const binding = readProjectBinding();
  if (!binding) return;
  const cachePath = path.join(ROOT, CACHE_REL_PATH);
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(
    cachePath,
    `${JSON.stringify(
      {
        version: 1,
        projectBinding: binding,
        envFile: envRelFile,
        updatedAt: new Date().toISOString(),
        keyHashes,
      },
      null,
      2
    )}\n`,
    { encoding: 'utf8', mode: 0o600 }
  );
}

function fetchRemoteDevelopmentValues() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-env-diff-'));
  const tmpFile = path.join(tmpDir, '.env.development.tmp');
  try {
    const res = runCommand(NPX_BIN, [
      'vercel',
      'env',
      'pull',
      tmpFile,
      '--environment',
      'development',
      '--yes',
      '--scope',
      VERCEL_SCOPE,
    ]);
    if (res.status !== 0 || !fs.existsSync(tmpFile)) return null;
    return parseEnvFile(tmpFile);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log('Usage: node scripts/env-push.mjs [--dry-run] [--force] [--file <path>]');
    process.exit(0);
  }

  const targetFilePath = path.resolve(ROOT, options.file);
  const displayFile = (path.relative(ROOT, targetFilePath) || options.file).replace(/\\/g, '/');
  const modeLabel = options.dryRun ? '[DRY-RUN] ' : '';

  console.log(`=== ${modeLabel}[${VERCEL_SCOPE}/${VERCEL_PROJECT}] Development 환경변수 업로드 ===`);
  console.log(`대상 파일: ${displayFile}`);

  if (!fs.existsSync(targetFilePath)) {
    console.log('  ℹ 대상 환경변수 파일이 존재하지 않아 업로드할 항목이 없습니다.');
    return;
  }

  const envMap = parseEnvFile(targetFilePath);
  const skippedExcluded = [];
  const candidateEntries = [];
  const localHashes = {};

  for (const [key, value] of Object.entries(envMap)) {
    if (!key || EXCLUDED_KEY_REGEX.test(key) || value.trim().length === 0 || !VALID_ENV_KEY_REGEX.test(key)) {
      if (key) skippedExcluded.push(key);
      continue;
    }
    candidateEntries.push([key, value]);
    localHashes[key] = computeEnvKeyHash(key, value);
  }

  if (candidateEntries.length === 0) {
    console.log('  ℹ 업로드할 사용자 환경변수가 없습니다.');
    return;
  }

  if (!options.force) {
    const cachedHashes = readEnvHashCache(displayFile);
    if (
      cachedHashes &&
      candidateEntries.every(([key]) => cachedHashes[key] && cachedHashes[key] === localHashes[key])
    ) {
      console.log(
        `  ✓ [빠른 통과] 변경된 환경변수 없음 (캐시 ${candidateEntries.length}개 키 일치 — Vercel 업로드 생략)`
      );
      return;
    }
  }

  ensureVercelReady();
  const existingEntries = fetchExistingVercelEnvs();
  const remoteDevEnv = fetchRemoteDevelopmentValues();

  const added = [];
  const updated = [];
  const unchanged = [];
  const skippedProtected = [];
  const nextCacheHashes = { ...(readEnvHashCache(displayFile) || {}) };

  for (const [key, value] of candidateEntries) {
    const matching = existingEntries.filter((entry) => entry?.key === key);
    const hasAnyDev = matching.some((entry) => extractTargets(entry).includes('development'));

    if (
      !options.force &&
      hasAnyDev &&
      remoteDevEnv &&
      Object.prototype.hasOwnProperty.call(remoteDevEnv, key) &&
      remoteDevEnv[key] === value
    ) {
      unchanged.push(key);
      nextCacheHashes[key] = localHashes[key];
      continue;
    }

    const isSharedProtected = matching.some((entry) => {
      const targets = extractTargets(entry);
      return (
        targets.includes('development') &&
        targets.some((t) => t === 'production' || t === 'preview')
      );
    });

    if (isSharedProtected) {
      skippedProtected.push(key);
      delete nextCacheHashes[key];
      continue;
    }

    const hasDevOnly = matching.some((entry) => {
      const targets = extractTargets(entry);
      return targets.length === 1 && targets[0] === 'development';
    });

    const isPublicConfig = PUBLIC_CONFIG_KEY_REGEX.test(key);

    if (!options.dryRun) {
      uploadDevEnvKey(key, value, {
        force: hasDevOnly,
        isPublicConfig,
      });
      nextCacheHashes[key] = localHashes[key];
    }

    if (hasDevOnly) {
      updated.push(key);
    } else {
      added.push(key);
    }
  }

  if (!options.dryRun) {
    writeEnvHashCache(displayFile, nextCacheHashes);
  }

  console.log(`\n[요약] ${options.dryRun ? '(실제 업로드 미수행 — 시뮬레이션 결과)' : '(Vercel Development 반영 완료)'}`);
  console.log(`  - 추가됨 (added) [${added.length}개]: ${formatKeyList(added)}`);
  console.log(`  - 갱신됨 (updated) [${updated.length}개]: ${formatKeyList(updated)}`);
  console.log(`  - 변경 없음 (unchanged) [${unchanged.length}개]`);
  console.log(`  - 보호됨 (skippedProtected — Production/Preview 공유 키) [${skippedProtected.length}개]: ${formatKeyList(skippedProtected)}`);
  console.log(`  - 제외됨 (skippedExcluded — 시스템 키/빈 값) [${skippedExcluded.length}개]: ${formatKeyList(skippedExcluded)}`);
}

try {
  main();
} catch (err) {
  const safeMsg = redact(err instanceof Error ? err.message : String(err));
  console.error(`\n[env:push 오류] ${safeMsg}`);
  process.exit(1);
}

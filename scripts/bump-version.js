#!/usr/bin/env node
/**
 * 노드라인 (Nodeline) 전역 버전 동기화 / SemVer 범프 스크립트 (ADR D-32)
 * 정책:
 *   - MAJOR (X.0.0): 대규모 개편 / 대형 확장 / 세이브 비호환 변경 (MINOR·PATCH -> 0)
 *   - MINOR (x.Y.0): 기존 시스템 리워크(Rework) 또는 주요 기능 개편 (PATCH -> 0 초기화)
 *   - PATCH (x.y.Z): 버그 수정, 핫픽스, 자잘한 UX/문구/밸런스 보완
 *
 * 사용법:
 *   node scripts/bump-version.js patch      # 1.1.2 -> 1.1.3
 *   node scripts/bump-version.js minor      # 1.1.2 -> 1.2.0 (PATCH 0 초기화)
 *   node scripts/bump-version.js major      # 1.1.2 -> 2.0.0 (MINOR·PATCH 0 초기화)
 *   node scripts/bump-version.js 1.1.2      # 지정 버전으로 전역 동기화
 *   node scripts/bump-version.js --check    # 모든 파일 버전 일치 여부 검사
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function writeText(relPath, content) {
  fs.writeFileSync(path.join(ROOT, relPath), content, 'utf8');
}

function getCurrentVersion() {
  const pkg = JSON.parse(readText('package.json'));
  if (!SEMVER_RE.test(pkg.version)) {
    throw new Error(`Invalid current version in package.json: ${pkg.version}`);
  }
  return pkg.version;
}

function computeNextVersion(current, arg) {
  const [, majStr, minStr, patStr] = current.match(SEMVER_RE);
  const maj = Number(majStr);
  const min = Number(minStr);
  const pat = Number(patStr);

  if (arg === 'patch') return `${maj}.${min}.${pat + 1}`;
  if (arg === 'minor') return `${maj}.${min + 1}.0`;
  if (arg === 'major') return `${maj + 1}.0.0`;
  if (SEMVER_RE.test(arg)) return arg;

  throw new Error(`Invalid bump target "${arg}". Use patch | minor | major | X.Y.Z | --check`);
}

const TARGETS = [
  {
    file: 'package.json',
    rules: [
      { regex: /("version"\s*:\s*")(\d+\.\d+\.\d+)(")/g, replace: (v) => `$1${v}$3` }
    ]
  },
  {
    file: 'web/package.json',
    rules: [
      { regex: /("version"\s*:\s*")(\d+\.\d+\.\d+)(")/g, replace: (v) => `$1${v}$3` }
    ]
  },
  {
    file: 'web/manifest.webmanifest',
    rules: [
      { regex: /("version"\s*:\s*")(\d+\.\d+\.\d+)(")/g, replace: (v) => `$1${v}$3` }
    ]
  },
  {
    file: 'web/index.html',
    rules: [
      { regex: /(<title>노드라인 \(Nodeline\) v)(\d+\.\d+\.\d+)(<\/title>)/g, replace: (v) => `$1${v}$3` },
      { regex: /(<meta name="version" content=")(\d+\.\d+\.\d+)(">)/g, replace: (v) => `$1${v}$3` },
      { regex: /(<span class="modal-version-badge font-mono">v)(\d+\.\d+\.\d+)(<\/span>)/g, replace: (v) => `$1${v}$3` }
    ]
  },
  {
    file: 'web/game.js',
    rules: [
      { regex: /(\* 노드라인 \(Nodeline\) v)(\d+\.\d+\.\d+)/g, replace: (v) => `$1${v}` },
      { regex: /(const APP_VERSION\s*=\s*')(\d+\.\d+\.\d+)(';)/g, replace: (v) => `$1${v}$3` }
    ]
  },
  {
    file: 'web/server.js',
    rules: [
      { regex: /(const APP_VERSION\s*=\s*')(\d+\.\d+\.\d+)(';)/g, replace: (v) => `$1${v}$3` }
    ]
  },
  {
    file: 'project.godot',
    rules: [
      { regex: /(config\/version=")(\d+\.\d+\.\d+)(")/g, replace: (v) => `$1${v}$3` }
    ]
  },
  {
    file: 'export_presets.cfg',
    rules: [
      { regex: /(application\/file_version=")(\d+\.\d+\.\d+)(\.0")/g, replace: (v) => `$1${v}$3` },
      { regex: /(application\/product_version=")(\d+\.\d+\.\d+)(\.0")/g, replace: (v) => `$1${v}$3` }
    ]
  },
  {
    file: 'data/balance/game_config.gd',
    rules: [
      { regex: /(const APP_VERSION\s*:=\s*")(\d+\.\d+\.\d+)(")/g, replace: (v) => `$1${v}$3` }
    ]
  },
  {
    file: 'app/infrastructure/persistence/save_manager.gd',
    rules: [
      { regex: /(const GAME_VERSION\s*:=\s*")(\d+\.\d+\.\d+)(")/g, replace: (v) => `$1${v}$3` }
    ]
  },
  {
    file: 'docs/PRD.md',
    rules: [
      { regex: /(\*\*노드라인 \(Nodeline\)\*\* `v)(\d+\.\d+\.\d+)(`)/g, replace: (v) => `$1${v}$3` }
    ]
  },
  {
    file: 'README.md',
    rules: [
      { regex: /(# 노드라인 \(Nodeline\) `v)(\d+\.\d+\.\d+)(`)/g, replace: (v) => `$1${v}$3` }
    ]
  }
];

function checkAll(expectedVersion) {
  let ok = true;
  for (const target of TARGETS) {
    const text = readText(target.file);
    for (const rule of target.rules) {
      rule.regex.lastIndex = 0;
      const matches = [...text.matchAll(rule.regex)];
      if (matches.length === 0) {
        console.error(`[FAIL] ${target.file}: pattern not found (${rule.regex})`);
        ok = false;
        continue;
      }
      for (const m of matches) {
        if (m[2] !== expectedVersion) {
          console.error(`[FAIL] ${target.file}: expected ${expectedVersion}, found ${m[2]}`);
          ok = false;
        }
      }
    }
  }
  if (!ok) process.exit(1);
  console.log(`[OK] All ${TARGETS.length} files synchronized at v${expectedVersion}`);
}

function applyAll(nextVersion) {
  for (const target of TARGETS) {
    let text = readText(target.file);
    let ruleHits = 0;
    for (const rule of target.rules) {
      rule.regex.lastIndex = 0;
      const matches = [...text.matchAll(rule.regex)];
      if (matches.length === 0) {
        throw new Error(`Pattern not found in ${target.file}: ${rule.regex}`);
      }
      text = text.replace(rule.regex, rule.replace(nextVersion));
      ruleHits += matches.length;
    }
    writeText(target.file, text);
    console.log(`Updated ${target.file} (${ruleHits} occurrence${ruleHits > 1 ? 's' : ''}) -> v${nextVersion}`);
  }
}

function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.error('Usage: node scripts/bump-version.js <patch|minor|major|X.Y.Z|--check>');
    process.exit(1);
  }

  const current = getCurrentVersion();
  if (arg === '--check') {
    checkAll(current);
    return;
  }

  const next = computeNextVersion(current, arg);
  console.log(`Bumping Nodeline version: v${current} -> v${next}`);
  applyAll(next);
  checkAll(next);
}

main();

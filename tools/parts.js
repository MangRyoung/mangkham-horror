#!/usr/bin/env node
/* 12-19 망령 「자잘한 정리 진행하고」(room/state.js 가 7,800줄): 큰 파일을 조각으로 나눠 고친다 — 웹툴(oremas) tools/parts.js 와 같은 방식.
   · 고치는 곳은 조각(room/state/04_effects.js 등)이다. 합친 파일(room/state.js)은 이 스크립트가 만든다 — 직접 고치지 않는다.
   · 조각은 이름 순서대로 그대로 이어 붙일 뿐이다. 조각 하나는 온전한 js 가 아닐 수 있다(첫 조각이 함수를 열고 마지막 조각이 닫는다).
   · 쓰는 법:  node tools/parts.js          조각 → 합친 파일 (고친 뒤 · push 전에 꼭)
               node tools/parts.js --check  합친 파일이 조각과 맞는지만 본다 (다르면 오류로 끝난다)
               node tools/parts.js --split  합친 파일 → 조각 (합친 파일을 통째로 정렬했을 때만)
   · 조각의 첫 줄은 「── 조각 이름.js — 설명 ──」 꼴의 주석이다(지우지 않는다 — --split 이 자르는 자리).
   · 새 조각은 폴더에 번호 붙은 파일을 더한다(첫 줄에 같은 꼴의 표시). 문장 중간에서 자르지 않는다. 한 조각이 4,000줄을 넘기면 가른다. */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TARGETS = [
  { out: 'room/state.js', dir: 'room/state' },
  { out: 'room/table.js', dir: 'room/table' },
  { out: 'js/auto.js', dir: 'js/auto' },
];
const MARK = /^[ \t]*\/\* ── 조각 (\d+_[A-Za-z0-9_]+\.js) — .* ── \*\/$/;
const PART_FILE = /^\d+_.*\.js$/;

function banner(dir) {
  return `/* ⚠ 만들어지는 파일 — ${dir}/ 의 조각을 고치고 \`node tools/parts.js\` 로 다시 만든다. 이 파일을 직접 고치면 다음에 만들 때 사라진다. */\n`;
}

function partNames(dir) {
  return fs
    .readdirSync(path.join(ROOT, dir))
    .filter((file) => PART_FILE.test(file))
    .sort();
}

function joined(target) {
  const names = partNames(target.dir);
  const body = names.map((name) => fs.readFileSync(path.join(ROOT, target.dir, name), 'utf8')).join('');
  return { names, text: banner(target.dir) + body };
}

/* 합친 파일을 조각 표시 줄에서 잘라 조각으로 되돌린다. */
function split(target) {
  const lines = fs.readFileSync(path.join(ROOT, target.out), 'utf8').split('\n');
  if (/^\/\* ⚠ 만들어지는 파일/.test(lines[0])) {
    lines.shift();
  }
  const parts = [];
  let current = null;
  lines.forEach((line) => {
    const found = line.match(MARK);
    if (found) {
      current = { name: found[1], lines: [] };
      parts.push(current);
    }
    if (!current) {
      throw new Error(target.out + ': 첫 줄이 조각 표시가 아니에요');
    }
    current.lines.push(line);
  });
  if (partNames(target.dir).join() !== parts.map((part) => part.name).join()) {
    throw new Error(target.out + ': 조각 표시가 폴더의 조각과 달라요 — ' + parts.map((part) => part.name).join());
  }
  parts.forEach((part, index) => {
    const tail = index < parts.length - 1 ? '\n' : '';
    fs.writeFileSync(path.join(ROOT, target.dir, part.name), part.lines.join('\n') + tail);
  });
  console.log(`되돌림 ${target.out} → ${target.dir}/ ${parts.length} 조각`);
}

function checkOne(target) {
  const { names, text } = joined(target);
  const file = path.join(ROOT, target.out);
  const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (now !== text) {
    console.error(`✗ ${target.out} 가 조각과 달라요 — 합친 파일을 직접 고쳤거나 만들기를 빼먹었어요`);
    return false;
  }
  console.log(`✓ ${target.out} (${names.length} 조각)`);
  return true;
}

function buildOne(target) {
  const { names, text } = joined(target);
  try {
    new Function(text);
  } catch (error) {
    console.error(`✗ ${target.out} 문법 오류: ${error.message} — 저장하지 않았어요`);
    return false;
  }
  const file = path.join(ROOT, target.out);
  const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (now !== text) {
    fs.writeFileSync(file, text);
  }
  console.log(`${now !== text ? '만듦' : '그대로'} ${target.out} ← ${target.dir}/ ${names.length} 조각 · ${(Buffer.byteLength(text) / 1024) | 0}KB`);
  return true;
}

if (process.argv.includes('--split')) {
  TARGETS.forEach(split);
}
const run = process.argv.includes('--check') ? checkOne : buildOne;
const results = TARGETS.map(run);
process.exit(results.every(Boolean) ? 0 : 1);

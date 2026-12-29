import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classify, GateError } from '../../scripts/gate/classify.ts';

const P = 'openspec/changes/add-x/proposal.md';
const T = 'openspec/changes/add-x/tasks.md';
const A = 'openspec/changes/archive/2026-01-01-add-x/tasks.md';

const accepts: [string, string[], object, object][] = [
  ['只有變更資料夾', [P, T], {}, { type: 'plan', change: 'add-x' }],
  ['程式碼加任務勾選', ['src/a.ts', T], {}, { type: 'impl', change: 'add-x' }],
  ['由說明關聯變更（CRLF）', ['src/a.ts'], { body: 'hi\r\nOpenSpec-Change: add-x\r\n' }, { type: 'impl', change: 'add-x' }],
  ['程式碼加相依套件', ['src/a.ts', T, 'package.json'], {}, { type: 'impl', change: 'add-x' }],
  ['封存', [A, T, 'openspec/specs/x/spec.md'], {}, { type: 'archive', change: 'add-x' }],
  ['治理檔', ['.github/CODEOWNERS', 'openspec/config.yaml', 'docs/a.md'], {}, { type: 'governance', change: '' }],
  ['只有文件', ['README.md'], {}, { type: 'governance', change: '' }],
  ['Git 設定檔', ['.gitignore', '.gitattributes'], {}, { type: 'governance', change: '' }],
];
for (const [name, files, opts, expected] of accepts) test(`放行：${name}`, () => assert.deepEqual(classify(files, opts), expected));

const rejects: [string, string[], object, RegExp][] = [
  ['空 PR', [], {}, /無任何變更/],
  ['同時改兩個變更', [P, 'openspec/changes/add-y/proposal.md'], {}, /不可同時改動多個變更/],
  ['掛 plan 標籤卻夾帶程式碼', [P, 'src/a.ts'], { labels: ['openspec:plan'] }, /夾帶/],
  ['Impl 直接改主規格', ['src/a.ts', T, 'openspec/specs/x/spec.md'], {}, /Archive PR/],
  ['Impl 偷改閘門腳本', ['src/a.ts', T, 'scripts/gate/cli.ts'], {}, /治理檔必須獨立/],
  ['Impl 偷改 workflow', ['src/a.ts', T, '.github/workflows/openspec-gate.yml'], {}, /治理檔必須獨立/],
  ['Plan 偷改 schema', [P, 'openspec/schemas/gh600-governed/schema.yaml'], {}, /治理檔必須獨立/],
  ['Impl 夾帶 Git 設定檔', ['src/a.ts', T, '.gitattributes'], {}, /治理檔必須獨立/],
  ['封存夾帶相依套件', [A, T, 'package.json'], {}, /Archive PR/],
  ['程式碼未關聯變更', ['src/a.ts'], { body: 'no link' }, /須關聯/],
  ['說明與實際變更不符', ['src/a.ts', T], { body: 'OpenSpec-Change: other' }, /但實際改動/],
  ['變更名稱含路徑跳脫', ['src/a.ts'], { body: 'OpenSpec-Change: ../../x' }, /格式錯誤/],
];
for (const [name, files, opts, message] of rejects) {
  test(`阻擋：${name}`, () => assert.throws(() => classify(files, opts), (e) => e instanceof GateError && message.test(e.message)));
}

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkArchive, checkImpl, checkPlan, type ArchiveInput, type Files } from '../../scripts/gate/checks.ts';
import { edit, plan, ROOT_CAUSE, ticked } from './fixture.ts';

test('放行：完整的規劃', () => checkPlan(plan()));
const badPlans: [string, Files, RegExp][] = [
  ['缺少 eval-plan', edit(plan(), 'eval-plan.md', () => ' '), /缺少 eval-plan\.md/],
  ['eval-plan 只留範本註解', edit(plan(), 'eval-plan.md', (s) => s.replace('- 3 次', '<!-- todo -->')), /Retry, Escalation/],
  ['未關聯 Issue', edit(plan(), 'proposal.md', (s) => s.replace('Fixes #1', '')), /Issue/],
  ['Autonomy Level 未擇一', edit(plan(), 'proposal.md', (s) => s.replace('L2', 'L1 | L2 | L3')), /Autonomy Level/],
  ['沒有 Rollback Plan', edit(plan(), 'proposal.md', (s) => s.replace('git revert 單一 commit。', '')), /Rollback/],
  ['情境未標註層級', edit(plan(), 'specs/data-export/spec.md', (s) => s.replace('[CI-Deterministic] ', '')), /未標註驗證層級/],
  ['任務沒有驗證指令', edit(plan(), 'tasks.md', (s) => s.replace('`npm test`', '看起來正常')), /缺少驗證指令/],
  ['沒有任務', edit(plan(), 'tasks.md', () => '# Tasks\n'), /至少要有 1 項/],
  ['規劃階段先勾選任務', edit(plan(), 'tasks.md', ticked), /不可勾選/],
];
for (const [name, files, message] of badPlans) test(`阻擋：${name}`, () => assert.throws(() => checkPlan(files), message));

const done = () => edit(plan(), 'tasks.md', ticked);
test('放行：任務全部完成且契約未變', () => checkImpl(done(), plan()));
const badImpls: [string, Files, Files, RegExp][] = [
  ['規劃未經 Plan PR 合併', done(), new Map(), /請先合併 Plan PR/],
  ['任務未完成', edit(plan(), 'tasks.md', (s) => s.replace('[ ]', '[x]')), plan(), /尚有 1 項任務未完成/],
  ['用非標準記號混充完成', edit(done(), 'tasks.md', (s) => s.replace('[x]', '[~]')), plan(), /尚有 1 項任務未完成/],
  ['刪除未完成的任務', edit(done(), 'tasks.md', (s) => s.replace(/- \[x\] 1\.2.*\n/, '')), plan(), /不可增刪/],
  ['放寬驗收契約', edit(done(), 'eval-plan.md', (s) => `${s}\n放寬`), plan(), /不可修改已核准的 eval-plan\.md/],
  ['夾帶新的規格檔', new Map(done()).set('specs/y/spec.md', 'x'), plan(), /不可修改已核准的 specs/],
];
for (const [name, head, base, message] of badImpls) test(`阻擋：${name}`, () => assert.throws(() => checkImpl(head, base), message));

const archive = (over: Partial<ArchiveInput> = {}, files: Files = new Map(done()).set('root-cause.md', ROOT_CAUSE), dir = '2026-01-02-add-x'): ArchiveInput => ({
  added: new Map([[dir, files]]), tampered: [], change: 'add-x', base: done(), stillActive: false, ...over,
});
test('放行：完整封存', () => checkArchive(archive()));
test('放行：僅同步主規格', () => checkArchive(archive({ added: new Map(), change: '', base: new Map() })));
const badArchives: [string, ArchiveInput, RegExp][] = [
  ['竄改既有封存', archive({ tampered: ['openspec/changes/archive/2025-01-01-old/tasks.md'] }), /稽核紀錄/],
  ['變更未移出', archive({ stillActive: true }), /封存不完整/],
  ['只刪除不封存', archive({ added: new Map() }), /剛好新增一個/],
  ['封存時改寫歷史', archive({}, edit(new Map(done()).set('root-cause.md', ROOT_CAUSE), 'design.md', () => '改寫')), /與已合併版本不同：design\.md/],
  ['缺少根因分類', archive({}, done()), /root-cause\.md/],
  ['資料夾名稱不符', archive({}, undefined, 'add-x'), /名稱不符/],
];
for (const [name, input, message] of badArchives) test(`阻擋：${name}`, () => assert.throws(() => checkArchive(input), message));

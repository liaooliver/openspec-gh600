/** 用真實 git repo 與真實 OpenSpec CLI 跑完整生命週期。 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { promisify } from 'node:util';
import { edit, plan, ROOT_CAUSE, ticked } from './fixture.ts';
import type { Files } from '../../scripts/gate/checks.ts';

const repo = path.join(import.meta.dirname, '../..');
const DIR = 'openspec/changes/add-x';
const roots: string[] = [];
after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true, maxRetries: 5 }); });

const exec = promisify(execFile);
const template = makeTemplate();

function tools(cwd: string) {
  const git = async (...args: string[]) => (await exec('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...args], { cwd })).stdout.trim();
  const write = (file: string, text: string) => { mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true }); writeFileSync(path.join(cwd, file), text); };
  const commit = async (message: string) => { await git('add', '-A'); await git('commit', '-qm', message); };
  return { cwd, git, write, commit };
}
async function makeTemplate() {
  const cwd = mkdtempSync(path.join(tmpdir(), 'gate-'));
  roots.push(cwd);
  const { git, write, commit } = tools(cwd);
  await git('init', '-q', '-b', 'main');
  cpSync(path.join(repo, 'openspec/schemas'), path.join(cwd, 'openspec/schemas'), { recursive: true });
  cpSync(path.join(repo, 'openspec/config.yaml'), path.join(cwd, 'openspec/config.yaml'));
  write('src/auth.ts', Array.from({ length: 40 }, (_, i) => `export const v${i} = ${i};`).join('\n'));
  await commit('init');
  return cwd;
}
async function lab() {
  const cwd = mkdtempSync(path.join(tmpdir(), 'gate-'));
  roots.push(cwd);
  cpSync(await template, cwd, { recursive: true });
  const t = tools(cwd);
  const put = (files: Files) => { for (const [f, text] of files) t.write(`${DIR}/${f}`, text); };
  const gate = async (command: string, env: Record<string, string> = {}) => {
    const options = { cwd, env: { ...process.env, GITHUB_ACTIONS: '', GITHUB_OUTPUT: '', PR_LABELS: '', PR_BODY: '', BASE_SHA: 'main', HEAD_SHA: 'HEAD', CHANGE_NAME: 'add-x', ...env } };
    try {
      const { stdout, stderr } = await exec(process.execPath, [path.join(repo, 'scripts/gate/cli.ts'), command], options);
      return { ok: true, out: stdout + stderr };
    } catch (error) {
      const e = error as { stdout: string; stderr: string };
      return { ok: false, out: e.stdout + e.stderr };
    }
  };
  return { ...t, put, gate };
}
const pass = (r: { ok: boolean; out: string }, m: RegExp) => { assert.ok(r.ok, r.out); assert.match(r.out, m); };
const block = (r: { ok: boolean; out: string }, m: RegExp) => { assert.ok(!r.ok, r.out); assert.match(r.out, m); };

describe('gate CLI', { concurrency: 4 }, () => {
  test('完整生命週期：Plan → Impl → Archive → Revert', async () => {
    const { cwd, git, write, put, commit, gate } = await lab();
    await git('switch', '-qc', 'plan'); put(plan()); await commit('plan');
    pass(await gate('classify'), /類型 plan，變更 add-x/);
    pass(await gate('plan'), /規劃完整/);
    await git('switch', '-q', 'main'); await git('merge', '-q', '--squash', 'plan'); await commit('plan (#1)');

    await git('switch', '-qc', 'impl'); write('src/export.ts', 'export const csv = 1;\n'); put(edit(plan(), 'tasks.md', ticked)); await commit('impl');
    pass(await gate('classify'), /類型 impl，變更 add-x/);
    pass(await gate('impl'), /任務 2\/2 完成/);
    await git('switch', '-q', 'main'); await git('merge', '-q', '--squash', 'impl'); await commit('impl (#2)');

    await git('switch', '-qc', 'rollback'); await git('revert', '--no-edit', 'HEAD');
    pass(await gate('classify'), /類型 revert.*回滾 [0-9a-f]{40}/);
    write('src/export.ts', 'sneaky'); await commit('extra');
    pass(await gate('classify'), /類型 impl/);
    block(await gate('impl'), /尚有 2 項任務未完成/);

    await git('switch', '-q', 'main'); await git('switch', '-qc', 'archive');
    const dest = 'openspec/changes/archive/2026-01-02-add-x';
    mkdirSync(path.join(cwd, 'openspec/changes/archive'), { recursive: true });
    renameSync(path.join(cwd, DIR), path.join(cwd, dest));
    write(`${dest}/root-cause.md`, ROOT_CAUSE);
    write('openspec/specs/data-export/spec.md', plan().get('specs/data-export/spec.md')!.replace('# Spec Delta', '# data-export').replace('## ADDED Requirements', '## Requirements'));
    await commit('archive');
    pass(await gate('classify'), /類型 archive，變更 add-x/);
    pass(await gate('archive'), /封存完整/);
  });

  test('阻擋：用改名把程式碼搬進變更資料夾', async () => {
    const { cwd, git, commit, gate } = await lab();
    await git('switch', '-qc', 'x'); mkdirSync(path.join(cwd, DIR), { recursive: true });
    await git('mv', 'src/auth.ts', `${DIR}/notes.md`); await commit('mv');
    block(await gate('classify', { PR_LABELS: 'openspec:plan' }), /夾帶/);
  });

  test('main 前進後，Plan PR 仍只看自己的變更', async () => {
    const { git, write, put, commit, gate } = await lab();
    await git('switch', '-qc', 'plan'); put(plan()); await commit('plan');
    await git('switch', '-q', 'main'); write('src/other.ts', 'x'); await commit('other'); await git('switch', '-q', 'plan');
    pass(await gate('classify'), /類型 plan/);
  });

  test('阻擋：規劃與程式碼放在同一個 PR', async () => {
    const { git, write, put, commit, gate } = await lab();
    await git('switch', '-qc', 'x'); put(edit(plan(), 'tasks.md', ticked)); write('src/a.ts', 'x'); await commit('both');
    pass(await gate('classify'), /類型 impl/);
    block(await gate('impl'), /請先合併 Plan PR/);
  });

  test('阻擋：規格格式錯誤與改用其他 schema', async () => {
    const { git, put, commit, gate } = await lab();
    await git('switch', '-qc', 'x'); put(edit(plan(), 'specs/data-export/spec.md', (s) => s.replace('SHALL ', ''))); await commit('bad spec');
    block(await gate('plan'), /./);
    put(edit(plan(), '.openspec.yaml', (s) => s.replace('gh600-governed', 'spec-driven'))); await commit('bad schema');
    block(await gate('plan'), /非治理 schema/);
  });

  test('中文檔名可正確分類，缺少輸入時 Fail-Closed', async () => {
    const { cwd, git, write, commit, gate } = await lab();
    await git('switch', '-qc', 'x'); write(`${DIR}/筆記.md`, 'x'); await commit('zh');
    const output = path.join(cwd, 'out.txt');
    pass(await gate('classify', { GITHUB_OUTPUT: output }), /類型 plan/);
    assert.equal(readFileSync(output, 'utf8'), 'pr_type=plan\nchange_name=add-x\n');
    block(await gate('classify', { HEAD_SHA: '' }), /缺少環境變數 HEAD_SHA/);
    block(await gate('nope'), /未知指令/);
  });
});

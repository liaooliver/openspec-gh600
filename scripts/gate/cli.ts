import { appendFileSync, existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { checkArchive, checkImpl, checkPlan } from './checks.ts';
import { classify, GateError } from './classify.ts';
import { changedFiles, findReverted, mergeBase, readDir } from './git.ts';

const env = (name: string) => {
  const v = process.env[name];
  if (!v) throw new GateError(`缺少環境變數 ${name}`);
  return v;
};
const head = env('HEAD_SHA');
const base = mergeBase(env('BASE_SHA'), head);

/** 使用與本腳本同一份 checkout 的 OpenSpec，PR 無法替換裁判。 */
const bin = path.join(import.meta.dirname, '../../node_modules/@fission-ai/openspec/bin/openspec.js');
async function openspec(...args: string[]): Promise<string> {
  try {
    const { stdout } = await promisify(execFile)(process.execPath, [bin, ...args], {
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, OPENSPEC_TELEMETRY: '0', OPENSPEC_NO_UPDATE_CHECK: '1' },
    });
    return stdout;
  } catch (error) {
    const { stdout = '', stderr = '' } = error as { stdout?: string; stderr?: string };
    throw new GateError(`openspec ${args.join(' ')} 失敗\n${stdout}${stderr}`.trim());
  }
}
const schemaOk = () => openspec('schema', 'validate', 'gh600-governed');
const allSpecsOk = () => openspec('validate', '--all', '--strict');

async function run(command: string | undefined) {
  if (command === 'classify') {
    const files = changedFiles(base, head).map((f) => f.file);
    const reverted = findReverted(base, head);
    const scope = reverted
      ? { type: 'revert' as const, change: '' }
      : classify(files, { labels: (process.env.PR_LABELS ?? '').split(','), body: process.env.PR_BODY });
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `pr_type=${scope.type}\nchange_name=${scope.change}\n`);
    return `類型 ${scope.type}${scope.change && `，變更 ${scope.change}`}${reverted ? `，回滾 ${reverted}` : ''}，共 ${files.length} 個檔案`;
  }

  if (command === 'governance') {
    await Promise.all([schemaOk(), allSpecsOk()]);
    return '治理檔與規格驗證通過';
  }
  if (command === 'archive') {
    const change = process.env.CHANGE_NAME ?? '';
    const root = 'openspec/changes/archive';
    const touched = changedFiles(base, head).filter((f) => f.file.startsWith(`${root}/`) && !f.file.endsWith('/.gitkeep'));
    const known = new Set([...readDir(base, root).keys()].map((f) => f.split('/')[0]));
    const isOld = (f: string) => known.has(f.split('/')[3]);
    const dirs = new Set(touched.filter((f) => !isOld(f.file)).map((f) => f.file.split('/')[3]!));
    checkArchive({
      change,
      added: new Map([...dirs].map((d) => [d, readDir(head, `${root}/${d}`)])),
      tampered: touched.filter((f) => isOld(f.file)).map((f) => f.file),
      base: change ? readDir(base, `openspec/changes/${change}`) : new Map(),
      stillActive: change !== '' && existsSync(`openspec/changes/${change}`),
    });
    await Promise.all([schemaOk(), allSpecsOk()]);
    return '封存完整，主規格驗證通過';
  }

  const change = env('CHANGE_NAME');
  const dir = `openspec/changes/${change}`;
  if (command === 'plan') {
    checkPlan(readDir(head, dir), readDir(base, dir));
    const [json] = await Promise.all([
      openspec('status', '--change', change, '--json'),
      openspec('validate', change, '--type', 'change', '--strict'),
      schemaOk(),
    ]);
    const status = JSON.parse(json) as { schemaName: string; isPlanningComplete: boolean };
    if (status.schemaName !== 'gh600-governed') throw new GateError(`變更使用了非治理 schema：${status.schemaName}`);
    if (status.isPlanningComplete !== true) throw new GateError('規劃產出物尚未齊備');
    return `${change} 規劃完整`;
  }
  if (command === 'impl') {
    checkImpl(readDir(head, dir), readDir(base, dir));
    const [json] = await Promise.all([openspec('list', '--json'), allSpecsOk(), schemaOk()]);
    type Item = { name: string; status: string; totalTasks: number; completedTasks: number };
    const found = (JSON.parse(json) as { changes: Item[] }).changes.filter((c) => c.name === change);
    const item = found[0];
    if (found.length !== 1 || !item || item.status !== 'complete' || item.totalTasks < 1 || item.completedTasks !== item.totalTasks) {
      throw new GateError(`OpenSpec 回報 ${change} 尚未完成：${JSON.stringify(found)}`);
    }
    return `${change} 任務 ${item.completedTasks}/${item.totalTasks} 完成，契約未變動`;
  }
  throw new GateError(`未知指令：${command}`);
}

try {
  console.log(`✓ ${await run(process.argv[2])}`);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  const escaped = message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  console.log(process.env.GITHUB_ACTIONS ? `::error::${escaped}` : `✗ ${message}`);
  process.exitCode = 1;
}

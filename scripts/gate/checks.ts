import { GateError } from './classify.ts';

/** 路徑（相對於變更資料夾）→ 檔案內容 */
export type Files = Map<string, string>;

const BOX = /^[ \t]*(?:[-*+]|\d+\.)[ \t]+\[([^\]\n]*)\](.*)$/gm;
const EVAL_SECTIONS = ['Deterministic Checks', 'LLM-Judge Criteria', 'Boundaries', 'Retry, Escalation & Rollback'];
const REQUIRED = ['proposal.md', 'design.md', 'eval-plan.md', 'tasks.md'];

const stripComments = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '');
const boxes = (s: string) => [...stripComments(s).matchAll(BOX)].map((m) => ({ done: m[1]!.trim().toLowerCase() === 'x', text: m[2]!.trim() }));
const unticked = (s: string) => s.replace(/\r\n/g, '\n').replace(BOX, (line, mark: string) => line.replace(`[${mark}]`, '[ ]'));

function section(md: string, heading: string): string | undefined {
  const lines = stripComments(md).split(/\r?\n/);
  const start = lines.findIndex((l) => /^#{2,6} /.test(l) && l.replace(/^#+ /, '').trim() === heading);
  if (start < 0) return undefined;
  const level = /^#+/.exec(lines[start]!)![0].length;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => new RegExp(`^#{1,${level}} `).test(l));
  return rest.slice(0, end < 0 ? undefined : end).join('\n').trim();
}

function fail(errors: string[]) {
  if (errors.length > 0) throw new GateError(errors.join('\n'));
}

/** config.yaml 的 rules 只是提示詞，CLI 不會強制，因此在這裡檢查。 */
export function checkPlan(head: Files, base: Files = new Map()) {
  const errors = REQUIRED.filter((f) => !head.get(f)?.trim()).map((f) => `缺少 ${f} 或內容為空`);
  fail(errors);

  const proposal = stripComments(head.get('proposal.md')!);
  if (!/\b(Fixes|Closes|Refs) #\d+/i.test(proposal)) errors.push('proposal.md 未關聯 Issue（如 Fixes #123）');
  if (!/Autonomy Level\W*L[123]\b(?!\W*L[123])/.test(proposal)) errors.push('proposal.md 未標註單一 Autonomy Level（L1 / L2 / L3）');
  if (!section(proposal, 'Rollback Plan')) errors.push('proposal.md 缺少 Rollback Plan 內容');

  for (const [file, text] of head) {
    if (!/^specs\/.+\.md$/.test(file)) continue;
    for (const m of stripComments(text).matchAll(/^#### Scenario:[ \t]*(.*)$/gm)) {
      if (!/^\[(CI-Deterministic|LLM-Judge)\] \S/.test(m[1]!)) errors.push(`${file} 情境未標註驗證層級：${m[1]}`);
    }
  }
  for (const name of EVAL_SECTIONS) {
    if (!section(head.get('eval-plan.md')!, name)) errors.push(`eval-plan.md 缺少「${name}」內容`);
  }

  const tasks = boxes(head.get('tasks.md')!);
  if (tasks.length === 0) errors.push('tasks.md 至少要有 1 項任務');
  for (const t of tasks) if (!/`[^`]+`/.test(t.text)) errors.push(`任務缺少驗證指令：${t.text}`);
  const done = (f?: string) => boxes(f ?? '').filter((t) => t.done).length;
  if (done(head.get('tasks.md')) > done(base.get('tasks.md'))) errors.push('Plan PR 不可勾選任務');
  fail(errors);
}

/** 規劃必須先經 Plan PR 合併，且實作期間契約不可變動。 */
export function checkImpl(head: Files, base: Files) {
  if (!base.get('eval-plan.md')?.trim() || !base.get('tasks.md')) {
    throw new GateError('main 上找不到已核准的 eval-plan.md；請先合併 Plan PR');
  }
  const errors: string[] = [];
  for (const file of new Set([...head.keys(), ...base.keys()])) {
    if (file !== 'tasks.md' && head.get(file) !== base.get(file)) errors.push(`實作期間不可修改已核准的 ${file}`);
  }
  const tasks = head.get('tasks.md') ?? '';
  if (unticked(tasks) !== unticked(base.get('tasks.md')!)) errors.push('tasks.md 只能改勾選狀態，不可增刪或改寫任務');
  const list = boxes(tasks);
  const open = list.filter((t) => !t.done);
  if (list.length === 0) errors.push('tasks.md 沒有任何任務');
  if (open.length > 0) errors.push(`尚有 ${open.length} 項任務未完成：\n${open.map((t) => `  - ${t.text}`).join('\n')}`);
  fail(errors);
}

export type ArchiveInput = {
  /** 本次新增的封存資料夾名稱 → 內容 */
  added: Map<string, Files>;
  /** 本次改動或刪除的既有封存檔案 */
  tampered: string[];
  /** 本次移出 changes/ 的變更名稱（空字串代表僅同步主規格） */
  change: string;
  base: Files;
  /** 變更資料夾在 head 是否仍存在 */
  stillActive: boolean;
};

export function checkArchive({ added, tampered, change, base, stillActive }: ArchiveInput) {
  const errors = tampered.map((f) => `封存為稽核紀錄，不可修改或刪除：${f}`);
  if (change && stillActive) errors.push(`${change} 仍留在 changes/，封存不完整`);
  if (change && added.size !== 1) errors.push('封存一個變更時，必須剛好新增一個封存資料夾');
  if (!change && added.size > 0) errors.push('新增的封存沒有對應到移出的變更');
  for (const [dir, files] of added) {
    if (change && !new RegExp(`^\\d{4}-\\d{2}-\\d{2}-${change}$`).test(dir)) errors.push(`封存資料夾名稱不符：${dir}`);
    for (const [file, text] of base) if (files.get(file) !== text) errors.push(`封存內容與已合併版本不同：${file}`);
    if (boxes(files.get('tasks.md') ?? '').some((t) => !t.done)) errors.push(`${dir} 仍有未完成任務`);
    if (!/^- Category: (None|Reasoning|Tool Misuse|Context-Env)[ \t]*\r?$/m.test(stripComments(files.get('root-cause.md') ?? ''))) {
      errors.push(`${dir}/root-cause.md 缺少有效的 Category`);
    }
  }
  fail(errors);
}

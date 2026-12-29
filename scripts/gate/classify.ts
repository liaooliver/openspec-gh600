/** 依實際變更路徑判定 PR 類型。標籤只能讓規則更嚴，不能放寬。 */
export type PrType = 'plan' | 'impl' | 'archive' | 'governance' | 'revert';
export type Scope = { type: PrType; change: string };
export class GateError extends Error {}

const GOVERNANCE = [
  /^\.github\//,
  /^scripts\/gate\//,
  /^test\/gate\//,
  /^\.(agents|agent|claude|codex)\//,
  /^(AGENTS|CLAUDE)\.md$/,
  /^\.git(ignore|attributes)$/,
];
/** 可隨 Impl 或 governance PR 一起變更；單獨變更時走 governance。 */
const NEUTRAL = [/^docs\//, /^README\.md$/, /^package(-lock)?\.json$/];
const CHANGE_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

type Kind = 'archive' | 'change' | 'governance' | 'neutral' | 'code';

export function kindOf(file: string): Kind {
  if (/^openspec\/(changes\/archive|specs)\//.test(file)) return 'archive';
  if (/^openspec\/changes\/[^/]+\/./.test(file)) return 'change';
  if (file.startsWith('openspec/') || GOVERNANCE.some((p) => p.test(file))) return 'governance';
  if (NEUTRAL.some((p) => p.test(file))) return 'neutral';
  return 'code';
}

export function classify(files: string[], opts: { labels?: string[]; body?: string } = {}): Scope {
  if (files.length === 0) throw new GateError('PR 無任何變更');
  const kinds = new Set(files.map(kindOf));
  const changes = [...new Set(files.filter((f) => kindOf(f) === 'change').map((f) => f.split('/')[2]!))];
  const only = (...allowed: Kind[]) => [...kinds].every((k) => allowed.includes(k));

  if (changes.length > 1) throw new GateError(`單一 PR 不可同時改動多個變更：${changes.join(', ')}`);
  const change = changes[0] ?? '';
  if (change && !CHANGE_NAME.test(change)) throw new GateError(`變更名稱必須為 kebab-case：${change}`);
  if (opts.labels?.includes('openspec:plan') && !only('change')) {
    throw new GateError('Plan PR 夾帶變更資料夾以外的檔案');
  }

  if (kinds.has('archive')) {
    if (!only('archive', 'change')) throw new GateError('主規格與封存只能由獨立的 Archive PR 更新，不可夾帶其他檔案');
    return { type: 'archive', change };
  }
  if (kinds.has('governance')) {
    if (!only('governance', 'neutral')) throw new GateError('治理檔必須獨立成一個 PR，不可與程式碼或變更資料夾混合');
    return { type: 'governance', change: '' };
  }
  if (only('neutral')) return { type: 'governance', change: '' };
  if (only('change')) return { type: 'plan', change };

  const declared = /^OpenSpec-Change:[ \t]*(\S+)[ \t]*\r?$/im.exec(opts.body ?? '')?.[1] ?? '';
  if (declared && !CHANGE_NAME.test(declared)) throw new GateError('OpenSpec-Change 名稱格式錯誤');
  if (change && declared && change !== declared) throw new GateError(`PR 說明宣告 ${declared}，但實際改動 ${change}`);
  const name = change || declared;
  if (!name) throw new GateError('Impl PR 須關聯 OpenSpec 變更（於說明加入 OpenSpec-Change: <name>）');
  return { type: 'impl', change: name };
}

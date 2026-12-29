import { execFileSync } from 'node:child_process';
import type { Files } from './checks.ts';

export const git = (args: string[], input?: string) =>
  execFileSync('git', args, { encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024, stdio: ['pipe', 'pipe', 'inherit'] });

/** 比對合併基準而非 base 尖端，避免 main 前進時把別人的變更算進來。 */
export const mergeBase = (base: string, head: string) => git(['merge-base', base, head]).trim();

/** --no-renames：改名必須同時顯示刪除端，否則可把程式碼搬進變更資料夾來偽裝成 Plan PR。 */
export function changedFiles(from: string, to: string): { status: string; file: string }[] {
  const parts = git(['diff', '--no-renames', '--name-status', '-z', from, to]).split('\0');
  const out: { status: string; file: string }[] = [];
  for (let i = 0; i + 1 < parts.length; i += 2) out.push({ status: parts[i]!, file: parts[i + 1]! });
  return out;
}

export function readDir(rev: string, dir: string): Files {
  const prefix = `${dir}/`;
  const names = git(['ls-tree', '-r', '-z', '--name-only', rev, '--', prefix]).split('\0').filter(Boolean);
  if (names.length === 0) return new Map();
  // 一次讀完所有檔案；輸出格式為「<sha> blob <位元組數>\n<內容>\n」
  const raw = execFileSync('git', ['cat-file', '--batch', '-z'], { input: names.map((n) => `${rev}:${n}\0`).join(''), maxBuffer: 256 * 1024 * 1024 });
  const files: Files = new Map();
  let at = 0;
  for (const name of names) {
    const eol = raw.indexOf(10, at);
    const size = Number(/ blob (\d+)$/.exec(raw.toString('utf8', at, eol))?.[1] ?? NaN);
    if (Number.isNaN(size)) throw new Error(`無法讀取 ${rev}:${name}`);
    files.set(name.slice(prefix.length), raw.toString('utf8', eol + 1, eol + 1 + size));
    at = eol + 1 + size + 1;
  }
  return files;
}

/** 若 PR 恰為 main 上某個 commit 的完整反向，回傳該 commit。讓回滾不受任務完成度限制。 */
export function findReverted(from: string, to: string, limit = 200): string | undefined {
  // --no-prefix：-R 會對調 a/ 與 b/ 前綴，不移除的話指紋永遠不相等。
  const flags = ['--no-renames', '--no-ext-diff', '--no-textconv', '--text', '--no-prefix'];
  const ids = (patch: string) => git(['patch-id', '--verbatim'], patch).split('\n').filter(Boolean).map((l) => l.split(' ') as [string, string]);
  const target = ids(git(['diff', ...flags, from, to]))[0]?.[0];
  if (!target) return undefined;
  return ids(git(['log', '-p', '-R', '--first-parent', `-n${limit}`, ...flags, from])).find(([id]) => id === target)?.[1];
}

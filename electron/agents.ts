// Finds interactive agent chats (Claude Code, Codex, Antigravity / agy) running inside Astrolabe's
// shells so they can be resumed automatically when Astrolabe relaunches.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface AgentResume {
  /** Shell command to run when the restored terminal reaches its first prompt. */
  command: string;
  /** Working directory reported by the agent, if available. */
  cwd?: string;
}

interface Proc { pid: number; ppid: number; args: string }

const SAFE_ID = /^[A-Za-z0-9_-]{8,128}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODEX_ROLLOUT = /rollout-[^/\n]*-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i;
const AGY_PRESENCE = /\/presence\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.lock$/i;
const AGY_CONV = /\/conversations\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.db$/i;
const CODEX_NON_CHAT = new Set([
  'exec', 'e', 'review', 'login', 'logout', 'mcp', 'plugin', 'app-server', 'remote-control',
  'app', 'completion', 'update', 'doctor', 'sandbox', 'debug', 'apply', 'a', 'queue',
  'archive', 'delete', 'migrate-rollouts', 'agents', 'help',
]);
const AGY_NON_CHAT = new Set([
  'acp', 'agent', 'agents', 'changelog', 'conversations', 'help', 'install',
  'mcp', 'mic-serve', 'models', 'plugin', 'plugins', 'remote-control', 'update',
]);

const CLAUDE_BOOL_FLAGS = new Set([
  '--dangerously-skip-permissions', '--allow-dangerously-skip-permissions',
  '--chrome', '--no-chrome', '--verbose', '--strict-mcp-config', '--ide', '--no-ide',
]);
const CLAUDE_VALUE_FLAGS = new Set([
  '--model', '--effort', '--permission-mode', '--agent', '--fallback-model',
  '--add-dir', '--mcp-config', '--settings',
]);
const CLAUDE_SKIP_VALUE = new Set(['-r', '--resume', '--session-id', '-n', '--name', '--from-pr', '--cloud', '--environment']);

const CODEX_BOOL_FLAGS = new Set([
  '--full-auto', '--yolo', '--dangerously-bypass-approvals-and-sandbox', '--search', '--oss',
]);
const CODEX_VALUE_FLAGS = new Set([
  '-m', '--model', '-p', '--profile', '-s', '--sandbox', '-a', '--ask-for-approval', '-c', '--config', '--add-dir',
]);

const AGY_BOOL_FLAGS = new Set([
  '--dangerously-skip-permissions', '--remote-agent', '--remote-control', '--sandbox',
]);
const AGY_VALUE_FLAGS = new Set([
  '--model', '--effort', '--mode', '--agent', '--project', '--add-dir', '--settings',
]);
const AGY_SKIP_VALUE = new Set(['-r', '--resume', '--conversation', '-i', '--prompt-interactive', '--log-file']);

function shellQuote(arg: string) {
  return /^[A-Za-z0-9_./:@%+=,-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`;
}

function splitArgs(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && i + 1 < line.length) cur += line[++i];
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) { out.push(cur); cur = ''; }
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function preserveFlags(tokens: string[], boolFlags: Set<string>, valueFlags: Set<string>, skipValueFlags: Set<string>) {
  const kept: string[] = [];
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    const eq = t.indexOf('=');
    const flag = eq > 0 ? t.slice(0, eq) : t;
    if (boolFlags.has(t)) { kept.push(t); continue; }
    if (valueFlags.has(flag)) {
      if (eq > 0) kept.push(t);
      else if (i + 1 < tokens.length) { kept.push(t, tokens[++i]); }
      continue;
    }
    if (skipValueFlags.has(flag)) {
      if (eq < 0 && i + 1 < tokens.length && !tokens[i + 1].startsWith('-')) i++;
      continue;
    }
  }
  return kept;
}

function hasClaudeTranscript(claudeDir: string, sessionId: string) {
  const projects = path.join(claudeDir, 'projects');
  try {
    for (const dir of fs.readdirSync(projects)) {
      const file = path.join(projects, dir, `${sessionId}.jsonl`);
      try { if (fs.statSync(file).size > 0) return true; } catch {}
    }
  } catch {}
  return false;
}

export function buildClaudeResume(args: string, sessionId: string, hasTranscript: boolean): string {
  const tokens = splitArgs(args);
  const kept = preserveFlags(tokens, CLAUDE_BOOL_FLAGS, CLAUDE_VALUE_FLAGS, CLAUDE_SKIP_VALUE);
  const cmd = ['claude', ...kept, ...(hasTranscript ? ['--resume', sessionId] : [])];
  return cmd.map(shellQuote).join(' ');
}

export function buildCodexResume(args: string, sessionId: string | null): string {
  const tokens = splitArgs(args);
  const kept = preserveFlags(tokens, CODEX_BOOL_FLAGS, CODEX_VALUE_FLAGS, new Set(['-C', '--cd']));
  const cmd = sessionId ? ['codex', ...kept, 'resume', sessionId] : ['codex', ...kept];
  return cmd.map(shellQuote).join(' ');
}

export function buildAgyResume(args: string, conversationId: string | null): string {
  const tokens = splitArgs(args);
  const kept = preserveFlags(tokens, AGY_BOOL_FLAGS, AGY_VALUE_FLAGS, AGY_SKIP_VALUE);
  const cmd = conversationId ? ['agy', ...kept, '--resume', conversationId] : ['agy', ...kept];
  return cmd.map(shellQuote).join(' ');
}

function readProcessTable(): Map<number, Proc[]> {
  const children = new Map<number, Proc[]>();
  let out = '';
  try { out = execFileSync('/bin/ps', ['-eo', 'pid=,ppid=,args='], { encoding: 'utf8', timeout: 2000, maxBuffer: 8 * 1024 * 1024 }); } catch { return children; }
  for (const raw of out.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(\d+)\s+(\d+)\s+(.+)$/.exec(line);
    if (!m) continue;
    const proc: Proc = { pid: Number(m[1]), ppid: Number(m[2]), args: m[3] };
    const list = children.get(proc.ppid);
    if (list) list.push(proc); else children.set(proc.ppid, [proc]);
  }
  return children;
}

function descendants(rootPid: number, children: Map<number, Proc[]>): Proc[] {
  const out: Proc[] = [];
  const queue = [...(children.get(rootPid) ?? [])];
  const seen = new Set<number>([rootPid]);
  while (queue.length) {
    const p = queue.shift()!;
    if (seen.has(p.pid)) continue;
    seen.add(p.pid);
    out.push(p);
    const kids = children.get(p.pid);
    if (kids) queue.push(...kids);
  }
  return out;
}

function detectClaude(proc: Proc, claudeDir: string): AgentResume | null {
  const file = path.join(claudeDir, 'sessions', `${proc.pid}.json`);
  let data: any;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  if (!data || (data.kind && data.kind !== 'interactive')) return null;
  const sid = typeof data.sessionId === 'string' ? data.sessionId.trim() : '';
  if (!SAFE_ID.test(sid)) return null;
  const cwd = typeof data.cwd === 'string' && data.cwd ? data.cwd : undefined;
  return { command: buildClaudeResume(proc.args, sid, hasClaudeTranscript(claudeDir, sid)), cwd };
}

function inspectOpenFiles(pid: number): { cwd?: string; names: string[] } {
  const names: string[] = [];
  let cwd: string | undefined;
  let out = '';
  try {
    out = execFileSync('/usr/sbin/lsof', ['-Fn', '-p', String(pid)], { encoding: 'utf8', timeout: 1500, maxBuffer: 2 * 1024 * 1024 });
  } catch { return { names }; }
  let fd = '';
  for (const line of out.split('\n')) {
    if (line.startsWith('f')) fd = line.slice(1);
    else if (line.startsWith('n')) {
      const name = line.slice(1);
      if (fd === 'cwd' && name.startsWith('/')) cwd = name;
      else names.push(name);
    }
  }
  return { cwd, names };
}

function detectCodex(proc: Proc): AgentResume | null {
  const tokens = splitArgs(proc.args);
  if (!tokens.length || path.basename(tokens[0]) !== 'codex') return null;
  // Find the first positional argument (not a flag or value of a known flag).
  let sub: string | null = null;
  let resumeArg: string | null = null;
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '-h' || t === '--help' || t === '-V' || t === '--version') return null;
    if (t.startsWith('-')) {
      const eq = t.indexOf('=');
      const flag = eq > 0 ? t.slice(0, eq) : t;
      if (eq < 0 && (CODEX_VALUE_FLAGS.has(flag) || flag === '-C' || flag === '--cd')) i++;
      continue;
    }
    if (!sub) {
      sub = t;
      if (CODEX_NON_CHAT.has(sub)) return null;
      if (sub === 'resume') {
        const next = tokens[i + 1];
        if (next && UUID.test(next)) resumeArg = next;
      }
      break;
    }
  }
  const { cwd, names } = inspectOpenFiles(proc.pid);
  let sid = resumeArg;
  if (!sid) {
    for (const name of names) {
      const m = CODEX_ROLLOUT.exec(name);
      if (m) { sid = m[1]; break; }
    }
  }
  return { command: buildCodexResume(proc.args, sid), cwd };
}

function detectAgy(proc: Proc, agyDir: string): AgentResume | null {
  const tokens = splitArgs(proc.args);
  if (!tokens.length || path.basename(tokens[0]) !== 'agy') return null;
  let argId: string | null = null;
  let sub: string | null = null;
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '-h' || t === '--help' || t === '-V' || t === '--version' || t === '-p' || t === '--print' || t === '--prompt') return null;
    if (t.startsWith('-')) {
      const eq = t.indexOf('=');
      const flag = eq > 0 ? t.slice(0, eq) : t;
      const val = eq > 0 ? t.slice(eq + 1) : (i + 1 < tokens.length && !tokens[i + 1].startsWith('-') ? tokens[++i] : '');
      if (flag === '-r' || flag === '--resume' || flag === '--conversation') {
        if (UUID.test(val)) argId = val;
      } else if (eq < 0 && !(AGY_VALUE_FLAGS.has(flag) || AGY_SKIP_VALUE.has(flag))) {
        // Undo lookahead for boolean flags that don't take a value.
        if (val) i--;
      }
      continue;
    }
    if (!sub) {
      sub = t;
      if (AGY_NON_CHAT.has(sub)) return null;
    }
  }
  const { cwd, names } = inspectOpenFiles(proc.pid);
  let cid: string | null = null;
  let convFallback: string | null = null;
  for (const name of names) {
    const pm = AGY_PRESENCE.exec(name);
    if (pm) { cid = pm[1]; break; }
    if (!convFallback) {
      const cm = AGY_CONV.exec(name);
      if (cm) convFallback = cm[1];
    }
  }
  cid ??= convFallback ?? argId;
  // Only pass --resume if the conversation database actually exists on disk.
  const hasDb = !!cid && fs.existsSync(path.join(agyDir, 'conversations', `${cid}.db`));
  return { command: buildAgyResume(proc.args, hasDb ? cid : null), cwd };
}

/** Inspects live PTY shells and returns resume commands for any running Claude Code, Codex, or agy chats. */
export function detectAgentResumes(
  sessions: Iterable<[string, { proc: { pid: number } }]>,
  opts?: { claudeDir?: string; agyDir?: string },
): Map<string, AgentResume> {
  const result = new Map<string, AgentResume>();
  const list = [...sessions];
  if (!list.length) return result;
  const claudeDir = opts?.claudeDir ?? (process.env.ASTROLABE_CLAUDE_DIR || path.join(os.homedir(), '.claude'));
  const agyDir = opts?.agyDir ?? (process.env.ASTROLABE_AGY_DIR || path.join(os.homedir(), '.gemini', 'antigravity-cli'));
  const children = readProcessTable();
  for (const [id, s] of list) {
    const pid = s?.proc?.pid;
    if (!pid) continue;
    for (const proc of descendants(pid, children)) {
      const hit = detectClaude(proc, claudeDir) ?? detectAgy(proc, agyDir) ?? detectCodex(proc);
      if (hit) { result.set(id, hit); break; }
    }
  }
  return result;
}

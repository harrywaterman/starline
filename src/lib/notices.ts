// Banners for a terminal that wants you while this window is not the one in front: an agent ended its turn or
// stopped to ask, a long command finished, a program rang the bell or sent a notification of its own (OSC 9, OSC 777).
// With the window in front the main process shows nothing: the tab's own mark says it (store.commandFinished).
import { api, formatDuration, tildify } from './api';
import { appName, TermPane, useStore } from './store';

export type NoticeKind =
  /** An agent ended its turn and waits for your next message. */
  | 'done'
  /** An agent stopped part-way with a question: a permission prompt, a choice to make. */
  | 'asks'
  /** A command that ran a while came to an end. */
  | 'ended'
  /** The bell, from a running program. */
  | 'bell'
  /** A notification the program wrote itself. */
  | 'says';

/** A command shorter than this ends without a banner: you were still there when you ran it. */
const LONG = 10000;
/** Banners from one terminal closer together than this are one event told twice (a bell beside its message). */
const GAP = 1500;

const AGENTS: Record<string, string> = { claude: 'Claude', codex: 'Codex', agy: 'Antigravity', gemini: 'Gemini', aider: 'Aider', opencode: 'opencode' };
const last = new Map<string, number>();
let complained = false;

const clean = (s: string, max: number) => s.replace(/[\x00-\x1f\x7f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** "Claude" for `claude --resume`, the bare program name for anything not known by another. */
function who(p: TermPane) {
  const name = appName(p.command);
  return AGENTS[name] ?? name;
}
/** Where it happened, the way the tab says it: the name you gave the terminal or the program's own title, then the folder. */
function where(p: TermPane) {
  return [p.name ?? p.title, tildify(p.gitRoot ?? p.cwd)].filter(Boolean).join(' · ');
}

export function notice(paneId: string, kind: NoticeKind, more: { title?: string; text?: string; exit?: number; ran?: number } = {}) {
  const s = useStore.getState();
  const p = s.panes[paneId];
  if (!s.settings.notifications || p?.kind !== 'terminal' || !api.notices) return;
  if (kind === 'ended' && (more.ran ?? 0) < LONG) return;
  const now = Date.now();
  if (now - (last.get(paneId) ?? 0) < GAP) return;
  last.set(paneId, now);
  const name = who(p);
  let title: string; let body = where(p);
  if (kind === 'done') title = `${name} finished`;
  else if (kind === 'asks') title = `${name} needs an answer`;
  else if (kind === 'bell') title = `${name} rang the bell`;
  else if (kind === 'ended') {
    title = more.exit ? `${name} failed (exit ${more.exit})` : `${name} finished`;
    body = [clean(p.command ?? '', 80), tildify(p.gitRoot ?? p.cwd), formatDuration(more.ran ?? 0)].filter(Boolean).join(' · ');
  } else {
    const text = clean(more.text ?? '', 240);
    const given = clean(more.title ?? '', 80);
    if (!text && !given) return;
    title = given || name;
    body = text || body;
  }
  api.notices.show({ pane: paneId, title, body });
}

/** Once a page: a click on a banner shows its terminal, and a refusal by macOS is said once instead of failing in silence. */
export function wireNotices() {
  if (!api.notices) return;
  api.notices.onOpen((paneId) => {
    const s = useStore.getState();
    const p = s.panes[paneId];
    if (p?.kind !== 'terminal') return;
    if (p.hidden) s.showTerm(paneId); else s.focusPane(paneId);
  });
  api.notices.onFailed(() => {
    if (complained) return;
    complained = true;
    useStore.getState().showToast('macOS would not show a notification. Allow Astrolabe under System Settings → Notifications; a copy packaged before notifications were added needs `npm run install-app` once.', 12000, true);
  });
}

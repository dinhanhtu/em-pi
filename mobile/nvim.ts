// Neovim RPC helpers.
//
// omp sessions here often run inside a `:terminal` split rather than
// directly in a tmux pane's foreground process — tmux only sees `nvim` as
// the pane's command, and blindly `tmux send-keys`-ing into that pane would
// land on whatever nvim mode currently has focus (potentially executing
// normal-mode commands instead of reaching the embedded shell). These
// helpers talk to nvim's own msgpack-rpc socket instead, which lets us
// enumerate terminal buffers and write directly to a specific one's pty via
// `nvim_chan_send`, regardless of window focus or mode.

import { readdirSync } from "node:fs";

const RUNTIME_DIR = process.env.XDG_RUNTIME_DIR ?? `/run/user/${process.getuid?.() ?? 1000}`;

export interface NvimSocket {
  pid: number;
  socket: string;
}

export interface NvimTerminal {
  buf: number;
  jobPid: number | null;
  channel: number | null;
}

export function discoverNvimSockets(): NvimSocket[] {
  let entries: string[] = [];
  try {
    entries = readdirSync(RUNTIME_DIR);
  } catch {
    return [];
  }
  const out: NvimSocket[] = [];
  for (const name of entries) {
    const match = name.match(/^nvim\.(\d+)\.0$/);
    if (match) out.push({ pid: Number(match[1]), socket: `${RUNTIME_DIR}/${name}` });
  }
  return out;
}

async function remoteExpr(socket: string, vimlExpr: string, timeoutMs = 3000): Promise<string | null> {
  const proc = Bun.spawn(["nvim", "--server", socket, "--remote-expr", vimlExpr], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const timer = setTimeout(() => proc.kill(), timeoutMs);
  let exitCode: number;
  try {
    exitCode = await proc.exited;
  } finally {
    clearTimeout(timer);
  }
  if (exitCode !== 0) return null;
  return (await new Response(proc.stdout).text()).trim();
}

// Static lua source (no interpolated user text — only literal buffer/channel
// numbers ever get substituted, both integers, so no quoting hazard).
const LIST_TERMINALS_LUA =
  'vim.fn.json_encode((function() local out={} for _,b in ipairs(vim.api.nvim_list_bufs()) do ' +
  'local ok,bt = pcall(vim.api.nvim_get_option_value,"buftype",{buf=b}) ' +
  'if ok and bt=="terminal" then ' +
  'local jok,jpid = pcall(vim.api.nvim_buf_get_var,b,"terminal_job_pid") ' +
  'local cok,cid = pcall(vim.api.nvim_buf_get_var,b,"terminal_job_id") ' +
  'table.insert(out,{buf=b,pid=jok and jpid or nil,chan=cok and cid or nil}) end end return out end)())';

export async function listTerminals(socket: string): Promise<NvimTerminal[]> {
  const raw = await remoteExpr(socket, `luaeval('${LIST_TERMINALS_LUA}')`);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Array<{ buf: number; pid?: number; chan?: number }>;
    return parsed.map((t) => ({ buf: t.buf, jobPid: t.pid ?? null, channel: t.chan ?? null }));
  } catch {
    return [];
  }
}

export async function readTerminalTail(socket: string, buf: number, lines = 30): Promise<string> {
  const raw = await remoteExpr(socket, `luaeval('vim.fn.json_encode(vim.api.nvim_buf_get_lines(${buf}, -${lines}, -1, false))')`);
  if (!raw) return "";
  try {
    const parsedLines = JSON.parse(raw) as string[];
    return parsedLines.join("\n");
  } catch {
    return "";
  }
}

/**
 * Writes raw bytes directly into a terminal buffer's embedded pty via
 * `nvim_chan_send`, bypassing tmux/window focus entirely. Payload travels
 * through a throwaway temp file (read once, then deleted by the lua side)
 * so arbitrary command text never has to survive shell/VimL/Lua string
 * escaping — only a controlled file path and an integer channel id are
 * ever embedded in the remote expression itself.
 */
export async function sendToChannel(socket: string, channel: number, text: string): Promise<boolean> {
  const tmpFile = `/tmp/em-pi-chansend-${Date.now()}-${Math.random().toString(36).slice(2)}.bin`;
  await Bun.write(tmpFile, text);
  const lua =
    `(function() local f=io.open(_A,"rb") if not f then return "no-file" end ` +
    `local data=f:read("*a") f:close() os.remove(_A) vim.api.nvim_chan_send(${channel}, data) return "ok" end)()`;
  try {
    const result = await remoteExpr(socket, `luaeval('${lua}', '${tmpFile}')`);
    return result === "ok";
  } finally {
    // Best-effort cleanup if the lua side never got to it (dead channel, etc.)
    await Bun.file(tmpFile)
      .delete()
      .catch(() => {});
  }
}

/**
 * Opens `command` in a toggleterm float in that nvim. It travels as a luaeval argument (single quotes doubled
 * for the vim string literal), so the Lua stays static. It must be one line.
 * The window is made on the next tick: nvim refuses to change windows while it evaluates a remote expression.
 */
export async function openToggleterm(socket: string, command: string): Promise<"ok" | "no-toggleterm" | "unreachable"> {
  const lua =
    'local ok,T=pcall(function() return require("toggleterm.terminal").Terminal end) ' +
    'if not ok then return "no-toggleterm" end ' +
    'vim.schedule(function() T:new({cmd=_A,direction="float",hidden=true}):toggle() end) return "ok"';
  const result = await remoteExpr(socket, `luaeval('(function() ${lua} end)()', '${command.replaceAll("'", "''")}')`);
  return result === "ok" || result === "no-toggleterm" ? result : "unreachable";
}

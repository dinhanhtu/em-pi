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

export interface TermWindow {
  row: number; // 1-based screen row of the window's top line
  col: number;
  height: number;
  width: number;
  cols: number; // nvim's whole screen width
  fg: [number, number, number] | null; // nvim's Normal colours, which it paints on every cell
  bg: [number, number, number] | null;
  atEnd: boolean; // the window shows the end of the buffer, i.e. follows the output
}

/** Where a terminal buffer is drawn in nvim's current tab page (a split or a float), or null when it is hidden. */
export async function terminalWindow(socket: string, buf: number): Promise<TermWindow | null> {
  const lua =
    'local w=vim.fn.bufwinid(_A) if w==-1 or vim.api.nvim_win_get_tabpage(w)~=vim.api.nvim_get_current_tabpage() ' +
    'then return "" end local p=vim.fn.win_screenpos(w) ' +
    // win_screenpos gives a float's border corner, not its first text cell
    'local c=vim.api.nvim_win_get_config(w) local bd=c.relative~="" and c.border or nil local dr,dc=0,0 ' +
    'if type(bd)=="table" then local function ch(x) if type(x)=="table" then return x[1] end return x end ' +
    'if ch(bd[2])~="" then dr=1 end if ch(bd[8])~="" then dc=1 end end ' +
    'local n=vim.api.nvim_get_hl(0,{name="Normal",link=false}) local function rgb(v) if not v then return vim.NIL end ' +
    'return {math.floor(v/65536)%256,math.floor(v/256)%256,v%256} end ' +
    'return vim.json.encode({fg=rgb(n.fg),bg=rgb(n.bg),row=p[1]+dr,col=p[2]+dc,height=vim.api.nvim_win_get_height(w),width=vim.api.nvim_win_get_width(w),cols=vim.o.columns,atEnd=vim.fn.getwininfo(w)[1].botline>=vim.api.nvim_buf_line_count(_A)})';
  const raw = await remoteExpr(socket, `luaeval('(function() ${lua} end)()', ${Math.trunc(buf)})`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as TermWindow;
  } catch {
    return null;
  }
}

/** Drops a terminal buffer's scrollback: shrinking 'scrollback' to one line discards the rest, then it is restored. */
export async function clearTerminalScrollback(socket: string, buf: number): Promise<boolean> {
  const lua = 'local o=vim.bo[_A].scrollback vim.bo[_A].scrollback=1 vim.bo[_A].scrollback=o return "ok"';
  return (await remoteExpr(socket, `luaeval('(function() ${lua} end)()', ${Math.trunc(buf)})`)) === "ok";
}

/** How a terminal buffer's window is scrolled: `atTop` shows the first line, `atEnd` the last (follows the output); null when it is hidden. */
export async function terminalScroll(socket: string, buf: number): Promise<{ atTop: boolean; atEnd: boolean } | null> {
  const lua =
    'local w=vim.fn.bufwinid(_A) if w==-1 then return "" end local i=vim.fn.getwininfo(w)[1] ' +
    'return vim.json.encode({atTop=i.topline<=1,atEnd=i.botline>=vim.api.nvim_buf_line_count(_A)})';
  const raw = await remoteExpr(socket, `luaeval('(function() ${lua} end)()', ${Math.trunc(buf)})`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as { atTop: boolean; atEnd: boolean };
  } catch {
    return null;
  }
}

/**
 * Puts a terminal buffer's window on its first or last line. In terminal mode nvim keeps the cursor on the
 * output, so the mode is left first (on the next tick: nvim refuses to change mode while it evaluates a remote
 * expression) and the cursor moved after the mode change has settled: leaving terminal mode puts it back on the output.
 * False when the buffer is not shown.
 */
export async function terminalJump(socket: string, buf: number, where: "top" | "bottom"): Promise<boolean> {
  const lua =
    'local w=vim.fn.bufwinid(_A[1]) if w==-1 then return "none" end ' +
    'vim.schedule(function() if vim.api.nvim_get_current_win()==w and vim.fn.mode()=="t" then vim.cmd("stopinsert") end ' +
    `vim.defer_fn(function() pcall(vim.api.nvim_win_set_cursor,w,{_A[2]=="top" and 1 or vim.api.nvim_buf_line_count(_A[1]),0}) ` +
    'if _A[2]=="bottom" and vim.api.nvim_get_current_win()==w then vim.cmd("startinsert") end end,30) end) return "ok"';
  return (await remoteExpr(socket, `luaeval('(function() ${lua} end)()', [${Math.trunc(buf)}, '${where}'])`)) === "ok";
}

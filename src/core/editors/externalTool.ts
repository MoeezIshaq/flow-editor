export type ToolResult = { ok: true; output: string } | { ok: false; error: string };
export type Exec = (cmd: string, args: string[], o: { input: string; timeoutMs: number; maxBuffer: number }) => Promise<{ stdout: string }>;

/** Runs an external CLI (d2, dot) with a timeout and an output cap. Never throws; no network is used by the tool wrappers. */
export async function runTool(o: { exec: Exec; cmd: string; args: string[]; input: string; timeoutMs: number; maxBytes: number }): Promise<ToolResult> {
  try {
    const { stdout } = await o.exec(o.cmd, o.args, { input: o.input, timeoutMs: o.timeoutMs, maxBuffer: o.maxBytes + 1 });
    if (Buffer.byteLength(stdout) > o.maxBytes) return { ok: false, error: `Output exceeds the ${o.maxBytes} byte limit.` };
    return { ok: true, output: stdout };
  } catch (e: any) {
    if (e?.code === 'ENOENT') return { ok: false, error: `"${o.cmd}" was not found. Install it or set its path in settings.` };
    if (e?.killed) return { ok: false, error: `"${o.cmd}" timed out after ${Math.round(o.timeoutMs / 1000)} s.` };
    return { ok: false, error: String(e?.stderr || e?.message || e).split('\n')[0] };
  }
}

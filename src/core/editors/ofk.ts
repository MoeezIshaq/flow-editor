/** OpenFlowKit (OFK) text diagrams, converted to a Mermaid flowchart so they render. Supports nodes, edges with labels, groups and direction. */
const KIND = /^(architecture|flowchart|sequence|state|erd|class|mindmap|gitgraph|chart|wireframe)\b\s*(right|left|down|up)?/i;
const id = (name: string) => name.trim().replace(/[^\w]+/g, '_').replace(/^(\d)/, '_$1');
const text = (s: string) => s.trim().replace(/"/g, "'").replace(/[\[\]{}`;|]/g, '');

export function ofkToMermaid(src: string): string {
  let dir = 'LR';
  const nodes = new Map<string, string>(); // id -> label
  const edges: { from: string; to: string; label: string }[] = [];
  const lines: string[] = []; // body in order, with subgraph structure
  const declared = new Set<string>();
  const decl = (name: string, indent: string) => {
    const i = id(name);
    if (!declared.has(i)) { declared.add(i); nodes.set(i, text(name)); lines.push(`${indent}${i}["${text(name)}"]`); }
    return i;
  };
  let depth = 0;
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('%%') || line.startsWith('#') || /^ofk\s+view\s*=/.test(line)) continue;
    const kind = KIND.exec(line);
    if (kind) { dir = /down|up/i.test(kind[2] ?? '') ? 'TD' : 'LR'; continue; }
    const pad = '  '.repeat(depth + 1);
    const group = /^group\s+(.+?)\s*(?:\[[^\]]*\])?\s*\{$/.exec(line);
    if (group) { lines.push(`${pad}subgraph ${id(group[1])}["${text(group[1])}"]`); declared.add(id(group[1])); depth++; continue; }
    if (line === '}') { if (depth > 0) { depth--; lines.push(`${'  '.repeat(depth + 1)}end`); } continue; }
    const edge = /^(.+?)\s*->\s*(.+?)(?:\s*:\s*(.*))?$/.exec(line);
    if (edge) {
      const from = decl(edge[1].replace(/\s*\[[^\]]*\]$/, ''), pad), to = decl(edge[2].replace(/\s*\[[^\]]*\]$/, ''), pad);
      edges.push({ from, to, label: edge[3] ? text(edge[3]) : '' });
      continue;
    }
    const node = /^(.+?)\s*(?:\[[^\]]*\])?$/.exec(line);
    if (node && node[1]) decl(node[1], pad);
  }
  const out = [`flowchart ${dir}`, ...lines, ...edges.map((e) => (e.label ? `  ${e.from} -->|${e.label}| ${e.to}` : `  ${e.from} --> ${e.to}`))];
  return out.join('\n');
}

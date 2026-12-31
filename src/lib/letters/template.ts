/**
 * A tiny, safe template language for letters and phone scripts:
 *   {{name}}                     a value; missing values show as [Label] so the person sees what to fill in
 *   {{#if name}}...{{else}}...{{/if}}
 *   {{#each items}}...{{/each}}  inside, {{field}} reads the item first, then the outer values
 * No code runs, and nothing is HTML: the output is plain text.
 */

export type TemplateValue = string | number | boolean | null | undefined | TemplateValue[] | { [key: string]: TemplateValue };
export type TemplateVars = { [key: string]: TemplateValue };

type Node =
  | { kind: "text"; text: string }
  | { kind: "var"; name: string }
  | { kind: "if"; name: string; then: Node[]; otherwise: Node[] }
  | { kind: "each"; name: string; body: Node[] };

const TAG = /\{\{\s*(#if|#each|else|\/if|\/each)?\s*([a-zA-Z0-9_.]*)\s*\}\}/g;

export class TemplateError extends Error {}

export function parseTemplate(source: string): Node[] {
  const root: Node[] = [];
  const stack: { nodes: Node[]; node?: Extract<Node, { kind: "if" | "each" }>; inElse?: boolean }[] = [{ nodes: root }];
  let last = 0;
  const top = () => stack[stack.length - 1]!;
  const push = (node: Node) => top().nodes.push(node);
  for (const match of source.matchAll(TAG)) {
    if (match.index! > last) push({ kind: "text", text: source.slice(last, match.index) });
    last = match.index! + match[0].length;
    const [, keyword, name] = match;
    if (!keyword) {
      if (!name) throw new TemplateError("Empty {{ }}");
      push({ kind: "var", name });
    } else if (keyword === "#if" || keyword === "#each") {
      if (!name) throw new TemplateError(`${keyword} needs a name`);
      const node: Extract<Node, { kind: "if" | "each" }> = keyword === "#if" ? { kind: "if", name, then: [], otherwise: [] } : { kind: "each", name, body: [] };
      push(node);
      stack.push({ nodes: node.kind === "if" ? node.then : node.body, node });
    } else if (keyword === "else") {
      const frame = top();
      if (frame.node?.kind !== "if" || frame.inElse) throw new TemplateError("{{else}} outside {{#if}}");
      stack.pop();
      stack.push({ nodes: frame.node.otherwise, node: frame.node, inElse: true });
    } else {
      const frame = stack.pop();
      const want = keyword === "/if" ? "if" : "each";
      if (!frame?.node || frame.node.kind !== want) throw new TemplateError(`Unexpected {{${keyword}}}`);
    }
  }
  if (stack.length !== 1) throw new TemplateError("A block was never closed");
  if (last < source.length) push({ kind: "text", text: source.slice(last) });
  return root;
}

function lookup(scopes: TemplateVars[], name: string): TemplateValue {
  for (let i = scopes.length - 1; i >= 0; i -= 1) {
    let value: TemplateValue = scopes[i];
    let found = true;
    for (const part of name.split(".")) {
      if (value && typeof value === "object" && !Array.isArray(value) && part in value) value = (value as TemplateVars)[part];
      else {
        found = false;
        break;
      }
    }
    if (found) return value;
  }
  return undefined;
}

function truthy(value: TemplateValue): boolean {
  if (Array.isArray(value)) return value.length > 0;
  return value !== undefined && value !== null && value !== false && value !== "" && value !== 0;
}

export type RenderOptions = {
  /** Shown for a missing value, e.g. name => "[Your name]". */
  placeholder?: (name: string) => string;
};

function renderNodes(nodes: Node[], scopes: TemplateVars[], options: RenderOptions, missing: Set<string>): string {
  let out = "";
  for (const node of nodes) {
    switch (node.kind) {
      case "text":
        out += node.text;
        break;
      case "var": {
        const value = lookup(scopes, node.name);
        if (value === undefined || value === null || value === "") {
          missing.add(node.name);
          out += options.placeholder ? options.placeholder(node.name) : `[${node.name}]`;
        } else out += Array.isArray(value) || typeof value === "object" ? "" : String(value);
        break;
      }
      case "if":
        out += renderNodes(truthy(lookup(scopes, node.name)) ? node.then : node.otherwise, scopes, options, missing);
        break;
      case "each": {
        const list = lookup(scopes, node.name);
        if (Array.isArray(list)) {
          list.forEach((item, index) => {
            const scope: TemplateVars = item && typeof item === "object" && !Array.isArray(item) ? { ...(item as TemplateVars), number: index + 1 } : { item, number: index + 1 };
            out += renderNodes(node.body, [...scopes, scope], options, missing);
          });
        }
        break;
      }
    }
  }
  return out;
}

/** Renders a template. Returns the text and the names of values that were missing. */
export function renderTemplate(source: string, vars: TemplateVars, options: RenderOptions = {}): { text: string; missing: string[] } {
  const missing = new Set<string>();
  const raw = renderNodes(parseTemplate(source), [vars], options, missing);
  // Blocks that rendered nothing leave blank lines behind; keep at most one empty line in a row.
  const text = raw
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, missing: [...missing] };
}

/** Names a template reads outside {{#each}} loops, in the order they first appear. */
export function templateVariables(source: string): string[] {
  const seen: string[] = [];
  const add = (name: string) => {
    if (!seen.includes(name)) seen.push(name);
  };
  const walk = (nodes: Node[]) => {
    for (const node of nodes) {
      if (node.kind === "var") add(node.name);
      else if (node.kind === "if") {
        add(node.name);
        walk(node.then);
        walk(node.otherwise);
      } else if (node.kind === "each") add(node.name);
    }
  };
  walk(parseTemplate(source));
  return seen;
}

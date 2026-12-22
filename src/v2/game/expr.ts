/**
 * Condition expressions used in dialogue files: `flag.noor_free & !seen.b.dace.rule | voice.tell >= 4`.
 * Names resolve to numbers through a callback; anything non-zero is true.
 */
export type Expr =
  | { k: 'num'; v: number }
  | { k: 'name'; v: string }
  | { k: 'not'; a: Expr }
  | { k: 'bin'; op: string; a: Expr; b: Expr };

const TOKEN = /\s*(>=|<=|==|!=|[()!&|<>]|-?\d+(?:\.\d+)?|[A-Za-z_][\w.\-/]*)/y;

export function parseExpr(src: string): Expr {
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  let at = 0;
  while (at < src.length) {
    if (!src.slice(at).trim()) break;
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(src);
    if (!m) throw new Error(`Bad condition "${src}" at ${at}`);
    tokens.push(m[1] as string);
    at = TOKEN.lastIndex;
  }
  let i = 0;
  const peek = (): string | undefined => tokens[i];
  const take = (): string => tokens[i++] as string;
  const or = (): Expr => {
    let a = and();
    while (peek() === '|') {
      take();
      a = { k: 'bin', op: '|', a, b: and() };
    }
    return a;
  };
  const and = (): Expr => {
    let a = not();
    while (peek() === '&') {
      take();
      a = { k: 'bin', op: '&', a, b: not() };
    }
    return a;
  };
  const not = (): Expr => {
    if (peek() === '!') {
      take();
      return { k: 'not', a: not() };
    }
    return cmp();
  };
  const cmp = (): Expr => {
    const a = atom();
    const op = peek();
    if (op && ['>=', '<=', '==', '!=', '>', '<'].includes(op)) {
      take();
      return { k: 'bin', op, a, b: atom() };
    }
    return a;
  };
  const atom = (): Expr => {
    const t = take();
    if (t === undefined) throw new Error(`Condition "${src}" ends early`);
    if (t === '(') {
      const e = or();
      if (take() !== ')') throw new Error(`Missing ")" in "${src}"`);
      return e;
    }
    if (/^-?\d/.test(t)) return { k: 'num', v: Number(t) };
    if (/^[A-Za-z_]/.test(t)) return { k: 'name', v: t };
    throw new Error(`Unexpected "${t}" in "${src}"`);
  };
  const e = or();
  if (i < tokens.length) throw new Error(`Unexpected "${peek()}" in "${src}"`);
  return e;
}

export function evalExpr(e: Expr, get: (name: string) => number): number {
  switch (e.k) {
    case 'num':
      return e.v;
    case 'name':
      return get(e.v);
    case 'not':
      return evalExpr(e.a, get) ? 0 : 1;
    case 'bin': {
      const a = evalExpr(e.a, get);
      if (e.op === '&') return a && evalExpr(e.b, get) ? 1 : 0;
      if (e.op === '|') return a || evalExpr(e.b, get) ? 1 : 0;
      const b = evalExpr(e.b, get);
      switch (e.op) {
        case '>=':
          return a >= b ? 1 : 0;
        case '<=':
          return a <= b ? 1 : 0;
        case '==':
          return a === b ? 1 : 0;
        case '!=':
          return a !== b ? 1 : 0;
        case '>':
          return a > b ? 1 : 0;
        default:
          return a < b ? 1 : 0;
      }
    }
  }
}

/** Every name an expression reads (for the linter). */
export function exprNames(e: Expr, out: string[] = []): string[] {
  if (e.k === 'name') out.push(e.v);
  else if (e.k === 'not') exprNames(e.a, out);
  else if (e.k === 'bin') {
    exprNames(e.a, out);
    exprNames(e.b, out);
  }
  return out;
}

/**
 * Вычислитель арифметических выражений без eval.
 *
 * Грамматика:
 *   выражение → слагаемое (('+' | '−') слагаемое)*
 *   слагаемое → множитель (('*' | '/') множитель)*
 *   множитель → ('+' | '−')* постфикс
 *   постфикс  → первичное ('%')*
 *   первичное → число | '(' выражение ')'
 *
 * Проценты — постфиксный оператор: как доля он делит операнд на 100
 * (50% = 0.5), но в правой части «+» и «−» считается от левого значения
 * (200 + 10% = 220, 200 − 10% = 180). Ошибки возвращаются в CalcResult,
 * наружу исключения не вылетают.
 */

export type CalcError = 'empty' | 'syntax' | 'divisionByZero';

export type CalcResult =
  | { ok: true; value: number }
  | { ok: false; error: CalcError };

type BinaryOp = '+' | '-' | '*' | '/';

type Token =
  | { readonly type: 'number'; readonly value: number }
  | { readonly type: 'operator'; readonly value: BinaryOp }
  | { readonly type: 'lparen' }
  | { readonly type: 'rparen' }
  | { readonly type: 'percent' };

type AstNode =
  | { readonly kind: 'number'; readonly value: number }
  | { readonly kind: 'group'; readonly operand: AstNode }
  | { readonly kind: 'negate'; readonly operand: AstNode }
  | { readonly kind: 'percent'; readonly operand: AstNode; readonly count: number }
  | {
      readonly kind: 'binary';
      readonly op: BinaryOp;
      readonly left: AstNode;
      readonly right: AstNode;
    };

type BinaryNode = Extract<AstNode, { readonly kind: 'binary' }>;

/**
 * Внутренний сигнал об ошибке. Ловим его на границе API, чтобы наружу
 * не вылетало ни одного исключения.
 */
interface CalcFailure {
  readonly isCalcFailure: true;
  readonly error: CalcError;
}

function fail(error: CalcError): never {
  const failure: CalcFailure = { isCalcFailure: true, error };
  throw failure;
}

function isCalcFailure(error: unknown): error is CalcFailure {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { isCalcFailure?: unknown }).isCalcFailure === true
  );
}

const DECIMAL_SEPARATORS = new Set(['.', ',']);

/** Символы, которые пользователь может прислать вместо клавиатурных. */
const SYMBOL_REPLACEMENTS: Readonly<Record<string, string>> = {
  '×': '*',
  '÷': '/',
  '−': '-',
  '–': '-',
  '—': '-',
  '％': '%',
};

const SYMBOL_PATTERN = /[×÷−–—％]/g;

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

/** Убирает пробелы в любом месте и приводит «красивые» символы к ASCII. */
function normalizeInput(input: string): string {
  return input
    .replace(/\s+/g, '')
    .replace(SYMBOL_PATTERN, (symbol) => SYMBOL_REPLACEMENTS[symbol] ?? symbol);
}

interface ParsedNumber {
  readonly value: number;
  readonly nextIndex: number;
}

/** Читает число: цифры с необязательной дробной частью через точку или запятую. */
function readNumber(source: string, start: number): ParsedNumber {
  let index = start;
  let digitsCount = 0;
  let hasSeparator = false;

  while (index < source.length) {
    const char = source.charAt(index);
    if (isDigit(char)) {
      digitsCount += 1;
      index += 1;
      continue;
    }
    if (DECIMAL_SEPARATORS.has(char)) {
      // Второй разделитель в одном числе — это уже мусор (1,2,3 / 1..2).
      if (hasSeparator) fail('syntax');
      hasSeparator = true;
      index += 1;
      continue;
    }
    break;
  }

  // Разделитель не может стоять в конце числа (1.) и число не может быть пустым.
  if (digitsCount === 0 || (hasSeparator && DECIMAL_SEPARATORS.has(source.charAt(index - 1)))) {
    fail('syntax');
  }

  const value = Number(source.slice(start, index).replace(',', '.'));
  // Слишком длинное число превращается в Infinity — это переполнение.
  if (!Number.isFinite(value)) fail('syntax');

  return { value, nextIndex: index };
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < source.length) {
    const char = source.charAt(index);

    if (isDigit(char) || DECIMAL_SEPARATORS.has(char)) {
      const number = readNumber(source, index);
      tokens.push({ type: 'number', value: number.value });
      index = number.nextIndex;
      continue;
    }
    if (char === '+' || char === '-' || char === '*' || char === '/') {
      tokens.push({ type: 'operator', value: char });
      index += 1;
      continue;
    }
    if (char === '(') {
      tokens.push({ type: 'lparen' });
      index += 1;
      continue;
    }
    if (char === ')') {
      tokens.push({ type: 'rparen' });
      index += 1;
      continue;
    }
    if (char === '%') {
      tokens.push({ type: 'percent' });
      index += 1;
      continue;
    }

    // Буквы и прочий мусор.
    fail('syntax');
  }

  return tokens;
}

/** Рекурсивный спуск: строит AST по токенам, при ошибке бросает CalcFailure. */
class ExpressionParser {
  private position = 0;

  constructor(private readonly tokens: readonly Token[]) {}

  parse(): AstNode {
    const node = this.parseSum();
    // После выражения остались токены — значит, синтаксис неверный (2 3, ()).
    if (this.position < this.tokens.length) fail('syntax');
    return node;
  }

  private current(): Token | undefined {
    return this.tokens[this.position];
  }

  private parseSum(): AstNode {
    let node = this.parseProduct();
    for (;;) {
      const token = this.current();
      if (
        !token ||
        token.type !== 'operator' ||
        (token.value !== '+' && token.value !== '-')
      ) {
        return node;
      }
      this.position += 1;
      node = { kind: 'binary', op: token.value, left: node, right: this.parseProduct() };
    }
  }

  private parseProduct(): AstNode {
    let node = this.parseUnary();
    for (;;) {
      const token = this.current();
      if (
        !token ||
        token.type !== 'operator' ||
        (token.value !== '*' && token.value !== '/')
      ) {
        return node;
      }
      this.position += 1;
      node = { kind: 'binary', op: token.value, left: node, right: this.parseUnary() };
    }
  }

  private parseUnary(): AstNode {
    const token = this.current();
    if (token && token.type === 'operator' && (token.value === '+' || token.value === '-')) {
      this.position += 1;
      const operand = this.parseUnary();
      return token.value === '-' ? { kind: 'negate', operand } : operand;
    }
    return this.parsePostfix();
  }

  private parsePostfix(): AstNode {
    const operand = this.parsePrimary();
    let count = 0;
    while (this.current()?.type === 'percent') {
      this.position += 1;
      count += 1;
    }
    return count === 0 ? operand : { kind: 'percent', operand, count };
  }

  private parsePrimary(): AstNode {
    const token = this.current();
    if (!token) fail('syntax');

    if (token.type === 'number') {
      this.position += 1;
      return { kind: 'number', value: token.value };
    }

    if (token.type === 'lparen') {
      this.position += 1;
      const operand = this.parseSum();
      const closing = this.current();
      if (!closing || closing.type !== 'rparen') fail('syntax');
      this.position += 1;
      return { kind: 'group', operand };
    }

    // Пустые скобки, оператор вместо операнда, лишняя «)» — всё это сюда.
    fail('syntax');
  }
}

/** Переполнение double (Infinity/NaN) считаем синтаксической ошибкой. */
function ensureFinite(value: number): number {
  if (!Number.isFinite(value)) fail('syntax');
  return value;
}

/**
 * Доля для правой части «+»/«−»: если справа стоит процент (в том числе
 * со знаком, например «-10%»), он считается от левого операнда.
 * Возвращает null, если справа процент не стоит.
 */
function percentShare(node: AstNode): number | null {
  if (node.kind === 'percent') return evaluateAst(node);
  if (node.kind === 'negate') {
    const share = percentShare(node.operand);
    return share === null ? null : -share;
  }
  return null;
}

function evaluateBinary(node: BinaryNode): number {
  const left = evaluateAst(node.left);

  if (node.op === '+' || node.op === '-') {
    // Процент справа относителен левого значения: 200 + 10% = 220.
    const share = percentShare(node.right);
    if (share !== null) {
      const delta = left * share;
      return ensureFinite(node.op === '+' ? left + delta : left - delta);
    }
    const right = evaluateAst(node.right);
    return ensureFinite(node.op === '+' ? left + right : left - right);
  }

  const right = evaluateAst(node.right);
  if (node.op === '/') {
    if (right === 0) fail('divisionByZero');
    return ensureFinite(left / right);
  }
  return ensureFinite(left * right);
}

function evaluateAst(node: AstNode): number {
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'group':
      return evaluateAst(node.operand);
    case 'negate':
      return -evaluateAst(node.operand);
    case 'percent':
      // Каждый «%» — постфикс к текущему операнду, то есть деление на 100.
      return evaluateAst(node.operand) / 100 ** node.count;
    case 'binary':
      return evaluateBinary(node);
  }
}

const ROUND_SCALE = 1e10;

/**
 * Убирает двоичный мусор плавающей точки: 0.1 + 0.2 → 0.3.
 * Округляем до 10 знаков, но только у значений меньше 1e10: для больших сумм
 * умножение на 1e10 выходит за точность double, поэтому их не трогаем.
 */
function normalizeResult(value: number): number {
  if (!Number.isFinite(value)) return value;
  if (value === 0) return 0;
  if (Math.abs(value) >= ROUND_SCALE) return value;
  const rounded = Math.round(value * ROUND_SCALE) / ROUND_SCALE;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Вычисляет арифметическое выражение.
 * Возвращает результат либо код ошибки; исключения не бросает.
 */
export function evaluateExpression(input: string): CalcResult {
  if (input.trim().length === 0) {
    return { ok: false, error: 'empty' };
  }

  try {
    const tokens = tokenize(normalizeInput(input));
    const ast = new ExpressionParser(tokens).parse();
    const value = evaluateAst(ast);
    if (!Number.isFinite(value)) {
      return { ok: false, error: 'syntax' };
    }
    return { ok: true, value: normalizeResult(value) };
  } catch (error) {
    return { ok: false, error: isCalcFailure(error) ? error.error : 'syntax' };
  }
}

const MAX_RESULT_DECIMALS = 10;
/** Примерный предел точности double — пятнадцать значащих цифр. */
const RESULT_SIGNIFICANT_DIGITS = 15;

/**
 * Сколько знаков после запятой показывать: не больше 10 и не больше, чем
 * помещается в 15 значащих цифр (иначе на экран попадёт двоичный мусор).
 */
function resultDecimals(value: number): number {
  const magnitude = Math.max(1, Math.abs(value));
  const exponent = Math.floor(Math.log10(magnitude));
  const byPrecision = RESULT_SIGNIFICANT_DIGITS - 1 - exponent;
  return Math.max(0, Math.min(MAX_RESULT_DECIMALS, byPrecision));
}

/**
 * Форматирует результат для UI: целые без дробной части, дробные — с запятой
 * и без хвостовых нулей. Разделители тысяч не добавляет — это делает UI.
 */
export function formatCalcResult(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (value === 0) return '0';

  const fixed = value.toFixed(resultDecimals(value));
  if (fixed.includes('e') || fixed.includes('E')) {
    // toFixed отдаёт экспоненциальную запись только для очень больших чисел.
    return String(value);
  }

  const [integerPart, fractionPart = ''] = fixed.split('.');
  const trimmedFraction = fractionPart.replace(/0+$/, '');
  const text =
    trimmedFraction.length > 0 ? `${integerPart},${trimmedFraction}` : integerPart;

  // Отрицательный ноль после округления показываем как «0».
  return Number(text.replace(',', '.')) === 0 ? '0' : text;
}

/**
 * Предпросмотр для незаконченного выражения: отбрасывает хвостовые операторы
 * и закрывает незакрытые скобки, чтобы «456+» показывало 456 мягко.
 * Возвращает null, если считать нечего (пусто или деление на ноль).
 */
export function previewExpression(
  input: string,
): { ok: true; value: number } | null {
  const raw = input.trim();
  if (!raw) return null;

  const closeParens = (text: string): string => {
    let opens = 0;
    for (const ch of text) {
      if (ch === '(') opens += 1;
      else if (ch === ')') opens = Math.max(0, opens - 1);
    }
    return text + ')'.repeat(opens);
  };

  let base = raw.replace(/[+\-−×÷*/%]+$/u, '').trimEnd();
  if (!base) return null;

  for (let attempt = 0; attempt < 16; attempt += 1) {
    const res = evaluateExpression(closeParens(base));
    if (res.ok) return res;
    if (res.error === 'divisionByZero') return null;
    if (base.length <= 1) break;
    base = base
      .slice(0, -1)
      .replace(/[+\-−×÷*/%\s]+$/u, '')
      .trimEnd();
    if (!base) break;
  }
  return null;
}

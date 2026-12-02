import { evaluateExpression, formatCalcResult , previewExpression } from '../src/lib/calc';
import type { CalcError } from '../src/lib/calc';

/** Значение выражения; роняет тест, если вычислитель вернул ошибку. */
function calcValue(input: string): number {
  const result = evaluateExpression(input);
  expect(result.ok).toBe(true);
  return result.ok ? result.value : Number.NaN;
}

/** Код ошибки выражения; роняет тест, если вычисление неожиданно удалось. */
function calcError(input: string): CalcError {
  const result = evaluateExpression(input);
  expect(result.ok).toBe(false);
  return result.ok ? 'syntax' : result.error;
}

describe('вычислитель: приоритеты и ассоциативность', () => {
  it('умножение приоритетнее сложения', () => {
    expect(calcValue('2+3*4')).toBe(14);
  });

  it('скобки меняют приоритет', () => {
    expect(calcValue('(2+3)*4')).toBe(20);
  });

  it('сложение и вычитание левоассоциативны', () => {
    expect(calcValue('10-2-3')).toBe(5);
  });

  it('деление левоассоциативно', () => {
    expect(calcValue('8/4/2')).toBe(1);
  });

  it('понимает символы ×, ÷, −', () => {
    expect(calcValue('6×7')).toBe(42);
    expect(calcValue('8÷2')).toBe(4);
    expect(calcValue('5−2')).toBe(3);
  });
});

describe('вычислитель: унарные знаки', () => {
  it('унарный минус перед числом', () => {
    expect(calcValue('-5+3')).toBe(-2);
  });

  it('унарный минус перед скобками', () => {
    expect(calcValue('-(2+3)')).toBe(-5);
  });

  it('унарный минус после оператора', () => {
    expect(calcValue('3*-2')).toBe(-6);
  });

  it('унарный плюс не меняет значение', () => {
    expect(calcValue('+7')).toBe(7);
  });
});

describe('вычислитель: проценты', () => {
  it('прибавляет процент от левого значения', () => {
    expect(calcValue('200 + 10%')).toBe(220);
  });

  it('вычитает процент от левого значения', () => {
    expect(calcValue('200 − 10%')).toBe(180);
  });

  it('умножает на процент', () => {
    expect(calcValue('200 * 10%')).toBe(20);
  });

  it('делит на процент', () => {
    expect(calcValue('200 / 10%')).toBe(2000);
  });

  it('одиночный процент — это доля', () => {
    expect(calcValue('50%')).toBe(0.5);
    expect(calcValue('10%')).toBe(0.1);
  });

  it('процент берётся от выражения в скобках', () => {
    expect(calcValue('(100+50)%')).toBe(1.5);
  });
});

describe('вычислитель: дроби, запятая и пробелы', () => {
  it('складывает числа с запятой', () => {
    expect(calcValue('1,5+2,25')).toBe(3.75);
  });

  it('убирает плавающий мусор', () => {
    expect(formatCalcResult(calcValue('0.1+0.2'))).toBe('0,3');
  });

  it('игнорирует пробелы как разделители тысяч', () => {
    expect(calcValue('1 200,50*2')).toBe(2401);
    expect(calcValue('1 200 + 350')).toBe(1550);
    expect(calcValue('1 200,50')).toBe(1200.5);
  });
});

describe('вычислитель: ошибки', () => {
  it('пустая строка или только пробелы', () => {
    expect(calcError('')).toBe('empty');
    expect(calcError('   ')).toBe('empty');
  });

  it('незавершённые выражения', () => {
    expect(calcError('2+')).toBe('syntax');
    expect(calcError('(2+3')).toBe('syntax');
  });

  it('лишние операторы и мусор', () => {
    expect(calcError('2**3')).toBe('syntax');
    expect(calcError('abc')).toBe('syntax');
    expect(calcError('()')).toBe('syntax');
  });

  it('деление на ноль', () => {
    expect(calcError('1/0')).toBe('divisionByZero');
    expect(calcError('1/(1-1)')).toBe('divisionByZero');
  });

  it('переполнение — синтаксическая ошибка', () => {
    expect(calcError('9'.repeat(400))).toBe('syntax');
  });

  it('не бросает исключений на любой ввод', () => {
    const inputs = ['', ' ', 'abc', '2+', '(((', '%', '1,2,3', '1..2', ')', '2 3'];
    for (const input of inputs) {
      expect(() => evaluateExpression(input)).not.toThrow();
    }
  });
});

describe('вычислитель: большие суммы', () => {
  it('считает суммы около миллиарда', () => {
    expect(calcValue('999999999,99*2')).toBeCloseTo(1999999999.98, 2);
  });

  it('работает до 1e15', () => {
    expect(calcValue('999999999999999+1')).toBe(1e15);
  });
});

describe('formatCalcResult', () => {
  it('не показывает дробную часть у целых', () => {
    expect(formatCalcResult(1000)).toBe('1000');
  });

  it('использует запятую для дробей', () => {
    expect(formatCalcResult(1.5)).toBe('1,5');
  });

  it('убирает плавающий мусор', () => {
    expect(formatCalcResult(0.30000000000000004)).toBe('0,3');
  });

  it('сохраняет знак', () => {
    expect(formatCalcResult(-2)).toBe('-2');
  });

  it('обрезает дробь до 10 знаков', () => {
    expect(formatCalcResult(1 / 3)).toBe('0,3333333333');
  });
});

describe('предпросмотр незаконченных выражений', () => {
  it('хвостовой оператор не мешает посчитать', () => {
    expect(previewExpression('456+')).toEqual({ ok: true, value: 456 });
    expect(previewExpression('5*')).toEqual({ ok: true, value: 5 });
    expect(previewExpression('456+543')).toEqual({ ok: true, value: 999 });
    expect(previewExpression('1+2*3+')).toEqual({ ok: true, value: 7 });
  });

  it('незакрытая скобка закрывается автоматически', () => {
    expect(previewExpression('(2+3')).toEqual({ ok: true, value: 5 });
    expect(previewExpression('2*(3+')).toEqual({ ok: true, value: 6 });
  });

  it('если считать нечего — null, без ошибки', () => {
    expect(previewExpression('%')).toBeNull();
    expect(previewExpression('')).toBeNull();
    expect(previewExpression('   ')).toBeNull();
    expect(previewExpression('(')).toBeNull();
  });

  it('деление на ноль в предпросмотре не считается', () => {
    expect(previewExpression('5/0')).toBeNull();
  });

  it('длинные цепочки и десятичные', () => {
    expect(previewExpression('1+1+1+1+1+1+1+')).toEqual({ ok: true, value: 7 });
    const decimals = previewExpression('0,1+0,2+');
    expect(decimals?.ok).toBe(true);
    if (decimals?.ok) {
      expect(formatCalcResult(decimals.value)).toBe('0,3');
    }
  });
});

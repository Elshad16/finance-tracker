import { render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

import { Button, Chip } from '../src/components/ui';
import { colors } from '../src/theme';

function stylesOfAncestors(view: any, text: string) {
  const found: Record<string, unknown> = {};
  let node: any = view.getByText(text);
  while (node) {
    const style = StyleSheet.flatten(node.props?.style) as Record<string, unknown> | undefined;
    if (style) {
      for (const [key, value] of Object.entries(style)) {
        if (found[key] === undefined) found[key] = value;
      }
    }
    node = node.parent;
  }
  return found;
}

describe('визуальные кнопки', () => {
  it('Button рендерится с фоном, скруглением и высотой', async () => {
    const view = await render(<Button title="Сохранить" onPress={() => undefined} />);
    const styles = stylesOfAncestors(view, 'Сохранить');
    expect(styles.backgroundColor).toBe(colors.primary);
    expect(styles.borderRadius).toBeGreaterThan(0);
    expect(styles.height).toBeGreaterThanOrEqual(44);
  });

  it('Button уважает style заказчика (цвет и flex)', async () => {
    const view = await render(
      <Button
        title="Добавить"
        onPress={() => undefined}
        style={{ backgroundColor: '#123456', flex: 1 }}
      />,
    );
    const styles = stylesOfAncestors(view, 'Добавить');
    expect(styles.backgroundColor).toBe('#123456');
    expect(styles.flex).toBe(1);
  });

  it('ghost-Button остаётся кнопкой, даже если фон прозрачный', async () => {
    const view = await render(
      <Button
        title="Удалить"
        variant="ghost"
        onPress={() => undefined}
        style={{ backgroundColor: 'transparent' }}
      />,
    );
    const styles = stylesOfAncestors(view, 'Удалить');
    expect(styles.backgroundColor).toBe('transparent');
    expect(styles.height).toBeGreaterThanOrEqual(44);
    expect(styles.borderRadius).toBeGreaterThan(0);
  });

  it('Chip с активным состоянием имеет цветной фон', async () => {
    const view = await render(<Chip label="Все" active onPress={() => undefined} />);
    const styles = stylesOfAncestors(view, 'Все');
    expect(styles.backgroundColor).toBe(colors.primary);
    expect(styles.borderRadius).toBeGreaterThan(0);
  });

  it('неактивный Chip имеет фон-подложку, а не просто текст', async () => {
    const view = await render(<Chip label="Доходы" onPress={() => undefined} />);
    const styles = stylesOfAncestors(view, 'Доходы');
    expect(styles.backgroundColor).toBe(colors.surfaceAlt);
  });
});

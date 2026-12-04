import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';

import App from '../App';
import { resetMemoryRepository } from '../src/db/memory';
import { colors } from '../src/theme';
import { darkPalette, lightPalette } from '../src/theme/palettes';

jest.setTimeout(30000);

const FIND = { timeout: 10000 };

beforeEach(async () => {
  await AsyncStorage.clear();
  resetMemoryRepository();
});

describe('Приложение «Финансы»', () => {
  it('запускается и показывает главный экран с пустым состоянием', async () => {
    const view = await render(<App />);

    expect(await view.findByText('Мои финансы', {}, FIND)).toBeTruthy();
    expect(view.getByText('Общий баланс')).toBeTruthy();
    expect(view.getByText('Пока пусто')).toBeTruthy();
    expect(view.getByText('Доход')).toBeTruthy();
    expect(view.getByText('Расход')).toBeTruthy();
  });

  it('даёт добавлять расход через клавиатуру и показывает запись на главной', async () => {
    const view = await render(<App />);
    await view.findByText('Мои финансы', {}, FIND);

    await fireEvent.press(view.getByText('Расход'));
    expect(await view.findByText('Новая запись', {}, FIND)).toBeTruthy();

    await fireEvent.press(view.getByTestId('keypad-1'));
    await fireEvent.press(view.getByTestId('keypad-2'));
    await fireEvent.press(view.getByTestId('keypad-3'));

    await fireEvent.press(view.getByText('Добавить'));

    await waitFor(() => {
      expect(view.queryByText('Новая запись')).toBeNull();
    });

    // Операция попала в «Последние операции»: категория по умолчанию — Продукты.
    expect(await view.findByText('Продукты', {}, FIND)).toBeTruthy();
    expect(view.getAllByText(/\u2212123/).length).toBeGreaterThan(0);
    expect(view.queryByText('Пока пусто')).toBeNull();
  });

  it('переключает вкладки без падения', async () => {
    const view = await render(<App />);
    await view.findByText('Мои финансы', {}, FIND);

    await fireEvent.press(view.getByTestId('tab-transactions'));
    expect(await view.findByText('Сводка за месяц', {}, FIND)).toBeTruthy();

    await fireEvent.press(view.getByTestId('tab-stats'));
    expect(await view.findByText('Динамика за 6 месяцев', {}, FIND)).toBeTruthy();

    await fireEvent.press(view.getByTestId('tab-settings'));
    expect(await view.findByText('Базовая валюта', {}, FIND)).toBeTruthy();
    // Данные: JSON-бэкап остаётся, рядом появились PDF-экспорт и импорт.
    expect(view.getByText('Экспорт в PDF-отчёт')).toBeTruthy();
    expect(view.getByText('Импорт из PDF-отчёта')).toBeTruthy();
  });

  it('открывает экраны бюджетов и регулярных операций', async () => {
    const view = await render(<App />);
    await view.findByText('Мои финансы', {}, FIND);
    await fireEvent.press(view.getByTestId('tab-settings'));

    await fireEvent.press(await view.findByText('Бюджеты и лимиты', {}, FIND));
    expect(
      await view.findByText('Лимит на месяц в', { exact: false }, FIND),
    ).toBeTruthy();
    await fireEvent.press(view.getByText('Назад'));

    await fireEvent.press(await view.findByText('Регулярные операции', {}, FIND));
    expect(
      await view.findByText('Повторяющиеся операции создаются', { exact: false }, FIND),
    ).toBeTruthy();
  });

  it('переключает тему на тёмную', async () => {
    const view = await render(<App />);
    await view.findByText('Мои финансы', {}, FIND);
    await fireEvent.press(view.getByTestId('tab-settings'));
    await view.findByText('Оформление', {}, FIND);

    expect(colors.bg).toBe(lightPalette.bg);
    await fireEvent.press(view.getByText('Тёмная'));
    expect(colors.bg).toBe(darkPalette.bg);
  });

  it('открывает экран целей, создаёт цель и пополняет её', async () => {
    const view = await render(<App />);
    await view.findByText('Мои финансы', {}, FIND);

    await fireEvent.press(view.getByText('Поставьте цель'));
    expect(await view.findByText('Пока нет целей', {}, FIND)).toBeTruthy();

    await fireEvent.press(view.getByText('+ Цель'));
    await fireEvent.changeText(
      await view.findByPlaceholderText('Например, Ноутбук', {}, FIND),
      'Отпуск',
    );
    await fireEvent.changeText(view.getByPlaceholderText('0'), '100000');
    await fireEvent.press(view.getByText('Сохранить'));

    expect(await view.findByText('Отпуск', {}, FIND)).toBeTruthy();

    await fireEvent.press(view.getByText('+ Пополнить'));
    await fireEvent.changeText(await view.findByPlaceholderText('0', {}, FIND), '100000');
    await fireEvent.press(view.getByText('Сохранить'));

    const badges = await view.findAllByText('Достигнута', {}, FIND);
    expect(badges.length).toBeGreaterThan(0);
    expect(view.getByText('Достигнуто 1 из 1')).toBeTruthy();

    await fireEvent.press(view.getByText('Назад'));
    expect(await view.findByText('Ближайшая цель: Отпуск', {}, FIND)).toBeTruthy();
  });

  it('прячет фильтры операций за кнопкой и показывает активные фильтры', async () => {
    const view = await render(<App />);
    await view.findByText('Мои финансы', {}, FIND);
    await fireEvent.press(view.getByTestId('tab-transactions'));
    expect(await view.findByText('Сводка за месяц', {}, FIND)).toBeTruthy();

    // По умолчанию панель скрыта: её содержимого нет на экране.
    expect(view.queryByText('Тип')).toBeNull();
    expect(view.queryByText('Сбросить фильтры')).toBeNull();

    // Открываем панель фильтров кнопкой-иконкой.
    await fireEvent.press(view.getByLabelText('Фильтры'));
    expect(await view.findByText('Тип', {}, FIND)).toBeTruthy();

    // Выбираем фильтр «Весь период» — появляется индикация активных фильтров.
    await fireEvent.press(view.getByText('Весь период'));
    await waitFor(() => {
      expect(view.getByText('Сбросить фильтры')).toBeTruthy();
    });

    // Закрываем панель: содержимое панели исчезает, строка активных фильтров остаётся.
    await fireEvent.press(view.getByLabelText('Фильтры'));
    await waitFor(() => {
      expect(view.queryByText('Тип')).toBeNull();
    });
    expect(view.getByText('Весь период')).toBeTruthy();
  });
});

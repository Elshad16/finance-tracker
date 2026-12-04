/* Моки нативных модулей и окружения для UI-тестов. */

// Без этого флага React 19 не флашит обновления внутри act() и запросы видят
// устаревшее дерево.
global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Мок библиотеки экспортирует всё через `default`, поэтому берём именно его.
jest.mock('react-native-safe-area-context', () => {
  const mock = require('react-native-safe-area-context/jest/mock');
  return mock.default ?? mock;
});

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setNotificationChannelAsync: jest.fn(async () => null),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => 'notification-id'),
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DAILY: 'daily' },
}));

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  documentDirectory: 'file:///documents/',
  writeAsStringAsync: jest.fn(async () => undefined),
  readAsStringAsync: jest.fn(async () => '{}'),
  EncodingType: { UTF8: 'utf8' },
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

// В тестах язык фиксируем на русском, чтобы тексты были предсказуемы.
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'ru', languageTag: 'ru-RU' }],
}));

// В тестах нативная SQLite недоступна: приложение прозрачно уйдёт
// на хранилище в памяти (src/db/memory.ts).
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => {
    throw new Error('SQLite недоступен в тестовом окружении');
  }),
}));

jest.mock('react-native-svg', () => {
  const React = require('react');
  const { View } = require('react-native');
  const stub = (name) => {
    const Component = (props) => React.createElement(View, props, props.children);
    Component.displayName = name;
    return Component;
  };
  return {
    __esModule: true,
    default: stub('Svg'),
    Svg: stub('Svg'),
    Circle: stub('Circle'),
    G: stub('G'),
    Path: stub('Path'),
    Rect: stub('Rect'),
    Line: stub('Line'),
    Text: stub('SvgText'),
    Defs: stub('Defs'),
    ClipPath: stub('ClipPath'),
    RadialGradient: stub('RadialGradient'),
    LinearGradient: stub('SvgLinearGradient'),
    Stop: stub('Stop'),
  };
});

jest.mock('expo-linear-gradient', () => {
  const React = require('react');
  const { View } = require('react-native');
  const LinearGradient = (props) =>
    React.createElement(View, { style: props.style }, props.children);
  LinearGradient.displayName = 'LinearGradient';
  return { __esModule: true, LinearGradient, default: LinearGradient };
});

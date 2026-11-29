import { themedStyles } from '../theme';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryAvatar } from '../components/TxRow';
import { useT } from '../i18n';
import { categoryName } from '../i18n/labels';
import { Button, Segmented } from '../components/ui';
import { categoryPalette, colors, radius, spacing } from '../theme';
import { useApp } from '../store/AppContext';
import type { Category, TxType } from '../types';

const EMOJIS = [
  '🛒', '☕', '🚌', '🏠', '💡', '📱', '💊', '👕', '🎮', '🧸',
  '📚', '🎁', '✈️', '💅', '🔄', '📦', '💰', '💻', '🏷️', '🏦',
  '➕', '🍔', '🚕', '⛽️', '🎬', '🐶', '🏋️', '🎓', '💎', '🧾',
];

export function CategoriesScreen({ onClose }: { onClose: () => void }) {
  const { data, addCategory, updateCategory, deleteCategory } = useApp();
  const { t, p } = useT();
  const insets = useSafeAreaInsets();
  const [type, setType] = useState<TxType>('expense');
  const [editing, setEditing] = useState<Category | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  const list = useMemo(
    () => data.categories.filter((c) => c.type === type),
    [data.categories, type],
  );

  const usage = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of data.transactions) {
      map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + 1);
    }
    return map;
  }, [data.transactions]);

  const openNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setEditorOpen(true);
  };

  const askDelete = (cat: Category) => {
    const used = usage.get(cat.id) ?? 0;
    Alert.alert(
      t('categoriesScreen.deleteTitle'),
      used > 0
        ? t('categoriesScreen.deleteUsed', { count: used })
        : t('categoriesScreen.deletePlain'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => deleteCategory(cat.id),
        },
      ],
    );
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={10} style={styles.headerBtn}>
          <Text style={styles.back}>‹ {t('common.back')}</Text>
        </Pressable>
        <Text style={styles.title}>{t('categoriesScreen.title')}</Text>
        <Pressable onPress={openNew} hitSlop={10} style={styles.headerBtn}>
          <Text style={styles.add}>{t('categoriesScreen.newAction')}</Text>
        </Pressable>
      </View>

      <View style={styles.segmentWrap}>
        <Segmented
          value={type}
          onChange={(k) => setType(k as TxType)}
          options={[
            { key: 'expense', label: t('categoriesScreen.expense'), color: colors.expense },
            { key: 'income', label: t('categoriesScreen.income'), color: colors.income },
          ]}
        />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
        showsVerticalScrollIndicator={false}
      >
        {list.map((cat) => (
          <Pressable
            key={cat.id}
            onPress={() => openEdit(cat)}
            onLongPress={() => askDelete(cat)}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
          >
            <CategoryAvatar category={cat} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{categoryName(cat)}</Text>
              <Text style={styles.meta}>
                {usage.get(cat.id) ?? 0} {p('plural.operationsShort', usage.get(cat.id) ?? 0)}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        ))}
        <Text style={styles.hint}>{t('categoriesScreen.hint')}</Text>
      </ScrollView>

      <CategoryEditor
        visible={editorOpen}
        type={type}
        category={editing}
        onClose={() => setEditorOpen(false)}
        onSave={(payload) => {
          if (editing) {
            // Если стандартную категорию переименовали — она становится пользовательской.
            const renamed = payload.name !== categoryName(editing);
            updateCategory(editing.id, {
              ...payload,
              nameKey: renamed ? undefined : editing.nameKey,
            });
          } else {
            addCategory({ ...payload, type });
          }
          setEditorOpen(false);
        }}
        onDelete={
          editing
            ? () => {
                setEditorOpen(false);
                askDelete(editing);
              }
            : undefined
        }
      />
    </View>
  );
}

function CategoryEditor({
  visible,
  type,
  category,
  onClose,
  onSave,
  onDelete,
}: {
  visible: boolean;
  type: TxType;
  category: Category | null;
  onClose: () => void;
  onSave: (payload: { name: string; icon: string; color: string }) => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(EMOJIS[0]);
  const [color, setColor] = useState(categoryPalette[0]);
  const { t } = useT();

  React.useEffect(() => {
    if (!visible) return;
    setName(categoryName(category));
    setIcon(category?.icon ?? EMOJIS[0]);
    setColor(category?.color ?? categoryPalette[0]);
  }, [visible, category]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>
            {category ? t('categoriesScreen.editTitle') : t('categoriesScreen.newTitle')}
          </Text>

          <View style={styles.previewRow}>
            <CategoryAvatar category={{ ...(category ?? { id: 'x', type }), icon, color, name }} size={52} />
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={t('categoriesScreen.namePlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              maxLength={24}
            />
          </View>

          <Text style={styles.label}>{t('categoriesScreen.icon')}</Text>
          <ScrollView style={{ maxHeight: 132 }} showsVerticalScrollIndicator={false}>
            <View style={styles.emojiGrid}>
              {EMOJIS.map((e) => (
                <Pressable
                  key={e}
                  onPress={() => setIcon(e)}
                  style={[styles.emojiCell, e === icon && styles.emojiActive]}
                >
                  <Text style={styles.emoji}>{e}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>

          <Text style={styles.label}>{t('categoriesScreen.color')}</Text>
          <View style={styles.colorRow}>
            {categoryPalette.map((c) => (
              <Pressable
                key={c}
                onPress={() => setColor(c)}
                style={[
                  styles.colorDot,
                  { backgroundColor: c },
                  c === color && styles.colorActive,
                ]}
              />
            ))}
          </View>

          <Button
            title={
              category ? t('categoriesScreen.saveEdit') : t('categoriesScreen.addCategory')
            }
            onPress={() => {
              if (!name.trim()) return;
              onSave({ name: name.trim(), icon, color });
            }}
            disabled={!name.trim()}
            style={{ marginTop: spacing.lg }}
          />
          {onDelete ? (
            <Button
              title={t('categoriesScreen.deleteCategory')}
              variant="ghost"
              onPress={onDelete}
              textStyle={{ color: colors.expense }}
              style={{ marginTop: spacing.sm, backgroundColor: 'transparent' }}
            />
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerBtn: { minWidth: 80 },
  back: { color: colors.textDim, fontSize: 15 },
  add: { color: colors.primaryHi, fontSize: 15, fontWeight: '600', textAlign: 'right' },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  segmentWrap: { paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  content: {
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    marginBottom: spacing.sm,
  },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  chevron: { color: colors.textMuted, fontSize: 20 },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: spacing.md,
    lineHeight: 18,
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: spacing.lg },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 16,
  },
  label: { color: colors.textMuted, fontSize: 12, marginTop: spacing.lg, marginBottom: spacing.sm },
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  emojiCell: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  emojiActive: { borderWidth: 1.5, borderColor: colors.primary },
  emoji: { fontSize: 20 },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  colorDot: { width: 30, height: 30, borderRadius: 15 },
  colorActive: { borderWidth: 2, borderColor: colors.white },
}));

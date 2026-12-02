import { themedStyles } from '../theme';
import React from 'react';
import { Modal, type ModalProps } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

/**
 * Полноэкранное модальное окно с собственным SafeAreaProvider.
 *
 * Modal на Android рисуется в отдельном окне поверх статус-бара
 * (statusBarTranslucent), поэтому инсеты корневого провайдера туда не
 * доходят и содержимое наезжает на системные панели. Внутри Modal создаём
 * свой провайдер и SafeAreaView с отступами сверху/снизу.
 */
export function ScreenModal({
  visible,
  animationType = 'slide',
  presentationStyle = 'fullScreen',
  statusBarTranslucent = true,
  onRequestClose,
  children,
}: {
  visible: boolean;
  animationType?: ModalProps['animationType'];
  presentationStyle?: ModalProps['presentationStyle'];
  statusBarTranslucent?: boolean;
  onRequestClose?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      animationType={animationType}
      presentationStyle={presentationStyle}
      statusBarTranslucent={statusBarTranslucent}
      onRequestClose={onRequestClose}
    >
      <SafeAreaProvider>
        <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
          {children}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
}));

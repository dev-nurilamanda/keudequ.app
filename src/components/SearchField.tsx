import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { colors, font } from '../theme';

export function SearchField({
  value,
  onChangeText,
  placeholder = 'Cari nama, kategori, atau sumber',
  autoFocus,
  style,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.wrap, style]}>
      <Ionicons name="search" size={20} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={styles.input}
        returnKeyType="search"
        autoCorrect={false}
        autoFocus={autoFocus}
        accessibilityLabel="Cari produk"
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityLabel="Hapus pencarian">
          <Ionicons name="close-circle" size={20} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: colors.card,
  },
  input: { flex: 1, ...font(500, 15), paddingVertical: 0 },
});

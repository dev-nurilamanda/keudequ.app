import { Ionicons } from '@expo/vector-icons';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputProps } from 'react-native';
import { applyMoneyEdit, moneyField } from '../lib/money';
import { InfoLabel } from './InfoTip';
import { colors, font } from '../theme';

/** Baris isian di dalam kartu: label kiri (+ ⓘ bila perlu penjelasan), kontrol kanan. */
export function FormRow({ label, info, sub, children }: { label: string; info?: string; sub?: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <InfoLabel label={label} info={info} />
        {/* sub = data singkat (mis. "Stok 12"), bukan kalimat penjelas — penjelasan masuk ⓘ */}
        {sub ? <Text style={font(500, 12, colors.muted)}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/**
 * Kotak uang "Rp ____" rata kanan, angka besar. Nilai = teks angka mentah.
 * Tanpa kedip (video 42184): TextInput menyimpan angka mentah persis seperti diketik (teksnya transparan),
 * angka bertitik digambar di atasnya. Dulu TextInput berisi teks bertitik → tiap ketikan Android
 * menulis "5088" dulu, lalu ditimpa "5.088" satu frame kemudian.
 */
export function MoneyInput({
  value,
  onChangeText,
  onFocus,
  onBlur,
  error,
  ...rest
}: { error?: boolean; value: string; onChangeText: (t: string) => void } & Omit<TextInputProps, 'value' | 'onChangeText'>) {
  const { input, display } = moneyField(value);
  const narrow = useWindowDimensions().width < 380;
  const [focused, setFocused] = useState(false);
  // Baru disentuh = seluruh angka terpilih (ketikan pertama mengganti angka lama), seperti selectTextOnFocus.
  const [selected, setSelected] = useState(false);
  // Pilihan asli saat ini (dibaca di onChangeText, sebelum Android melaporkan kursor barunya).
  const range = useRef(false);
  return (
    // Lebar tetap (muat Rp9.999.999.999): kotak & "Rp" tidak bergeser setiap angka bertambah.
    <View style={[styles.money, narrow && styles.narrow, error && fieldError]}>
      <Text style={font(600, 13, colors.muted)}>Rp</Text>
      <View style={styles.field}>
        <View style={styles.shown} pointerEvents="none">
          <Text
            style={[font(700, 18, display ? colors.ink : colors.muted), selected && display ? styles.selected : null]}
            numberOfLines={1}
          >
            {display || '0'}
          </Text>
          {focused && !selected ? <View style={styles.caret} /> : null}
        </View>
        <TextInput
          value={input}
          onChangeText={(t) => {
            // Kursor asli tak terlihat dan bisa di tengah (video 42238): angka selalu di ujung kanan.
            const next = applyMoneyEdit(input, t, range.current);
            range.current = false;
            setSelected(false);
            onChangeText(next);
          }}
          keyboardType="number-pad"
          selectTextOnFocus
          caretHidden
          // Sorotan & pegangan asli disembunyikan: teks asli (tanpa titik) tidak sejajar dengan tampilan.
          selectionColor="transparent"
          selectionHandleColor="transparent"
          contextMenuHidden
          onFocus={(e) => {
            setFocused(true);
            range.current = !!input;
            setSelected(!!input);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            range.current = false;
            setSelected(false);
            onBlur?.(e);
          }}
          onSelectionChange={(e) => {
            const { start, end } = e.nativeEvent.selection;
            range.current = end > start;
            setSelected(end > start);
          }}
          style={[font(700, 18, colors.ink), styles.moneyInput]}
          {...rest}
        />
      </View>
    </View>
  );
}

/** Bingkai merah untuk isian wajib yang masih kosong. */
export const fieldError = { borderWidth: 1.5, borderColor: colors.loss };

/** Alasan di bawah isian wajib. */
export function FieldError({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <View style={styles.error}>
      <Ionicons name="alert-circle" size={14} color={colors.loss} />
      <Text style={font(600, 12.5, colors.loss)}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  flex: { flex: 1, gap: 2 },
  money: {
    width: 184,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.field,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 14,
    gap: 4,
  },
  // HP kecil: labelnya (mis. "Jumlah masuk" + ⓘ) tidak tertindih kotak.
  narrow: { width: 158 },
  error: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 5, paddingHorizontal: 18, paddingBottom: 10 },
  field: { flex: 1, justifyContent: 'center' },
  shown: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  selected: { backgroundColor: '#BFE8D4', borderRadius: 4 },
  caret: { width: 2, height: 22, marginLeft: 1, borderRadius: 1, backgroundColor: colors.profit },
  // Kotak asli tak terlihat (opacity 0): hanya menerima ketikan; yang terlihat adalah `shown`.
  // Jangan pakai warna teks 'transparent': Android mengabaikannya → angka mentah "20000"
  // tercetak menumpuk di bawah "20.000" (Tarif admin, build #52, foto 42230).
  moneyInput: { textAlign: 'right', paddingVertical: 0, height: 44, opacity: 0 },
});

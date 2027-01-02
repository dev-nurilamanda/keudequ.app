import { Ionicons } from '@expo/vector-icons';
import { createContext, useContext, useEffect, useImperativeHandle, useState, type ReactNode, type Ref } from 'react';
import { BackHandler, Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, font } from '../theme';
import { BottomPanel } from './BottomPanel';
import { Divider } from './Card';
import { Pressable } from './Pressable';

export type MenuItem = { value: string; title: string; sub?: string; right?: string };
type Menu = {
  title: string;
  items: MenuItem[];
  value?: string;
  onPick: (value: string) => void;
  /** Ada = kolom cari; mengembalikan yang cocok, dan `custom` bila ketikannya boleh dipakai sendiri. */
  search?: (q: string) => { items: MenuItem[]; custom?: string };
};
/** Tombol kembali HP di dalam Modal hanya sampai ke Modal-nya: true = pilihannya yang ditutup. */
export type MenuHandle = { close: () => boolean };

const Ctx = createContext<(m: Menu) => void>(() => undefined);
/** Buka pilihan dropdown sebagai lembar dari bawah, digambar oleh MenuHost terdekat. */
export const useMenu = () => useContext(Ctx);

export function MenuHost({ handle, children }: { handle?: Ref<MenuHandle>; children: ReactNode }) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const open = !!menu;
  const [show] = useState(() => (m: Menu) => {
    Keyboard.dismiss();
    setMenu(m);
  });
  useImperativeHandle(handle, () => ({
    close: () => {
      setMenu(null);
      return open;
    },
  }), [open]);
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setMenu(null);
      return true;
    });
    return () => sub.remove();
  }, [open]);
  return (
    <Ctx.Provider value={show}>
      <View style={styles.flex}>
        {children}
        {menu ? <MenuPanel menu={menu} onClose={() => setMenu(null)} /> : null}
      </View>
    </Ctx.Provider>
  );
}

function MenuPanel({ menu, onClose }: { menu: Menu; onClose: () => void }) {
  const [q, setQ] = useState('');
  const { items, custom } = menu.search ? menu.search(q) : { items: menu.items, custom: undefined };
  const pick = (v: string) => {
    onClose();
    menu.onPick(v);
  };
  return (
    <BottomPanel
      title={menu.title}
      onClose={onClose}
      tall={!!menu.search}
      top={
        menu.search ? (
          <View style={styles.search}>
            <Ionicons name="search" size={17} color={colors.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Cari atau ketik nama lain"
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              maxLength={40}
              style={[font(500, 15), styles.flex, styles.input]}
            />
          </View>
        ) : null
      }
    >
      <View accessibilityRole="radiogroup">
        {items.map((o, i) => {
          const on = o.value === menu.value;
          return (
            <View key={o.value}>
              {i ? <Divider /> : null}
              <Pressable onPress={() => pick(o.value)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
                <View style={styles.flex}>
                  <Text style={font(on ? 700 : 500, 15)} numberOfLines={1}>{o.title}</Text>
                  {o.sub ? <Text style={font(500, 12, colors.muted)}>{o.sub}</Text> : null}
                </View>
                {o.right ? <Text style={font(700, 14.5)}>{o.right}</Text> : null}
                <View style={styles.check}>{on ? <Ionicons name="checkmark" size={19} color={colors.profit} /> : null}</View>
              </Pressable>
            </View>
          );
        })}
      </View>
      {custom ? (
        <>
          {items.length ? <Divider /> : null}
          <Pressable onPress={() => pick(custom)} accessibilityRole="button" style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
            <Ionicons name="add" size={18} color={colors.ink} />
            <Text style={[font(600, 15), styles.flex]} numberOfLines={1}>Pakai “{custom}”</Text>
            <Text style={font(500, 12, colors.muted)}>tidak ada di daftar</Text>
          </Pressable>
        </>
      ) : null}
    </BottomPanel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, minHeight: 56, paddingVertical: 8 },
  pressed: { backgroundColor: colors.pressed },
  check: { width: 20, alignItems: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 24, backgroundColor: colors.field, marginHorizontal: 16, marginBottom: 6, paddingHorizontal: 16 },
  input: { paddingVertical: 0 },
});

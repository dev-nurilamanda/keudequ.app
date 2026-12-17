import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { PillButton } from '../components/PillButton';
import { Sheet } from '../components/Sheet';
import { TextField } from '../components/TextField';
import { renameBusiness, type Business } from '../lib/business';

/** Pengaturan → Nama usaha. */
export function BusinessNameSheet({ visible, business, onClose }: { visible: boolean; business: Business; onClose: () => void }) {
  const [name, setName] = useState(business.name);
  useEffect(() => {
    if (visible) setName(business.name);
  }, [visible, business.name]);

  const n = name.trim();
  const save = () => {
    if (!n || n === business.name) return onClose();
    renameBusiness(business.id, n).catch((e: Error) => Alert.alert('Gagal mengubah nama', e.message));
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      title="Nama usaha"
      onClose={onClose}
      footer={<PillButton title="Simpan" onPress={save} disabled={!n} />}
    >
      <View style={styles.body}>
        <TextField
          label="Nama usaha"
          hint="Tampil di aplikasi; nanti juga di struk."
          value={name}
          onChangeText={setName}
          maxLength={60}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={save}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { padding: 16 } });

import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';

/**
 * Pengingat bon (Nuril 25 Des): sekali sehari, hanya selama masih ada bon belum lunas.
 * Dijadwalkan di HP (tanpa server, tanpa internet). Tanpa nama & jumlah: layar kunci bisa dilihat orang lain.
 */
const ID = 'bon-harian';
const CHANNEL = 'bon';
const HOUR = 20;

// Tanpa ini, notifikasi tidak tampil saat aplikasi sedang terbuka.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

async function turnOn() {
  // Android 13+: channel harus ada dulu, baru dialog izin bisa muncul.
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Pengingat bon', importance: Notifications.AndroidImportance.HIGH });
  const now = await Notifications.getPermissionsAsync();
  const ok = now.granted || (now.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
  if (!ok) return; // ditolak = tidak dipaksa; bon tetap ada di Pelunasan
  // ID tetap: jadwal lama diganti, tidak pernah dobel.
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: { title: 'Masih ada bon yang belum lunas', body: 'Cek catatan janji bayarnya di Pelunasan.' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: HOUR, minute: 0, channelId: CHANNEL },
  });
}

async function turnOff() {
  await Notifications.cancelScheduledNotificationAsync(ID);
  await Notifications.dismissNotificationAsync(ID);
}

// Satu per satu: "matikan" yang lambat tidak boleh menimpa "nyalakan" yang datang sesudahnya.
let queue: Promise<unknown> = Promise.resolve();
const run = (job: () => Promise<void>) => {
  queue = queue.then(job).catch((e) => console.warn('Pengingat bon', e));
};

/** `hasBon` null = data bon belum dimuat (jadwal dibiarkan). `onOpen` = notifikasinya diketuk. */
export function useBonReminder(hasBon: boolean | null, onOpen: () => void) {
  useEffect(() => {
    if (hasBon !== null) run(hasBon ? turnOn : turnOff);
  }, [hasBon]);
  // Keluar akun: jangan mengingatkan bon milik akun yang sudah tidak dibuka.
  useEffect(() => () => run(turnOff), []);

  const tapped = Notifications.useLastNotificationResponse();
  const open = useRef(onOpen);
  useEffect(() => {
    open.current = onOpen;
  });
  useEffect(() => {
    if (tapped?.notification.request.identifier !== ID) return;
    open.current();
    // Sudah dibuka: jangan terbuka lagi saat layar ini dibangun ulang.
    Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
  }, [tapped]);
}

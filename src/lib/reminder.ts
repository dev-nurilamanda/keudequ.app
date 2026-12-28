import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { alarmTimes, type Note } from './notes';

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

/** Android 13+: channel harus ada dulu, baru dialog izin bisa muncul. Ditolak = tidak dipaksa. */
async function allowed(channel: string, name: string) {
  await Notifications.setNotificationChannelAsync(channel, { name, importance: Notifications.AndroidImportance.HIGH });
  const now = await Notifications.getPermissionsAsync();
  return now.granted || (now.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
}

async function turnOn() {
  if (!(await allowed(CHANNEL, 'Pengingat bon'))) return; // bon tetap ada di Pelunasan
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
  queue = queue.then(job).catch((e) => console.warn('Pengingat', e));
};

/** `hasBon` null = data bon belum dimuat (jadwal dibiarkan). `onOpen` = notifikasinya diketuk. */
export function useBonReminder(hasBon: boolean | null, onOpen: () => void) {
  useEffect(() => {
    if (hasBon !== null) run(hasBon ? turnOn : turnOff);
  }, [hasBon]);
  // Keluar akun: jangan mengingatkan bon milik akun yang sudah tidak dibuka.
  useEffect(() => () => run(turnOff), []);

  useTapped((id) => id === ID, onOpen);
}

/** Notifikasi yang cocok diketuk → `onOpen`, sekali saja. */
function useTapped(mine: (id: string) => boolean, onOpen: () => void) {
  const tapped = Notifications.useLastNotificationResponse();
  const now = useRef({ mine, onOpen });
  useEffect(() => {
    now.current = { mine, onOpen };
  });
  useEffect(() => {
    const id = tapped?.notification.request.identifier;
    if (!id || !now.current.mine(id)) return;
    now.current.onOpen();
    // Sudah dibuka: jangan terbuka lagi saat layar ini dibangun ulang.
    Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
  }, [tapped]);
}

/**
 * Pengingat (catatan pemilik): notifikasi pada tanggal berakhirnya, jam dari notes.ts.
 * Isi catatan sengaja tidak ditulis: layar kunci bisa dilihat orang lain.
 */
const NOTE = 'ingat-';
const NOTE_CHANNEL = 'ingat';
const isNote = (id: string) => id.startsWith(NOTE);

async function syncNotes(times: number[]) {
  const want = new Set(times.map((t) => `${NOTE}${t}`));
  const [planned, shown] = await Promise.all([Notifications.getAllScheduledNotificationsAsync(), Notifications.getPresentedNotificationsAsync()]);
  const have = planned.map((n) => n.identifier).filter(isNote);
  // Yang sudah Selesai: jadwalnya dibatalkan, dan yang masih tergantung di layar ditutup.
  for (const id of have) if (!want.has(id)) await Notifications.cancelScheduledNotificationAsync(id);
  for (const id of shown.map((n) => n.request.identifier).filter(isNote)) if (!want.has(id)) await Notifications.dismissNotificationAsync(id);
  const add = times.filter((t) => t > Date.now() && !have.includes(`${NOTE}${t}`));
  if (!add.length || !(await allowed(NOTE_CHANNEL, 'Pengingat'))) return;
  for (const t of add) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${NOTE}${t}`,
      content: { title: 'Ada pengingat yang berakhir hari ini', body: 'Ketuk untuk melihat catatannya.' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: t, channelId: NOTE_CHANNEL },
    });
  }
}

/** `open` null = belum dimuat atau kasir (jadwal dibiarkan). */
export function useNoteReminder(open: Note[] | null, onOpen: () => void) {
  const key = open ? alarmTimes(open).join() : null;
  useEffect(() => {
    if (key !== null) run(() => syncNotes(key ? key.split(',').map(Number) : []));
  }, [key]);
  // Keluar akun: jangan mengingatkan catatan milik akun yang sudah tidak dibuka.
  useEffect(() => () => run(() => syncNotes([])), []);
  useTapped(isNote, onOpen);
}

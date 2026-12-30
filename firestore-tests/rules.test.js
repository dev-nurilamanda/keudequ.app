import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteField, doc, getDoc, getDocs, increment, serverTimestamp, setDoc, updateDoc, deleteDoc, query, where, writeBatch } from 'firebase/firestore';

let env;
const OWNER = 'nuril';
const CASHIER = 'kasir1';
const STRANGER = 'orangLain';
const BIZ = 'businesses/keude1';

const db = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-keudequ',
    firestore: { rules: readFileSync('../firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const f = ctx.firestore();
    await setDoc(doc(f, BIZ), {
      name: 'Keude Nuril',
      ownerUid: OWNER,
      members: { [OWNER]: 'owner', [CASHIER]: 'cashier' },
    });
    await setDoc(doc(f, `${BIZ}/products/kopi`), { name: 'Kopi', type: 'goods', category: 'Lainnya', price: 5000, stock: 10 });
    // Produk versi lama (sebelum ADR-007): tanpa type/category.
    await setDoc(doc(f, `${BIZ}/products/lama`), { name: 'Casing', price: 15000, stock: 2 });
    await setDoc(doc(f, `${BIZ}/sales/s1`), { items: [{}], total: 5000, cashierUid: OWNER });
  });
});

const sale = (uid, extra = {}) => ({
  items: [{ productId: 'kopi', name: 'Kopi', price: 5000, qty: 1 }],
  total: 5000,
  cashierUid: uid,
  clientCreatedAt: 1,
  negativeStock: [],
  profit: 0,
  paymentMethod: 'cash',
  paid: 5000,
  change: 0,
  day: '2026-12-17',
  ...extra,
});

describe('Orang lain (login Google berbeda)', () => {
  it('TIDAK bisa membaca data usaha', () => assertFails(getDoc(doc(db(STRANGER), BIZ))));
  it('TIDAK bisa membaca penjualan', () => assertFails(getDoc(doc(db(STRANGER), `${BIZ}/sales/s1`))));
  it('TIDAK bisa membaca produk', () => assertFails(getDoc(doc(db(STRANGER), `${BIZ}/products/kopi`))));
  it('TIDAK bisa mencatat penjualan', () =>
    assertFails(setDoc(doc(db(STRANGER), `${BIZ}/sales/x`), sale(STRANGER))));
  it('TIDAK bisa menyusupkan diri sebagai anggota', () =>
    assertFails(updateDoc(doc(db(STRANGER), BIZ), { [`members.${STRANGER}`]: 'owner' })));
  it('bisa membuat usahanya sendiri', () =>
    assertSucceeds(setDoc(doc(db(STRANGER), 'businesses/keude2'), {
      name: 'Keude Lain', ownerUid: STRANGER, members: { [STRANGER]: 'owner' },
    })));
  it('TIDAK bisa membuat usaha atas nama orang lain', () =>
    assertFails(setDoc(doc(db(STRANGER), 'businesses/keude3'), {
      name: 'Palsu', ownerUid: OWNER, members: { [OWNER]: 'owner' },
    })));
});

describe('Produk', () => {
  const p = (extra = {}) => ({ name: 'Tempered glass', type: 'goods', category: 'Aksesoris', price: 25000, cost: 10000, stock: 5, unit: 'pcs', ...extra });
  it('pemilik bisa menambah produk valid', () =>
    assertSucceeds(setDoc(doc(db(OWNER), `${BIZ}/products/teh`), p())));
  it('pemilik bisa menyimpan provider & status "Masih dijual"', () =>
    assertSucceeds(setDoc(doc(db(OWNER), `${BIZ}/products/tsel20`), {
      name: 'Telkomsel 20rb', type: 'digital', category: 'Pulsa', price: 22000, cost: 20500,
      source: 'WeKios', provider: 'Telkomsel', active: false,
    })));
  it('TIDAK bisa provider lebih dari 40 karakter', () =>
    assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/x`), p({ provider: 'x'.repeat(41) }))));
  it('TIDAK bisa provider bukan teks', () =>
    assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/x`), p({ provider: 5 }))));
  it('TIDAK bisa status dijual bukan true/false', () =>
    assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/x`), p({ active: 'ya' }))));
  it('kasir TIDAK bisa mematikan produk', () =>
    assertFails(updateDoc(doc(db(CASHIER), `${BIZ}/products/kopi`), { active: false })));
  it('TIDAK bisa nama kosong', () =>
    assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/teh`), p({ name: '' }))));
  it('TIDAK bisa harga negatif', () =>
    assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/teh`), p({ price: -1 }))));
  it('TIDAK bisa harga pecahan (Rupiah bulat)', () =>
    assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/teh`), p({ price: 2500.5 }))));
  it('TIDAK bisa field asing', () =>
    assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/teh`), p({ hack: true }))));
  it('kasir TIDAK bisa menambah produk', () =>
    assertFails(setDoc(doc(db(CASHIER), `${BIZ}/products/teh`), p())));
  it('pemilik bisa menambah produk digital tanpa stok', () =>
    assertSucceeds(setDoc(doc(db(OWNER), `${BIZ}/products/pulsa`), {
      name: 'Pulsa 10rb', type: 'digital', category: 'Pulsa & Kuota', price: 12000, cost: 10500,
    })));
  it('pemilik bisa menambah jasa tanpa harga modal', () =>
    assertSucceeds(setDoc(doc(db(OWNER), `${BIZ}/products/lcd`), {
      name: 'Ganti LCD', type: 'service', category: 'Servis', price: 350000,
    })));
  it('TIDAK bisa jasa/digital dengan stok', () =>
    assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/x`), p({ type: 'service', category: 'Servis' }))));
  it('TIDAK bisa barang tanpa stok', () => {
    const { stock, unit, ...noStock } = p();
    return assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/x`), noStock));
  });
  it('TIDAK bisa jenis tak dikenal', () =>
    assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/x`), p({ type: 'gratis' }))));
  it('TIDAK bisa tanpa kategori', () =>
    assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/x`), p({ category: '' }))));
  it('TIDAK bisa harga modal negatif / pecahan', async () => {
    await assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/x`), p({ cost: -1 })));
    await assertFails(setDoc(doc(db(OWNER), `${BIZ}/products/x`), p({ cost: 99.5 })));
  });
  it('produk lama tetap bisa dikurangi stoknya saat dijual', () =>
    assertSucceeds(updateDoc(doc(db(OWNER), `${BIZ}/products/lama`), { stock: increment(-1) })));
  it('produk lama bisa dilengkapi jenis & kategori', () =>
    assertSucceeds(setDoc(doc(db(OWNER), `${BIZ}/products/lama`), p({ name: 'Casing' }))));
  it('pemilik bisa menghapus produk', () =>
    assertSucceeds(deleteDoc(doc(db(OWNER), `${BIZ}/products/kopi`))));
});

describe('Pertama kali login', () => {
  it('bisa mengecek usaha miliknya yang belum ada', () =>
    assertSucceeds(getDoc(doc(db(STRANGER), `businesses/${STRANGER}`))));
  it('TIDAK bisa membuat usaha tanpa nama', () =>
    assertFails(setDoc(doc(db(STRANGER), `businesses/${STRANGER}`), {
      name: '', ownerUid: STRANGER, members: { [STRANGER]: 'owner' },
    })));
});

describe('Belum login', () => {
  it('TIDAK bisa membaca apa pun', () => assertFails(getDoc(doc(db(null), `${BIZ}/sales/s1`))));
});

describe('Pemilik', () => {
  it('bisa mengganti nama usaha', () =>
    assertSucceeds(updateDoc(doc(db(OWNER), BIZ), { name: 'RILCELL' })));
  it('TIDAK bisa mengosongkan nama usaha', () =>
    assertFails(updateDoc(doc(db(OWNER), BIZ), { name: '' })));
  it('bisa membaca usaha & penjualan', async () => {
    await assertSucceeds(getDoc(doc(db(OWNER), BIZ)));
    await assertSucceeds(getDoc(doc(db(OWNER), `${BIZ}/sales/s1`)));
  });
  it('bisa mengubah harga produk', () =>
    assertSucceeds(updateDoc(doc(db(OWNER), `${BIZ}/products/kopi`), { price: 6000 })));
  // Keputusan Nuril (build #56): pemilik boleh menghapus data percobaan; kasir tetap tidak (lihat "Hapus data percobaan").
  it('bisa menghapus penjualan (hapus data percobaan)', () =>
    assertSucceeds(deleteDoc(doc(db(OWNER), `${BIZ}/sales/s1`))));
  it('TIDAK bisa mengubah isi penjualan', () =>
    assertFails(updateDoc(doc(db(OWNER), `${BIZ}/sales/s1`), { total: 1 })));
});

describe('Kasir', () => {
  it('bisa mencatat penjualan lengkap seperti recordSale()', async () => {
    const f = db(CASHIER);
    const b = writeBatch(f);
    b.set(doc(f, `${BIZ}/sales/baru`), sale(CASHIER));
    b.update(doc(f, `${BIZ}/products/kopi`), { stock: increment(-1) });
    b.set(
      doc(f, `${BIZ}/dailySummary/2026-12-17`),
      { total: increment(5000), count: increment(1), profit: increment(0), byMethod: { cash: increment(5000) } },
      { merge: true },
    );
    await assertSucceeds(b.commit());
  });
  it('TIDAK bisa mencatat penjualan atas nama orang lain', () =>
    assertFails(setDoc(doc(db(CASHIER), `${BIZ}/sales/x`), sale(OWNER))));
  it('TIDAK bisa mencatat total negatif', () =>
    assertFails(setDoc(doc(db(CASHIER), `${BIZ}/sales/x`), sale(CASHIER, { total: -5000 }))));
  it('TIDAK bisa mengubah harga produk', () =>
    assertFails(updateDoc(doc(db(CASHIER), `${BIZ}/products/kopi`), { price: 1 })));
  it('TIDAK bisa metode bayar tak dikenal', () =>
    assertFails(setDoc(doc(db(CASHIER), `${BIZ}/sales/x`), sale(CASHIER, { paymentMethod: 'utang' }))));
  it('TIDAK bisa menyisipkan field asing di ringkasan harian', () =>
    assertFails(setDoc(doc(db(CASHIER), `${BIZ}/dailySummary/2026-12-18`), { total: 1, count: 1, bonus: 9 })));
  it('TIDAK bisa mengubah data usaha', () =>
    assertFails(updateDoc(doc(db(CASHIER), BIZ), { name: 'Diubah kasir' })));
});

describe('Desain baru: akun pembayaran, utang, batal transaksi (ADR-008)', () => {
  it('pemilik bisa menyimpan daftar akun pembayaran', () =>
    assertSucceeds(updateDoc(doc(db(OWNER), BIZ), { paymentAccounts: [{ id: 'a1', name: 'BSI' }, { id: 'a2', name: 'DANA' }] })));
  it('TIDAK bisa akun pembayaran bukan daftar', () =>
    assertFails(updateDoc(doc(db(OWNER), BIZ), { paymentAccounts: 'BSI' })));
  it('kasir TIDAK bisa mengubah akun pembayaran', () =>
    assertFails(updateDoc(doc(db(CASHIER), BIZ), { paymentAccounts: [] })));

  it('bisa mencatat bayar lewat akun (mis. BSI)', () =>
    assertSucceeds(setDoc(doc(db(CASHIER), `${BIZ}/sales/x`), sale(CASHIER, { paymentMethod: 'account', accountId: 'a1', accountName: 'BSI' }))));
  it('TIDAK bisa bayar lewat akun tanpa nama akun', () =>
    assertFails(setDoc(doc(db(CASHIER), `${BIZ}/sales/x`), sale(CASHIER, { paymentMethod: 'account', accountId: 'a1' }))));
  it('bisa mencatat utang dengan nama yang berutang + catatan', () =>
    assertSucceeds(setDoc(doc(db(CASHIER), `${BIZ}/sales/x`), sale(CASHIER, { paymentMethod: 'debt', debtor: 'Bang Din', note: 'Bayar Jumat' }))));
  it('TIDAK bisa utang tanpa nama', async () => {
    await assertFails(setDoc(doc(db(CASHIER), `${BIZ}/sales/x`), sale(CASHIER, { paymentMethod: 'debt' })));
    await assertFails(setDoc(doc(db(CASHIER), `${BIZ}/sales/y`), sale(CASHIER, { paymentMethod: 'debt', debtor: '' })));
  });
  it('TIDAK bisa membuat penjualan yang langsung berstatus batal', () =>
    assertFails(setDoc(doc(db(CASHIER), `${BIZ}/sales/x`), sale(CASHIER, { voided: true }))));

  it('produk baru boleh punya sumber modal', () =>
    assertSucceeds(setDoc(doc(db(OWNER), `${BIZ}/products/tsel`), {
      name: 'Telkomsel 10rb', type: 'digital', category: 'Pulsa & Kuota', price: 12000, cost: 10400, source: 'WeKios',
    })));
  it('kasir bisa menambah jumlah terjual produk digital (tanpa stok)', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), `${BIZ}/products/tsel`), { name: 'Telkomsel 10rb', type: 'digital', category: 'Pulsa & Kuota', price: 12000 }));
    await assertSucceeds(updateDoc(doc(db(CASHIER), `${BIZ}/products/tsel`), { sold: increment(1) }));
  });
  it('pemilik masih bisa mengubah produk yang sudah punya jumlah terjual', async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `${BIZ}/products/kopi`), { sold: 7 }));
    await assertSucceeds(updateDoc(doc(db(OWNER), `${BIZ}/products/kopi`), { price: 6000 }));
  });

  it('bisa membatalkan transaksi seperti setSaleVoided() (stok & ringkasan dibalik)', async () => {
    const f = db(OWNER);
    const b = writeBatch(f);
    b.update(doc(f, `${BIZ}/sales/s1`), { voided: true, voidedAt: serverTimestamp(), voidedBy: OWNER });
    b.update(doc(f, `${BIZ}/products/kopi`), { stock: increment(1), sold: increment(-1) });
    b.set(
      doc(f, `${BIZ}/dailySummary/2026-12-17`),
      {
        total: increment(-5000),
        count: increment(-1),
        profit: increment(0),
        byMethod: { cash: increment(-5000) },
        voided: increment(1),
      },
      { merge: true },
    );
    await assertSucceeds(b.commit());
  });
  it('ringkasan baru boleh berisi penghitung batal (voided)', () =>
    assertSucceeds(
      setDoc(doc(db(CASHIER), `${BIZ}/dailySummary/2026-12-19`), { total: 0, count: 0, profit: 0, byMethod: {}, voided: 1 }),
    ));
  it('bisa memulihkan transaksi yang batal', async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `${BIZ}/sales/s1`), { voided: true }));
    await assertSucceeds(updateDoc(doc(db(CASHIER), `${BIZ}/sales/s1`), { voided: false, voidedAt: serverTimestamp(), voidedBy: CASHIER }));
  });
  it('dua HP membatalkan transaksi yang sama: yang kedua ditolak, saldo & jurnal tidak dobel', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), `${BIZ}/wallets/cash`), { name: 'Laci tunai', kind: 'cash', payable: true, balance: 100000, opened: true, active: true, order: 0 }));
    const flip = (uid, id, voided) => {
      const f = db(uid);
      const n = voided ? -5000 : 5000;
      const b = writeBatch(f);
      b.update(doc(f, `${BIZ}/sales/s1`), { voided, voidedAt: serverTimestamp(), voidedBy: uid });
      b.set(doc(f, `${BIZ}/journal/${id}`), {
        day: '2026-12-31', at: 1, kind: voided ? 'void' : 'unvoid', note: 'Kopi', ref: 's1', by: uid, createdAt: serverTimestamp(), meta: { of: '2026-12-17' },
        lines: [{ acc: 'w:cash', amt: n }, { acc: 'revenue', amt: -n }], wallets: ['cash'],
      });
      b.update(doc(f, `${BIZ}/wallets/cash`), { balance: increment(n) });
      return b.commit();
    };
    const state = async () => [
      (await getDoc(doc(db(OWNER), `${BIZ}/wallets/cash`))).data().balance,
      (await getDocs(collection(db(OWNER), `${BIZ}/journal`))).size,
    ];
    await assertSucceeds(flip(OWNER, 'v1', true));
    await assertFails(flip(OWNER, 'v1', true)); // kiriman yang sama terulang
    await assertFails(flip(CASHIER, 'v2', true)); // HP kedua
    expect(await state()).toEqual([95000, 1]);
    // Pulih lalu batal lagi tetap boleh; pulih dua kali tidak.
    await assertSucceeds(flip(OWNER, 'v3', false));
    await assertFails(flip(CASHIER, 'v4', false));
    await assertSucceeds(flip(CASHIER, 'v5', true));
    expect(await state()).toEqual([95000, 3]);
  });
  it('TIDAK bisa membatalkan sambil mengubah isi transaksi', () =>
    assertFails(updateDoc(doc(db(OWNER), `${BIZ}/sales/s1`), { voided: true, voidedBy: OWNER, total: 0 })));
  it('TIDAK bisa membatalkan atas nama orang lain', () =>
    assertFails(updateDoc(doc(db(CASHIER), `${BIZ}/sales/s1`), { voided: true, voidedBy: OWNER })));
  it('orang lain TIDAK bisa membatalkan transaksi', () =>
    assertFails(updateDoc(doc(db(STRANGER), `${BIZ}/sales/s1`), { voided: true, voidedBy: STRANGER })));
});

describe('Dompet & jurnal double entry', () => {
  const wal = (extra = {}) => ({ name: 'DANA', kind: 'ewallet', payable: true, balance: 250000, opened: true, active: true, order: 1, ...extra });
  const jr = (uid, lines, extra = {}) => ({ day: '2026-12-18', at: 1766000000000, kind: 'sale', note: 'Pulsa', lines, wallets: ['cash'], by: uid, ...extra });
  const seed = () =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `${BIZ}/wallets/cash`), wal({ name: 'Laci tunai', kind: 'cash', balance: 100000 }));
    });

  it('pemilik bisa menambah dompet + jurnal saldo awal dalam satu batch', async () => {
    const f = db(OWNER);
    const b = writeBatch(f);
    b.set(doc(f, `${BIZ}/wallets/dana`), wal());
    b.set(doc(f, `${BIZ}/journal/0001766000000000_a`), jr(OWNER, [{ acc: 'w:dana', amt: 250000 }, { acc: 'equity', amt: -250000 }], { kind: 'opening', wallets: ['dana'] }));
    await assertSucceeds(b.commit());
  });
  it('saldo hasil increment desimal dari Android (900000000.0) DITERIMA, pecahan ditolak', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), `${BIZ}/wallets/cash`), wal({ name: 'Laci tunai', kind: 'cash', balance: 0.5, opened: false, order: 0 })));
    // 0.5 + 0.5 = 1.0 tersimpan sebagai double — sama seperti FieldValue.increment(double) di Android
    await assertSucceeds(updateDoc(doc(db(OWNER), `${BIZ}/wallets/cash`), { opened: true, balance: increment(0.5) }));
    await assertSucceeds(updateDoc(doc(db(CASHIER), `${BIZ}/wallets/cash`), { balance: increment(12000) }));
    await assertFails(updateDoc(doc(db(CASHIER), `${BIZ}/wallets/cash`), { balance: increment(0.25) }));
  });
  it('izin sumber modal harus true/false', async () => {
    await assertSucceeds(setDoc(doc(db(OWNER), `${BIZ}/wallets/s1`), wal({ source: true })));
    await assertFails(setDoc(doc(db(OWNER), `${BIZ}/wallets/s2`), wal({ source: 'ya' })));
  });
  it('pemilik boleh membuat dompet Barang, dan mengubah dompet Server lama menjadi Barang', async () => {
    const goods = wal({ name: 'Persediaan', kind: 'goods', payable: false, source: true, balance: 0 });
    await assertSucceeds(setDoc(doc(db(OWNER), `${BIZ}/wallets/rak`), goods));
    await assertFails(setDoc(doc(db(CASHIER), `${BIZ}/wallets/rak2`), goods));
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `${BIZ}/wallets/lama`), { ...goods, kind: 'server' }));
    await assertSucceeds(updateDoc(doc(db(OWNER), `${BIZ}/wallets/lama`), { kind: 'goods' }));
  });
  it('nomor akun: pemilik mengisi sekali, sesudah itu tetap; saldo dan nama tetap bisa berubah', async () => {
    await seed();
    const cash = (who) => doc(db(who), `${BIZ}/wallets/cash`);
    await assertFails(updateDoc(cash(CASHIER), { code: 1101 }));
    await assertFails(updateDoc(cash(OWNER), { code: 11 }));
    await assertSucceeds(updateDoc(cash(OWNER), { code: 1101 }));
    await assertFails(updateDoc(cash(OWNER), { code: 1102 }));
    await assertFails(updateDoc(cash(OWNER), { code: deleteField() }));
    await assertSucceeds(updateDoc(cash(OWNER), { name: 'Laci depan' }));
    await assertSucceeds(updateDoc(cash(CASHIER), { balance: increment(12000) }));
    await assertSucceeds(setDoc(doc(db(OWNER), `${BIZ}/wallets/baru`), wal({ code: 1302 })));
  });
  it('kasir TIDAK bisa menambah dompet', () => assertFails(setDoc(doc(db(CASHIER), `${BIZ}/wallets/x`), wal())));
  it('TIDAK bisa jenis dompet tak dikenal / saldo pecahan', async () => {
    await assertFails(setDoc(doc(db(OWNER), `${BIZ}/wallets/x`), wal({ kind: 'emas' })));
    await assertFails(setDoc(doc(db(OWNER), `${BIZ}/wallets/y`), wal({ balance: 1.5 })));
  });
  it('kasir hanya bisa mengubah saldo, bukan nama', async () => {
    await seed();
    await assertSucceeds(updateDoc(doc(db(CASHIER), `${BIZ}/wallets/cash`), { balance: increment(12000) }));
    await assertFails(updateDoc(doc(db(CASHIER), `${BIZ}/wallets/cash`), { name: 'Laci saya' }));
  });
  it('TIDAK bisa menghapus Laci tunai, walau saldonya 0', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `${BIZ}/wallets/cash`), wal({ name: 'Laci tunai', kind: 'cash', balance: 0 })));
    await assertFails(deleteDoc(doc(db(OWNER), `${BIZ}/wallets/cash`)));
  });
  it('pemilik bisa menghapus dompet salah buat (saldo 0); saldo ≠ 0 atau kasir ditolak', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `${BIZ}/wallets/typo`), wal({ name: 'Dnaa', balance: 0 }));
      await setDoc(doc(ctx.firestore(), `${BIZ}/wallets/dana`), wal());
    });
    await assertFails(deleteDoc(doc(db(CASHIER), `${BIZ}/wallets/typo`)));
    await assertFails(deleteDoc(doc(db(OWNER), `${BIZ}/wallets/dana`)));
    await assertSucceeds(deleteDoc(doc(db(OWNER), `${BIZ}/wallets/typo`)));
  });
  it('nonaktifkan dompet bersaldo: saldo dipindah + nonaktif dalam satu batch', async () => {
    await seed();
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `${BIZ}/wallets/dana`), wal({ balance: 512000 })));
    const f = db(OWNER);
    const b = writeBatch(f);
    b.set(doc(f, `${BIZ}/journal/0001766000000000_c`), jr(OWNER, [{ acc: 'w:cash', amt: 512000 }, { acc: 'w:dana', amt: -512000 }], { kind: 'move', wallets: ['cash', 'dana'], meta: { from: 'DANA', to: 'Laci tunai' } }));
    b.update(doc(f, `${BIZ}/wallets/cash`), { balance: increment(512000) });
    b.update(doc(f, `${BIZ}/wallets/dana`), { name: 'DANA', kind: 'ewallet', payable: true, source: false, active: false, balance: increment(-512000) });
    await assertSucceeds(b.commit());
  });
  it('kasir mencatat Transfer 500.000: penjualan jasa + jurnal + saldo Laci & BSI + ringkasan, satu batch', async () => {
    await seed();
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `${BIZ}/wallets/bsi`), wal({ name: 'BSI', kind: 'bank', balance: 1500000 })));
    const f = db(CASHIER);
    const b = writeBatch(f);
    const lines = [{ acc: 'w:cash', amt: 505000 }, { acc: 'w:bsi', amt: -502500 }, { acc: 'revenue', amt: -5000 }, { acc: 'cogs', amt: 2500 }];
    b.set(doc(f, `${BIZ}/sales/trx1`), sale(CASHIER, {
      items: [{ productId: 'trx_transfer', name: 'Transfer 500.000 ke BCA', type: 'service', price: 5000, cost: 2500, qty: 1 }],
      total: 5000, profit: 2500, paid: 5000, note: 'Pak Din', journal: lines,
      trx: { kind: 'transfer', nominal: 500000, admin: 5000, cut: false, fee: 2500, walletId: 'bsi', walletName: 'BSI', platform: 'Bank Central Asia (BCA)', pair: 'transfer:bsi:bca' },
    }));
    b.set(doc(f, `${BIZ}/journal/0001766000000000_t`), jr(CASHIER, lines, { note: 'Transfer 500.000 ke BCA', wallets: ['cash', 'bsi'], ref: 'trx1', meta: { trx: 'transfer', to: 'BCA' } }));
    b.update(doc(f, `${BIZ}/wallets/cash`), { balance: increment(505000) });
    b.update(doc(f, `${BIZ}/wallets/bsi`), { balance: increment(-502500) });
    b.set(doc(f, `${BIZ}/dailySummary/2026-12-20`), { total: increment(5000), count: increment(1), profit: increment(2500), byMethod: { cash: increment(5000) } }, { merge: true });
    await assertSucceeds(b.commit());
  });
  it('kasir mencatat Transfer dengan diskon admin 2.000: jurnal berbaris discount + ringkasan discount, satu batch', async () => {
    await seed();
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `${BIZ}/wallets/bsi`), wal({ name: 'BSI', kind: 'bank', balance: 1500000 })));
    const f = db(CASHIER);
    const b = writeBatch(f);
    const lines = [{ acc: 'w:cash', amt: 503000 }, { acc: 'w:bsi', amt: -502500 }, { acc: 'discount', amt: 2000 }, { acc: 'revenue', amt: -5000 }, { acc: 'cogs', amt: 2500 }];
    b.set(doc(f, `${BIZ}/sales/trx2`), sale(CASHIER, {
      items: [{ productId: 'trx_transfer', name: 'Transfer 500.000 ke BCA', type: 'service', price: 5000, cost: 2500, qty: 1 }],
      total: 3000, profit: 500, discount: 2000, paid: 3000, journal: lines,
      trx: { kind: 'transfer', nominal: 500000, admin: 5000, cut: false, fee: 2500, discount: 2000, walletId: 'bsi', walletName: 'BSI', platform: 'Bank Central Asia (BCA)', pair: 'transfer:bsi:bca' },
    }));
    b.set(doc(f, `${BIZ}/journal/0001766000000000_d`), jr(CASHIER, lines, { note: 'Transfer 500.000 ke BCA', wallets: ['cash', 'bsi'], ref: 'trx2', meta: { trx: 'transfer', to: 'BCA' } }));
    b.update(doc(f, `${BIZ}/wallets/cash`), { balance: increment(503000) });
    b.update(doc(f, `${BIZ}/wallets/bsi`), { balance: increment(-502500) });
    b.set(doc(f, `${BIZ}/dailySummary/2026-12-21`), { total: increment(3000), count: increment(1), profit: increment(500), byMethod: { cash: increment(3000) }, discount: increment(2000) }, { merge: true });
    await assertSucceeds(b.commit());
    // Batal: ringkasan discount ikut dikurangi.
    await assertSucceeds(setDoc(doc(f, `${BIZ}/dailySummary/2026-12-21`), { total: increment(-3000), count: increment(-1), profit: increment(-500), byMethod: { cash: increment(-3000) }, discount: increment(-2000), voided: increment(1) }, { merge: true }));
  });
  it('kasir bisa mencatat jurnal penjualan yang seimbang', () =>
    assertSucceeds(setDoc(doc(db(CASHIER), `${BIZ}/journal/j1`), jr(CASHIER, [
      { acc: 'w:cash', amt: 12000 }, { acc: 'revenue', amt: -12000 }, { acc: 'cogs', amt: 10300 }, { acc: 'w:dgp', amt: -10300 },
    ]))));
  it('kasir menjual pulsa dari 8 server sekaligus: penjualan, jurnal 12 baris, dan semua saldo dalam satu batch', async () => {
    await seed();
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    await env.withSecurityRulesDisabled(async (ctx) => {
      for (const id of ids) await setDoc(doc(ctx.firestore(), `${BIZ}/wallets/${id}`), wal({ name: id, kind: 'server', balance: 100000 }));
    });
    const f = db(CASHIER);
    const b = writeBatch(f);
    const lines = [{ acc: 'w:cash', amt: 15000 }, { acc: 'discount', amt: 1000 }, { acc: 'revenue', amt: -16000 }, { acc: 'cogs', amt: 8000 }, ...ids.map((id) => ({ acc: `w:${id}`, amt: -1000 }))];
    b.set(doc(f, `${BIZ}/journal/0001766000000000_m`), jr(CASHIER, lines, { wallets: ['cash', ...ids] }));
    b.update(doc(f, `${BIZ}/wallets/cash`), { balance: increment(15000) });
    for (const id of ids) b.update(doc(f, `${BIZ}/wallets/${id}`), { balance: increment(-1000) });
    await assertSucceeds(b.commit());
  });
  it('TIDAK bisa jurnal tidak seimbang (debit 305.000 ≠ kredit 300.000)', () =>
    assertFails(setDoc(doc(db(OWNER), `${BIZ}/journal/j2`), jr(OWNER, [
      { acc: 'w:bsi', amt: 300000 }, { acc: 'fee', amt: 5000 }, { acc: 'w:cash', amt: -300000 },
    ]))));
  it('TIDAK bisa jurnal satu baris / lebih dari 12 baris / angka pecahan', async () => {
    await assertFails(setDoc(doc(db(OWNER), `${BIZ}/journal/j3`), jr(OWNER, [{ acc: 'w:cash', amt: 0 }])));
    const many = (n) => [...Array(n - 1).fill(1), 1 - n].map((amt, i) => ({ acc: `a${i}`, amt }));
    await assertFails(setDoc(doc(db(OWNER), `${BIZ}/journal/j4`), jr(OWNER, many(13))));
    await assertSucceeds(setDoc(doc(db(OWNER), `${BIZ}/journal/j4`), jr(OWNER, many(12))));
    const off = many(12);
    off[11].amt += 1;
    await assertFails(setDoc(doc(db(OWNER), `${BIZ}/journal/j4b`), jr(OWNER, off)));
    await assertFails(setDoc(doc(db(OWNER), `${BIZ}/journal/j5`), jr(OWNER, [{ acc: 'w:a', amt: 0.5 }, { acc: 'w:b', amt: -0.5 }])));
  });
  it('TIDAK bisa jurnal atas nama orang lain', () =>
    assertFails(setDoc(doc(db(CASHIER), `${BIZ}/journal/j6`), jr(OWNER, [{ acc: 'w:cash', amt: 1 }, { acc: 'revenue', amt: -1 }]))));
  it('kasir TIDAK bisa pindah saldo / saldo awal (hanya pemilik)', () =>
    assertFails(setDoc(doc(db(CASHIER), `${BIZ}/journal/j7`), jr(CASHIER, [{ acc: 'w:bsi', amt: 1 }, { acc: 'w:cash', amt: -1 }], { kind: 'move' }))));
  it('pelunasan 20 bon sekaligus: satu jurnal per bon + saldo laci, satu batch', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `${BIZ}/wallets/cash`), wal({ balance: 1000 })));
    const f = db(OWNER);
    const b = writeBatch(f);
    for (let i = 0; i < 20; i++) {
      b.set(doc(f, `${BIZ}/journal/00017660000000${10 + i}_s`), jr(OWNER, [{ acc: 'w:cash', amt: 5000 }, { acc: 'receivable', amt: -5000 }], { kind: 'move', ref: `bon${i}`, meta: { act: 'settle', to: 'Laci tunai' } }));
      b.update(doc(f, `${BIZ}/wallets/cash`), { balance: increment(5000) });
    }
    await assertSucceeds(b.commit());
    const cash = await getDoc(doc(f, `${BIZ}/wallets/cash`));
    if (cash.data().balance !== 101000) throw new Error(`saldo ${cash.data().balance}`);
  });
  it('jurnal permanen: TIDAK bisa diubah siapa pun; dihapus hanya pemilik (data percobaan)', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `${BIZ}/journal/j8`), jr(OWNER, [{ acc: 'w:cash', amt: 1 }, { acc: 'revenue', amt: -1 }])));
    await assertFails(updateDoc(doc(db(OWNER), `${BIZ}/journal/j8`), { note: 'ubah' }));
    await assertFails(deleteDoc(doc(db(CASHIER), `${BIZ}/journal/j8`)));
    await assertSucceeds(deleteDoc(doc(db(OWNER), `${BIZ}/journal/j8`)));
  });
  it('pemilik bisa mengisi saldo awal dompet bawaan (Laci tunai) dalam satu batch', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), `${BIZ}/wallets/cash`), wal({ name: 'Laci tunai', kind: 'cash', balance: 0, opened: false, order: 0 })));
    const f = db(OWNER);
    const b = writeBatch(f);
    b.update(doc(f, `${BIZ}/wallets/cash`), { opened: true, balance: increment(1000000) });
    b.set(doc(f, `${BIZ}/journal/0001766000000000_b`), jr(OWNER, [{ acc: 'w:cash', amt: 1000000 }, { acc: 'equity', amt: -1000000 }], { kind: 'opening' }));
    await assertSucceeds(b.commit());
  });
  it('pemilik bisa Tambah modal dan Ambil pribadi (prive), masing-masing satu batch', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), `${BIZ}/wallets/bsi`), wal({ name: 'BSI', kind: 'bank', balance: 0, opened: true, order: 2 })));
    const f = db(OWNER);
    const b1 = writeBatch(f);
    b1.update(doc(f, `${BIZ}/wallets/bsi`), { balance: increment(500000) });
    b1.set(doc(f, `${BIZ}/journal/0001766000000000_cap`), jr(OWNER, [{ acc: 'w:bsi', amt: 500000 }, { acc: 'equity', amt: -500000 }], { kind: 'capital', wallets: ['bsi'] }));
    await assertSucceeds(b1.commit());
    const b2 = writeBatch(f);
    b2.update(doc(f, `${BIZ}/wallets/bsi`), { balance: increment(-100000) });
    b2.set(doc(f, `${BIZ}/journal/0001766000000000_drw`), jr(OWNER, [{ acc: 'drawing', amt: 100000 }, { acc: 'w:bsi', amt: -100000 }], { kind: 'drawing', wallets: ['bsi'] }));
    await assertSucceeds(b2.commit());
  });
  it('Tambah modal ke dompet yang saldo awalnya belum diisi ikut menandai opened, satu batch', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), `${BIZ}/wallets/cash`), wal({ name: 'Laci tunai', kind: 'cash', balance: 0, opened: false, order: 0 })));
    const f = db(OWNER);
    const b = writeBatch(f);
    b.update(doc(f, `${BIZ}/wallets/cash`), { opened: true, balance: increment(4000000) });
    b.set(doc(f, `${BIZ}/journal/0001766000000000_cap0`), jr(OWNER, [{ acc: 'w:cash', amt: 4000000 }, { acc: 'equity', amt: -4000000 }], { kind: 'capital', wallets: ['cash'] }));
    await assertSucceeds(b.commit());
  });
  it('kasir TIDAK bisa Tambah modal / Ambil pribadi', async () => {
    await assertFails(setDoc(doc(db(CASHIER), `${BIZ}/journal/j9`), jr(CASHIER, [{ acc: 'w:cash', amt: 1 }, { acc: 'equity', amt: -1 }], { kind: 'capital' })));
    await assertFails(setDoc(doc(db(CASHIER), `${BIZ}/journal/j10`), jr(CASHIER, [{ acc: 'drawing', amt: 1 }, { acc: 'w:cash', amt: -1 }], { kind: 'drawing' })));
  });
  it('kasir & pemilik bisa mencatat pengeluaran (Beban D / Dompet K) bersama saldo dompet', async () => {
    await seed();
    for (const [uid, id] of [[CASHIER, 'ex1'], [OWNER, 'ex2']]) {
      const f = db(uid);
      const b = writeBatch(f);
      b.update(doc(f, `${BIZ}/wallets/cash`), { balance: increment(-30000) });
      b.set(doc(f, `${BIZ}/journal/0001766000000000_${id}`), jr(uid, [{ acc: 'expense:listrik', amt: 30000 }, { acc: 'w:cash', amt: -30000 }], { kind: 'expense', note: 'Token', meta: { cat: 'Listrik' } }));
      await assertSucceeds(b.commit());
    }
  });
  it('pengeluaran hanya boleh berbentuk Beban (D) / satu Dompet (K), jumlah positif', async () => {
    const f = db(CASHIER);
    // menyamar jadi pindah saldo
    await assertFails(setDoc(doc(f, `${BIZ}/journal/ex3`), jr(CASHIER, [{ acc: 'w:bsi', amt: 5 }, { acc: 'w:cash', amt: -5 }], { kind: 'expense' })));
    // beban negatif = menambah uang
    await assertFails(setDoc(doc(f, `${BIZ}/journal/ex4`), jr(CASHIER, [{ acc: 'expense:listrik', amt: -5 }, { acc: 'w:cash', amt: 5 }], { kind: 'expense' })));
    // tiga baris
    await assertFails(setDoc(doc(f, `${BIZ}/journal/ex5`), jr(CASHIER, [{ acc: 'expense:listrik', amt: 5 }, { acc: 'w:cash', amt: -3 }, { acc: 'w:bsi', amt: -2 }], { kind: 'expense' })));
  });
  it('membatalkan pengeluaran (jurnal balik) hanya pemilik', async () => {
    const lines = [{ acc: 'expense:listrik', amt: -30000 }, { acc: 'w:cash', amt: 30000 }];
    await assertFails(setDoc(doc(db(CASHIER), `${BIZ}/journal/un1`), jr(CASHIER, lines, { kind: 'unexpense', ref: 'ex1' })));
    await assertSucceeds(setDoc(doc(db(OWNER), `${BIZ}/journal/un2`), jr(OWNER, lines, { kind: 'unexpense', ref: 'ex1' })));
  });
  it('orang lain TIDAK bisa membaca jurnal', () => assertFails(getDoc(doc(db(STRANGER), `${BIZ}/journal/j1`))));
});

describe('Hapus data percobaan', () => {
  const seed = () =>
    env.withSecurityRulesDisabled(async (ctx) => {
      const f = ctx.firestore();
      await setDoc(doc(f, `${BIZ}/sales/s1`), { cashierUid: CASHIER, total: 1000, items: [{ n: 1 }] });
      await setDoc(doc(f, `${BIZ}/journal/j1`), { day: '2026-12-20', at: 1, kind: 'sale', note: '', lines: [], wallets: [], by: CASHIER });
      await setDoc(doc(f, `${BIZ}/dailySummary/2026-12-20`), { total: 1000, count: 1 });
    });
  it('pemilik bisa menghapus penjualan, jurnal, dan ringkasan harian', async () => {
    await seed();
    const f = db(OWNER);
    await assertSucceeds(deleteDoc(doc(f, `${BIZ}/sales/s1`)));
    await assertSucceeds(deleteDoc(doc(f, `${BIZ}/journal/j1`)));
    await assertSucceeds(deleteDoc(doc(f, `${BIZ}/dailySummary/2026-12-20`)));
  });
  it('kasir TIDAK bisa menghapus apa pun', async () => {
    await seed();
    const f = db(CASHIER);
    await assertFails(deleteDoc(doc(f, `${BIZ}/sales/s1`)));
    await assertFails(deleteDoc(doc(f, `${BIZ}/journal/j1`)));
    await assertFails(deleteDoc(doc(f, `${BIZ}/dailySummary/2026-12-20`)));
  });
  it('orang lain TIDAK bisa menghapus', async () => {
    await seed();
    await assertFails(deleteDoc(doc(db(STRANGER), `${BIZ}/sales/s1`)));
  });
});

describe('Piutang lain', () => {
  const wallet = (balance) => ({ name: 'Laci tunai', kind: 'cash', payable: true, source: false, balance, opened: true, active: true, order: 0, createdAt: serverTimestamp() });
  const entry = (uid, act, amt) => ({
    day: '2026-12-30', at: 1798600000000, kind: 'move', note: 'Beli obat', ref: 'p1', wallets: ['cash'], by: uid, createdAt: serverTimestamp(),
    lines: [{ acc: 'lent', amt }, { acc: 'w:cash', amt: -amt }],
    meta: { act, who: 'Ayah', due: '2027-01-10', from: 'Laci tunai' },
  });
  const lend = (uid) => {
    const f = db(uid);
    const b = writeBatch(f);
    b.set(doc(f, `${BIZ}/journal/1798600000000_a`), entry(uid, 'lend', 100000));
    b.update(doc(f, `${BIZ}/wallets/cash`), { balance: increment(-100000) });
    b.set(doc(f, `${BIZ}/reminders/piutang-p1`), { text: 'Janji kembali piutang Ayah: Beli obat', due: '2027-01-10', at: 1798600000000, doneAt: 0 });
    return b.commit();
  };
  beforeEach(() => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `${BIZ}/wallets/cash`), wallet(500000))));

  it('pemilik: catat beserta pengingatnya, lalu lunas dan pengingatnya selesai, tiap kali satu batch', async () => {
    await assertSucceeds(lend(OWNER));
    const f = db(OWNER);
    const b = writeBatch(f);
    b.set(doc(f, `${BIZ}/journal/1798600000001_b`), entry(OWNER, 'repay', -100000));
    b.update(doc(f, `${BIZ}/wallets/cash`), { balance: increment(100000) });
    b.update(doc(f, `${BIZ}/reminders/piutang-p1`), { doneAt: 1798600000001 });
    await assertSucceeds(b.commit());
    await assertSucceeds(getDocs(query(collection(f, `${BIZ}/journal`), where('meta.act', 'in', ['lend', 'repay', 'unlend']))));
  });
  it('kasir TIDAK bisa meminjamkan uang usaha', () => assertFails(lend(CASHIER)));
});

describe('Pengingat', () => {
  const ref = (uid, id = 'n1') => doc(db(uid), `${BIZ}/reminders/${id}`);
  const n = (extra = {}) => ({ text: 'Kembalian kurang 1.000', at: 1798426800000, due: '2026-12-29', doneAt: 0, ...extra });
  beforeEach(() => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `${BIZ}/reminders/n1`), n())));

  it('pemilik bisa menambah dan membaca daftarnya', async () => {
    await assertSucceeds(setDoc(ref(OWNER, 'n2'), n()));
    await assertSucceeds(getDocs(query(collection(db(OWNER), `${BIZ}/reminders`), where('doneAt', '==', 0))));
  });
  it('pemilik bisa menekan Selesai dan mengembalikannya', async () => {
    await assertSucceeds(updateDoc(ref(OWNER), { doneAt: 1798430400000 }));
    await assertSucceeds(updateDoc(ref(OWNER), { doneAt: 0 }));
  });
  it('kasir dan orang lain TIDAK bisa membaca atau menulis', async () => {
    for (const uid of [CASHIER, STRANGER]) {
      await assertFails(getDoc(ref(uid)));
      await assertFails(setDoc(ref(uid, 'n3'), n()));
      await assertFails(updateDoc(ref(uid), { doneAt: 5 }));
    }
  });
  it('isi kosong, terlalu panjang, atau tanggal salah ditolak', async () => {
    await assertFails(setDoc(ref(OWNER, 'a'), n({ text: '' })));
    await assertFails(setDoc(ref(OWNER, 'b'), n({ text: 'x'.repeat(201) })));
    await assertFails(setDoc(ref(OWNER, 'c'), n({ due: 'besok' })));
    await assertFails(updateDoc(ref(OWNER), { text: 'lain' }));
  });
});

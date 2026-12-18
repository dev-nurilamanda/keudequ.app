import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, increment, serverTimestamp, setDoc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';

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
  it('TIDAK bisa menghapus penjualan (buku kas permanen)', () =>
    assertFails(deleteDoc(doc(db(OWNER), `${BIZ}/sales/s1`))));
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
  it('TIDAK bisa membatalkan sambil mengubah isi transaksi', () =>
    assertFails(updateDoc(doc(db(OWNER), `${BIZ}/sales/s1`), { voided: true, voidedBy: OWNER, total: 0 })));
  it('TIDAK bisa membatalkan atas nama orang lain', () =>
    assertFails(updateDoc(doc(db(CASHIER), `${BIZ}/sales/s1`), { voided: true, voidedBy: OWNER })));
  it('orang lain TIDAK bisa membatalkan transaksi', () =>
    assertFails(updateDoc(doc(db(STRANGER), `${BIZ}/sales/s1`), { voided: true, voidedBy: STRANGER })));
});

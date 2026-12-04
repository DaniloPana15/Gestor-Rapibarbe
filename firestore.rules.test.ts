/**
 * Phase 0 TDD Security Rules Specification & Verification Suite (Dirty Dozen + Valid Paths).
 * Designed for @firebase/rules-unit-testing against firestore.rules.
 */
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, updateDoc, collection, query, where, serverTimestamp, Timestamp } from 'firebase/firestore';

const PROJECT_ID = 'principal-vertex-fklwk';
const RULES = readFileSync('firestore.rules', 'utf8');

export async function runDirtyDozenSuite() {
  const testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: RULES }
  });

  const uidA = 'user_owner_alpha';
  const uidB = 'user_attacker_beta';
  const dbA = testEnv.authenticatedContext(uidA, { email: 'owner@example.com', email_verified: true }).firestore();
  const dbB = testEnv.authenticatedContext(uidB, { email: 'attacker@example.com', email_verified: true }).firestore();
  const dbUnverified = testEnv.authenticatedContext(uidA, { email: 'owner@example.com', email_verified: false }).firestore();

  const validWorkspace = {
    ownerId: uidA,
    email: 'owner@example.com',
    displayName: 'Rapibarbe',
    rev: 1700000000000,
    deviceId: 'DEV-1',
    fsCreatedAt: serverTimestamp(),
    fsUpdatedAt: serverTimestamp()
  };

  const baseClient = {
    id: 'CLI-1',
    barberia: 'BARBERIA CENTRAL',
    barbero: 'LUCAS',
    zona: 'CELINA',
    ruta: 'LUNES / VIERNES',
    telefono: '1155551234',
    categoria: 'ORO',
    direccion: 'AV 123',
    deudaBase: 0,
    notas: '',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ownerId: uidA,
    fsCreatedAt: serverTimestamp(),
    fsUpdatedAt: serverTimestamp()
  };

  // 12. Orphan Subcollection Write before workspace root exists -> FAIL
  await assertFails(setDoc(doc(dbA, 'users', uidA, 'clients', 'CLI-ORPHAN'), baseClient));

  // Bootstrap workspace for user A -> SUCCEED
  await assertSucceeds(setDoc(doc(dbA, 'users', uidA), validWorkspace));

  // Valid client create -> SUCCEED
  await assertSucceeds(setDoc(doc(dbA, 'users', uidA, 'clients', 'CLI-1'), baseClient));

  // 1. Shadow Field Injection -> FAIL
  await assertFails(setDoc(doc(dbA, 'users', uidA, 'clients', 'CLI-SHADOW'), { ...baseClient, id: 'CLI-SHADOW', isAdmin: true }));

  // 2. Identity Spoofing -> FAIL
  await assertFails(setDoc(doc(dbA, 'users', uidA, 'clients', 'CLI-SPOOF'), { ...baseClient, id: 'CLI-SPOOF', ownerId: uidB }));

  // 3. Unverified Email Bypass -> FAIL
  await assertFails(setDoc(doc(dbUnverified, 'users', uidA, 'clients', 'CLI-UNVER'), { ...baseClient, id: 'CLI-UNVER' }));

  // 4. Cross-Tenant PII Read -> FAIL
  await assertFails(getDoc(doc(dbB, 'users', uidA, 'clients', 'CLI-1')));

  // 5. Blanket / Cross-Tenant List Query Scraping -> FAIL for uidB, SUCCEED for scoped uidA
  await assertFails(getDocs(collection(dbB, 'users', uidA, 'clients')));
  await assertSucceeds(getDocs(query(collection(dbA, 'users', uidA, 'clients'), where('ownerId', '==', uidA))));

  // 6. Path Variable Poisoning -> FAIL
  await assertFails(setDoc(doc(dbA, 'users', uidA, 'clients', 'x'.repeat(150)), baseClient));

  // 7. Timestamp Forgery -> FAIL
  await assertFails(setDoc(doc(dbA, 'users', uidA, 'clients', 'CLI-TIME'), {
    ...baseClient,
    id: 'CLI-TIME',
    fsCreatedAt: Timestamp.fromMillis(1000)
  }));

  // 8. Immortal Field Mutation -> FAIL
  await assertFails(updateDoc(doc(dbA, 'users', uidA, 'clients', 'CLI-1'), {
    ownerId: uidB,
    fsUpdatedAt: serverTimestamp()
  }));

  // 9. Type / Boundary Poisoning on Whitelisted Key -> FAIL
  await assertFails(updateDoc(doc(dbA, 'users', uidA, 'clients', 'CLI-1'), {
    deudaBase: '99999',
    fsUpdatedAt: serverTimestamp()
  }));

  // 10. Array Exhaustion ("Denial of Wallet") -> FAIL
  await assertFails(setDoc(doc(dbA, 'users', uidA, 'tasks', 'TSK-BIG'), {
    id: 'TSK-BIG',
    fecha: '2026-12-04',
    categoria: 'GENERAL',
    tags: Array.from({ length: 25 }, (_, i) => `tag${i}`),
    titulo: 'Test',
    desc: '',
    hasImages: false,
    imageCount: 0,
    done: false,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ownerId: uidA,
    fsCreatedAt: serverTimestamp(),
    fsUpdatedAt: serverTimestamp()
  }));

  // 11. Trash Snapshot Tampering -> FAIL
  await assertSucceeds(setDoc(doc(dbA, 'users', uidA, 'trash', 'TRASH-1'), {
    trashId: 'TRASH-1',
    type: 'CLIENT',
    title: 'Test',
    subtitle: 'Sub',
    deletedAt: 1700000000000,
    expiresAt: 1700086400000,
    data: { id: 'CLI-1' },
    meta: {},
    ownerId: uidA,
    fsCreatedAt: serverTimestamp(),
    fsUpdatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(dbA, 'users', uidA, 'trash', 'TRASH-1'), {
    expiresAt: 9999999999999,
    fsUpdatedAt: serverTimestamp()
  }));

  await testEnv.cleanup();
}

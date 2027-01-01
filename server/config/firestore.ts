import {
  CollectionReference,
  DocumentData,
  DocumentReference,
  Firestore,
  OrderByDirection,
  Query,
  WhereFilterOp,
} from 'firebase-admin/firestore';
import { db } from './firebase';

export { db };

type QueryModifier = (query: Query) => Query;

export function collection(firestore: Firestore, path: string): CollectionReference {
  return firestore.collection(path);
}

export function doc(firestore: Firestore, collectionPath: string, documentId: string): DocumentReference {
  return firestore.collection(collectionPath).doc(documentId);
}

export function query(source: Query, ...modifiers: QueryModifier[]): Query {
  return modifiers.reduce((current, modifier) => modifier(current), source);
}

export function limit(count: number): QueryModifier {
  return (source) => source.limit(count);
}

export function where(fieldPath: string, operation: WhereFilterOp, value: unknown): QueryModifier {
  return (source) => source.where(fieldPath, operation, value);
}

export function orderBy(fieldPath: string, direction?: OrderByDirection): QueryModifier {
  return (source) => source.orderBy(fieldPath, direction);
}

export function getDocs(source: Query) {
  return source.get();
}

export function getDoc(reference: DocumentReference) {
  return reference.get();
}

export function setDoc(reference: DocumentReference, data: DocumentData) {
  return reference.set(data);
}

export function deleteDoc(reference: DocumentReference) {
  return reference.delete();
}

export function writeBatch(firestore: Firestore) {
  return firestore.batch();
}

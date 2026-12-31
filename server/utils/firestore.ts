import { getFirestore } from 'firebase-admin/firestore'
import type { Firestore } from 'firebase-admin/firestore'

let db: Firestore | undefined

export function getFirestoreDB(): Firestore {
  if (!db) {
    const firebaseApp = getFirebaseApp()
    db = getFirestore(firebaseApp)
  }
  return db
}

export function getUserCollection() {
  const firestore = getFirestoreDB()
  return firestore.collection('book-users')
}

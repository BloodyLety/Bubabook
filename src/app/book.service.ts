import { Injectable } from '@angular/core';
import { Book } from './book.model';

const DB_NAME = 'bubabook-library';
const STORE = 'books';

@Injectable({ providedIn: 'root' })
export class BookService {
  private database?: Promise<IDBDatabase | undefined>;

  async all(): Promise<Book[]> {
    const db = await this.open();
    if (!db) return this.readFallback();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      request.onsuccess = () => resolve((request.result as Book[]).sort((a, b) => a.title.localeCompare(b.title, 'it')));
      request.onerror = () => reject(request.error);
    });
  }

  async save(book: Book): Promise<void> {
    const db = await this.open();
    if (!db) { this.writeFallback(await this.replaceFallback(book)); return; }
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction(STORE, 'readwrite').objectStore(STORE).put(book);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async remove(id: string): Promise<void> {
    const db = await this.open();
    if (!db) { this.writeFallback((this.readFallback()).filter(book => book.id !== id)); return; }
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async replaceAll(books: Book[]): Promise<void> {
    const db = await this.open();
    if (!db) { this.writeFallback(books); return; }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      store.clear();
      books.forEach(book => store.put(book));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private open(): Promise<IDBDatabase | undefined> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(undefined);
    return this.database ??= new Promise<IDBDatabase | undefined>((resolve) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(undefined);
    });
  }

  private readFallback(): Book[] {
    try { return JSON.parse(localStorage.getItem('bubabook-books') ?? '[]') as Book[]; } catch { return []; }
  }
  private writeFallback(books: Book[]): void { localStorage.setItem('bubabook-books', JSON.stringify(books)); }
  private async replaceFallback(book: Book): Promise<Book[]> {
    const books = this.readFallback().filter(item => item.id !== book.id).concat(book);
    return books;
  }
}

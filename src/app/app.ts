import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { Book, ReadingStatus, STATUS_LABELS } from './book.model';
import { BookService } from './book.service';

type SortMode = 'title' | 'author' | 'recent' | 'rating';
const TITLE_FONTS: Record<string, string> = {
  'Playfair Display': "'Playfair Display', Georgia, serif",
  'Cormorant Garamond': "'Cormorant Garamond', Georgia, serif",
  'DM Serif Display': "'DM Serif Display', Georgia, serif",
  Fraunces: "Fraunces, Georgia, serif",
  Lora: "Lora, Georgia, serif",
};
interface OpenLibraryBook { key: string; title?: string; author_name?: string[]; isbn?: string[]; subject?: string[]; first_publish_year?: number; number_of_pages?: number; cover_i?: number; cover_url?: string; }
interface OpenLibraryEdition { url?: string; title?: string; authors?: Array<{ name?: string }>; identifiers?: { isbn_10?: string[]; isbn_13?: string[] }; subjects?: Array<{ name?: string }>; publish_date?: string; number_of_pages?: number; cover?: { medium?: string; large?: string }; }
interface GoogleBooksResponse { items?: Array<{ id: string; volumeInfo?: { title?: string; authors?: string[]; industryIdentifiers?: Array<{ identifier?: string }>; categories?: string[]; publishedDate?: string; pageCount?: number; imageLinks?: { thumbnail?: string; smallThumbnail?: string } } }>; }

const emptyBook = (): Book => ({ id: '', title: '', author: '', isbn: '', genre: '', status: 'to-read', rating: undefined, spicyRating: undefined, isFavorite: false, notes: '', coverUrl: '', createdAt: '', updatedAt: '' });

@Component({
  selector: 'app-root',
  imports: [RouterLink, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly books = signal<Book[]>([]);
  readonly query = signal('');
  readonly statusFilter = signal('all');
  readonly genreFilter = signal('all');
  readonly sortMode = signal<SortMode>('title');
  readonly modalOpen = signal(false);
  readonly scanOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly selectedBook = signal<Book | null>(null);
  readonly draft = signal<Book>(emptyBook());
  readonly error = signal('');
  readonly info = signal('');
  readonly scanMessage = signal('');
  readonly catalogResults = signal<OpenLibraryBook[]>([]);
  readonly lookupLoading = signal(false);
  readonly lookupMessage = signal('');
  readonly statusLabels = STATUS_LABELS;
  readonly sampledCoverColors = signal<Record<string, string>>({});
  readonly titleFonts = Object.keys(TITLE_FONTS);
  readonly selectedFont = signal('Playfair Display');
  private stream?: MediaStream;
  private scannerControls?: IScannerControls;
  private scannerTimer?: number;
  private readonly coverLookupAttempted = new Set<string>();
  private readonly pageLookupAttempted = new Set<string>();

  readonly genres = computed(() => [...new Set(this.books().map(book => book.genre.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it')));
  readonly filteredBooks = computed(() => {
    const query = this.normalize(this.query());
    const filtered = this.books().filter(book => {
      const fields = [this.normalize(book.title), this.normalize(book.author), this.normalize(book.genre)];
      const isbnQuery = this.normalizeIsbn(this.query());
      return (!query || fields.some(value => value.includes(query)) || (!!isbnQuery && this.normalizeIsbn(book.isbn).includes(isbnQuery))) &&
        (this.statusFilter() === 'all' || book.status === this.statusFilter()) &&
        (this.genreFilter() === 'all' || book.genre === this.genreFilter());
    });
    const mode = this.sortMode();
    return [...filtered].sort((a, b) => mode === 'author' ? a.author.localeCompare(b.author, 'it') : mode === 'recent' ? b.updatedAt.localeCompare(a.updatedAt) : mode === 'rating' ? (b.rating ?? 0) - (a.rating ?? 0) : a.title.localeCompare(b.title, 'it'));
  });
  readonly shelves = computed(() => (['reading', 'to-read', 'read'] as ReadingStatus[]).map(status => ({ status, books: this.filteredBooks().filter(book => book.status === status) })).filter(group => group.books.length));

  constructor(private readonly service: BookService) {
    const savedFont = localStorage.getItem('bubabook-title-font');
    this.setTitleFont(savedFont && TITLE_FONTS[savedFont] ? savedFont : 'Playfair Display');
    void this.refresh();
  }

  async refresh(): Promise<void> {
    const books = await this.service.all();
    this.books.set(books);
    void this.fillMissingCovers(books);
    void this.fillMissingPageCounts(books);
  }

  private async fillMissingPageCounts(books: Book[]): Promise<void> {
    for (const book of books) {
      if (book.pageCount || !book.isbn || this.pageLookupAttempted.has(book.id)) continue;
      this.pageLookupAttempted.add(book.id);
      try {
        const params = new URLSearchParams({ bibkeys: `ISBN:${this.normalizeIsbn(book.isbn)}`, jscmd: 'data', format: 'json' });
        const response = await fetch(`https://openlibrary.org/api/books?${params}`);
        if (!response.ok) continue;
        const data = await response.json() as Record<string, OpenLibraryEdition>;
        let pageCount = data[`ISBN:${this.normalizeIsbn(book.isbn)}`]?.number_of_pages;
        if (!pageCount || pageCount < 1) {
          const editionResponse = await fetch(`https://openlibrary.org/isbn/${this.normalizeIsbn(book.isbn)}.json`);
          if (editionResponse.ok) {
            const editionData = await editionResponse.json() as { number_of_pages?: number };
            pageCount = editionData.number_of_pages;
          }
        }
        if (!pageCount || pageCount < 1) {
          const searchParams = new URLSearchParams({ isbn: this.normalizeIsbn(book.isbn), q: `isbn:${this.normalizeIsbn(book.isbn)}`, limit: '5', fields: 'isbn,number_of_pages' });
          const searchResponse = await fetch(`https://openlibrary.org/search.json?${searchParams}`);
          if (searchResponse.ok) {
            const searchData = await searchResponse.json() as { docs?: OpenLibraryBook[] };
            const exact = searchData.docs?.find(item => item.isbn?.some(value => this.normalizeIsbn(value) === this.normalizeIsbn(book.isbn)));
            pageCount = exact?.number_of_pages;
          }
        }
        if (!pageCount || pageCount < 1) continue;
        const updated = { ...book, pageCount, updatedAt: new Date().toISOString() };
        await this.service.save(updated);
        this.books.update(current => current.map(item => item.id === book.id ? updated : item));
      } catch { /* Il numero di pagine è facoltativo; se manca il dorso resta medio. */ }
    }
  }

  private async fillMissingCovers(books: Book[]): Promise<void> {
    for (const book of books) {
      const legacyCoverId = !!book.isbn && /\/b\/id\/\d+-M\.jpg/.test(book.coverUrl);
      if ((book.coverUrl && !legacyCoverId) || this.coverLookupAttempted.has(book.id)) continue;
      this.coverLookupAttempted.add(book.id);
      try {
        const params = new URLSearchParams({ q: book.isbn ? `isbn:${this.normalizeIsbn(book.isbn)}` : `title:${book.title} author:${book.author}`, limit: '3', fields: 'key,title,author_name,isbn,cover_i' });
        const response = await fetch(`https://openlibrary.org/search.json?${params}`);
        if (!response.ok) continue;
        const data = await response.json() as { docs?: OpenLibraryBook[] };
        const matching = data.docs?.find(item => item.cover_i);
        if (!matching?.cover_i) continue;
        const isbn = matching.isbn?.find(value => value.length === 13) ?? book.isbn;
        const coverUrl = isbn ? `https://covers.openlibrary.org/b/isbn/${this.normalizeIsbn(isbn)}-M.jpg?default=false` : `https://covers.openlibrary.org/b/id/${matching.cover_i}-M.jpg`;
        const updated = { ...book, coverUrl, updatedAt: new Date().toISOString() };
        await this.service.save(updated);
        this.books.update(current => current.map(item => item.id === book.id ? updated : item));
      } catch { /* Il catalogo resta usabile anche se il servizio copertine non risponde. */ }
    }
  }

  openAdd(): void { this.editingId.set(null); this.selectedBook.set(null); this.draft.set(emptyBook()); this.error.set(''); this.catalogResults.set([]); this.lookupMessage.set(''); this.modalOpen.set(true); }
  openEdit(book: Book): void { this.selectedBook.set(null); this.editingId.set(book.id); this.draft.set({ ...book }); this.error.set(''); this.catalogResults.set([]); this.lookupMessage.set(''); this.modalOpen.set(true); }
  openDetails(book: Book): void { this.selectedBook.set(book); }
  closeModal(): void { this.modalOpen.set(false); this.error.set(''); }

  async saveBook(): Promise<void> {
    const value = this.draft();
    if (!value.title.trim() || !value.author.trim()) { this.error.set('Titolo e autore sono obbligatori.'); return; }
    const now = new Date().toISOString();
    const existing = this.books().find(book => book.id === this.editingId());
    const book: Book = { ...value, id: existing?.id ?? crypto.randomUUID(), title: value.title.trim(), author: value.author.trim(), isbn: this.normalizeIsbn(value.isbn), genre: value.genre.trim(), notes: value.notes.trim(), createdAt: existing?.createdAt ?? now, updatedAt: now };
    if (book.isbn && this.books().some(item => item.isbn === book.isbn && item.id !== book.id)) { this.error.set('Questo ISBN è già presente nella libreria.'); return; }
    await this.service.save(book);
    await this.refresh();
    this.modalOpen.set(false);
    this.info.set(existing ? 'Libro aggiornato.' : 'Libro aggiunto alla libreria.');
    window.setTimeout(() => this.info.set(''), 2600);
  }

  async deleteBook(book: Book): Promise<void> {
    if (!window.confirm(`Vuoi rimuovere “${book.title}” dalla libreria?`)) return;
    await this.service.remove(book.id);
    this.selectedBook.set(null);
    await this.refresh();
    this.info.set('Libro rimosso dalla libreria.');
    window.setTimeout(() => this.info.set(''), 2600);
  }

  async changeStatus(book: Book, status: ReadingStatus): Promise<void> { await this.service.save({ ...book, status, updatedAt: new Date().toISOString() }); await this.refresh(); }
  updateDraft<K extends keyof Book>(key: K, value: Book[K]): void { this.draft.update(book => ({ ...book, [key]: value })); }
  updateBookStatus(book: Book, value: string): void { void this.changeStatus(book, value as ReadingStatus); }
  updateQuery(value: string): void { this.query.set(value); }
  updateStatusFilter(value: string): void { this.statusFilter.set(value); }
  updateGenreFilter(value: string): void { this.genreFilter.set(value); }
  updateSort(value: string): void { this.sortMode.set(value as SortMode); }
  setTitleFont(font: string): void {
    if (!TITLE_FONTS[font]) return;
    this.selectedFont.set(font);
    document.documentElement.style.setProperty('--font-book-title', TITLE_FONTS[font]);
    localStorage.setItem('bubabook-title-font', font);
  }
  clearFilters(): void { this.query.set(''); this.statusFilter.set('all'); this.genreFilter.set('all'); }
  statusLabel(status: ReadingStatus): string { return STATUS_LABELS[status]; }
  spineRating(book: Book): string { return book.rating ? '★'.repeat(book.rating) : 'BubaBook'; }
  async toggleFavorite(book: Book): Promise<void> {
    const updated = { ...book, isFavorite: !book.isFavorite, updatedAt: new Date().toISOString() };
    await this.service.save(updated);
    this.books.update(current => current.map(item => item.id === book.id ? updated : item));
    this.selectedBook.set(updated);
  }
  countStatus(status: ReadingStatus): number { return this.books().filter(book => book.status === status).length; }
  pageSize(book: Book): 'small' | 'medium' | 'large' {
    if (!book.pageCount || book.pageCount < 1) return 'medium';
    if (book.pageCount <= 300) return 'small';
    if (book.pageCount <= 800) return 'medium';
    return 'large';
  }
  coverStyle(book: Book, index: number): string {
    return book.spineColor || this.sampledCoverColors()[book.id] || '#70436f';
  }
  coverTextColor(book: Book): string {
    const color = book.spineColor || this.sampledCoverColors()[book.id];
    if (!color) return '#f6effa';
    const channels = color.match(/[\da-f]{2}/gi)?.map(value => parseInt(value, 16) / 255) ?? [0.3, 0.3, 0.3];
    const luminance = channels.map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4).reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
    return luminance > .42 ? '#261f2b' : '#fff8ff';
  }
  sampleCoverColor(book: Book, event: Event): void {
    const image = event.target as HTMLImageElement;
    try {
      if (!image.naturalWidth) return;
      const canvas = document.createElement('canvas');
      const width = 32; const height = 48;
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return;
      context.drawImage(image, 0, 0, width, height);
      const pixels = context.getImageData(0, 0, width, height).data;
      const bins = new Map<string, { count: number; r: number; g: number; b: number; saturation: number; lightness: number }>();
      for (let i = 0; i < pixels.length; i += 16) {
        const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const lightness = (max + min) / 2;
        const saturation = max === 0 ? 0 : (max - min) / max;
        if (lightness < 20 || lightness > 238 || saturation < .22) continue;
        const key = `${Math.round(r / 32)}-${Math.round(g / 32)}-${Math.round(b / 32)}`;
        const bin = bins.get(key) ?? { count: 0, r: 0, g: 0, b: 0, saturation: 0, lightness: 0 };
        bin.count++; bin.r += r; bin.g += g; bin.b += b; bin.saturation += saturation; bin.lightness += lightness;
        bins.set(key, bin);
      }
      const candidates = [...bins.values()].filter(bin => bin.count >= 2).sort((a, b) => {
        // Accenti saturi come il fucsia del lettering vincono sui toni terrosi poco saturi.
        const score = (bin: typeof a) => (bin.saturation / bin.count) * Math.sqrt(bin.count) * (bin.lightness / bin.count < 90 ? 1.2 : 1);
        return score(b) - score(a);
      });
      const winner = candidates[0];
      if (!winner) return;
      const average = [winner.r, winner.g, winner.b].map(value => Math.round(value / winner.count));
      // Mantiene nero/viola profondo sul dorso e lascia agli accenti della copertina la tinta.
      const scale = Math.min(.56, 88 / Math.max(...average));
      const color = `#${average.map(value => Math.round(value * scale).toString(16).padStart(2, '0')).join('')}`;
      this.sampledCoverColors.update(colors => ({ ...colors, [book.id]: color }));
    } catch { /* Se il provider non permette la lettura, resta la palette viola. */ }
  }
  private normalize(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('it').trim(); }
  private normalizeIsbn(value: string): string { return value.replace(/[\s-]/g, '').toUpperCase(); }

  async lookupBooks(): Promise<void> {
    const isbn = this.normalizeIsbn(this.draft().isbn);
    const term = isbn || this.draft().title.trim() || this.draft().author.trim();
    if (!term) { this.lookupMessage.set('Scrivi titolo, autore o ISBN per cercare nel catalogo online.'); return; }
    this.lookupLoading.set(true); this.lookupMessage.set(''); this.catalogResults.set([]);
    try {
      // Google Books è la prima fonte. Open Library viene interrogata solo se non restituisce libri.
      try {
        // Il vincolo simultaneo su titolo e autore esclude molte edizioni tradotte
        // o con varianti editoriali. Cerca sul titolo e lascia autore/edizione ai risultati.
        const googleQuery = isbn ? `isbn:${isbn}` : this.draft().title.trim()
          ? `intitle:${this.draft().title.trim()}`
          : `inauthor:${this.draft().author.trim()}`;
        const googleParams = new URLSearchParams({ q: googleQuery, maxResults: '20', printType: 'books' });
        const googleResponse = await fetch(`https://www.googleapis.com/books/v1/volumes?${googleParams}`);
        if (googleResponse.ok) {
          const googleData = await googleResponse.json() as GoogleBooksResponse;
          const googleResults: OpenLibraryBook[] = (googleData.items ?? []).map(item => {
            const info = item.volumeInfo ?? {};
            const identifiers = info.industryIdentifiers?.map(identifier => identifier.identifier || '').filter(Boolean) ?? [];
            return {
              key: `google:${item.id}`,
              title: info.title,
              author_name: info.authors,
              isbn: identifiers,
              subject: info.categories,
              first_publish_year: Number(info.publishedDate?.match(/\d{4}/)?.[0]) || undefined,
              number_of_pages: info.pageCount,
              cover_url: (info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || '').replace(/^http:/, 'https:'),
            };
          }).filter(result => !!result.title);
          if (googleResults.length) {
            this.catalogResults.set(googleResults);
            this.lookupMessage.set('Risultati da Google Books. Scegli un’edizione per importare i dati.');
            return;
          }
        }
      } catch { /* Se Google Books non risponde, si prova comunque Open Library. */ }

      if (isbn) {
        // L’endpoint Books risolve direttamente l’edizione associata all’ISBN, inclusi i record italiani.
        const params = new URLSearchParams({ bibkeys: `ISBN:${isbn}`, jscmd: 'data', format: 'json' });
        const response = await fetch(`https://openlibrary.org/api/books?${params}`);
        if (response.ok) {
          const data = await response.json() as Record<string, OpenLibraryEdition>;
          const edition = data[`ISBN:${isbn}`];
          if (edition?.title) {
            const coverUrl = edition.cover?.medium || edition.cover?.large || '';
            const coverMatch = coverUrl.match(/\/b\/id\/(\d+)-/);
            let pageCount = edition.number_of_pages;
            if (!pageCount && edition.url) {
              const editionResponse = await fetch(`${edition.url}.json`);
              if (editionResponse.ok) {
                const editionData = await editionResponse.json() as { number_of_pages?: number };
                pageCount = editionData.number_of_pages;
              }
            }
            if (!pageCount) {
              const searchParams = new URLSearchParams({ isbn, q: `isbn:${isbn}`, limit: '5', fields: 'isbn,number_of_pages' });
              const searchResponse = await fetch(`https://openlibrary.org/search.json?${searchParams}`);
              if (searchResponse.ok) {
                const searchData = await searchResponse.json() as { docs?: OpenLibraryBook[] };
                pageCount = searchData.docs?.find(item => item.isbn?.some(value => this.normalizeIsbn(value) === isbn))?.number_of_pages;
              }
            }
            const result: OpenLibraryBook = {
              key: edition.url || `ISBN:${isbn}`, title: edition.title,
              author_name: edition.authors?.map(author => author.name || '').filter(Boolean),
              isbn: [...(edition.identifiers?.isbn_13 || []), ...(edition.identifiers?.isbn_10 || [])],
              subject: edition.subjects?.map(subject => subject.name || '').filter(Boolean),
              first_publish_year: Number(edition.publish_date?.match(/\d{4}/)?.[0]) || undefined,
              number_of_pages: pageCount,
              cover_i: coverMatch ? Number(coverMatch[1]) : undefined, cover_url: coverUrl,
            };
            this.catalogResults.set([result]);
            this.lookupMessage.set('Edizione trovata tramite ISBN. Controlla i dati e tocca il risultato per importarlo.');
            return;
          }
        }
        // Ripiego sull’indice di ricerca: alcuni ISBN non sono esposti dal Books API.
        const fallbackParams = new URLSearchParams({ isbn, q: `isbn:${isbn}`, limit: '12', fields: 'key,title,author_name,isbn,subject,first_publish_year,number_of_pages,cover_i' });
        const fallbackResponse = await fetch(`https://openlibrary.org/search.json?${fallbackParams}`);
        if (!fallbackResponse.ok) throw new Error('request');
        const data = await fallbackResponse.json() as { docs?: OpenLibraryBook[] };
        this.catalogResults.set(data.docs ?? []);
      } else {
        // Stesso criterio più permissivo nel fallback: la grafia dell’autore può
        // cambiare tra ristampe e traduzioni anche quando il titolo è corretto.
        const query = this.draft().title.trim() || this.draft().author.trim();
        const params = new URLSearchParams({ q: query, limit: '12', fields: 'key,title,author_name,isbn,subject,first_publish_year,number_of_pages,cover_i' });
        const response = await fetch(`https://openlibrary.org/search.json?${params}`);
        if (!response.ok) throw new Error('request');
        const data = await response.json() as { docs?: OpenLibraryBook[] };
        this.catalogResults.set(data.docs ?? []);
      }
      if (!this.catalogResults().length) this.lookupMessage.set('Nessun risultato né su Google Books né su Open Library. Controlla l’ISBN oppure prova con titolo e autore.');
    } catch {
      this.lookupMessage.set('Non riesco a raggiungere Google Books o Open Library in questo momento. Puoi riprovare o compilare i dati manualmente.');
    } finally { this.lookupLoading.set(false); }
  }

  selectCatalogBook(result: OpenLibraryBook): void {
    const isbn = result.isbn?.find(value => value.length === 13) ?? result.isbn?.[0] ?? '';
    const coverUrl = result.cover_url || (isbn ? `https://covers.openlibrary.org/b/isbn/${this.normalizeIsbn(isbn)}-M.jpg?default=false` : result.cover_i ? `https://covers.openlibrary.org/b/id/${result.cover_i}-M.jpg` : '');
    const current = this.draft();
    this.draft.set({ ...current, title: result.title ?? current.title, author: result.author_name?.join(', ') ?? current.author, isbn, genre: result.subject?.[0] ?? current.genre, publishedYear: result.first_publish_year ?? current.publishedYear, pageCount: result.number_of_pages ?? current.pageCount, coverUrl });
    this.catalogResults.set([]);
    this.lookupMessage.set('Dati importati dal catalogo. Puoi rivederli e scegliere lo stato prima di salvare.');
  }

  async scanIsbn(): Promise<void> {
    this.scanMessage.set('Consenti l’accesso alla fotocamera e inquadra il codice a barre sul retro del libro.');
    this.scanOpen.set(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Fotocamera non supportata');
      // Lascia ad Angular il tempo di mostrare il video prima di avviare il lettore.
      await new Promise(resolve => setTimeout(resolve, 0));
      const video = document.querySelector<HTMLVideoElement>('#isbn-camera');
      if (!video) throw new Error('Anteprima fotocamera non disponibile');
      const reader = new BrowserMultiFormatReader();
      this.scannerControls = await reader.decodeFromVideoDevice(undefined, video, result => {
        const code = result?.getText().replace(/[^0-9X]/gi, '') ?? '';
        if (/^(978|979)\d{10}$/.test(code)) {
          this.updateDraft('isbn', code);
          this.scanMessage.set(`ISBN rilevato: ${code}`);
          this.stopScanner();
          void this.lookupBooksForIsbn(code);
        }
      });
    } catch (error) {
      console.warn('Scansione ISBN non avviata', error);
      this.scanMessage.set('Fotocamera non disponibile o permesso negato. Puoi inserire l’ISBN manualmente.');
      this.stopScanner(false);
    }
  }

  stopScanner(close = true): void {
    this.scannerControls?.stop();
    this.scannerControls = undefined;
    if (this.scannerTimer) window.clearTimeout(this.scannerTimer);
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
    if (close) this.scanOpen.set(false);
  }

  private async lookupBooksForIsbn(isbn: string): Promise<void> {
    this.updateDraft('isbn', isbn);
    await this.lookupBooks();
  }

  exportBackup(): void {
    const blob = new Blob([JSON.stringify({ app: 'BubaBook', version: 1, exportedAt: new Date().toISOString(), books: this.books() }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `bubabook-backup-${new Date().toISOString().slice(0, 10)}.json`; link.click(); URL.revokeObjectURL(url);
  }

  async importBackup(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as { books?: Book[] } | Book[];
      const books = Array.isArray(parsed) ? parsed : parsed.books;
      if (!books || !Array.isArray(books) || books.some(book => !book.id || !book.title || !book.author)) throw new Error('invalid');
      await this.service.replaceAll(books);
      await this.refresh();
      this.info.set(`Backup importato: ${books.length} libri.`);
    } catch { this.info.set('Il file non è un backup BubaBook valido.'); }
    input.value = '';
    window.setTimeout(() => this.info.set(''), 3500);
  }
}

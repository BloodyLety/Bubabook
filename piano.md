# Piano di progetto — Catalogo libri Angular

## Obiettivo

Realizzare un'applicazione web curata per catalogare libri, tenere traccia delle letture e ritrovare rapidamente i titoli tramite ricerca e filtri. Il lavoro procede per fasi verificabili; questo documento è la guida operativa del progetto.

## Ambito iniziale (MVP)

- Aggiungere, visualizzare, modificare ed eliminare libri.
- Cercare per titolo, autore, ISBN e genere.
- Scansionare il codice a barre ISBN con la fotocamera, con inserimento manuale come alternativa.
- Filtrare per stato di lettura e genere; ordinare i risultati.
- Gestire gli stati **Da leggere**, **In lettura** e **Letto**.
- Registrare valutazione e note personali.
- Conservare i dati nel browser con IndexedDB; prevedere esportazione/importazione JSON come backup.
- Usare l'app su desktop e dispositivi mobili.

Fuori dall'MVP: account, sincronizzazione cloud, social, statistiche avanzate e importazione automatica da servizi esterni.

## Modello dati

Definire un tipo `Book` con:

- `id`: identificatore stabile.
- `title`, `author`: stringhe obbligatorie.
- `isbn`: stringa facoltativa, normalizzata rimuovendo spazi e trattini.
- `coverUrl`: URL facoltativo della copertina.
- `genre`: genere facoltativo.
- `publishedYear`: anno facoltativo.
- `status`: `to-read | reading | read`.
- `rating`: valore facoltativo da 1 a 5.
- `notes`: testo facoltativo.
- `createdAt`, `updatedAt`: date di creazione e modifica.

Validare i campi all'inserimento e durante la modifica. Gestire copertine mancanti con una copertina sostitutiva coerente con il design.

## Design system

### Direzione visiva — approvata

Biblioteca contemporanea in modalità notte: sfondo grigio antracite, superfici grafite, accenti viola/lilla e scaffali letterali in legno scuro. Mostrare i libri come volumi affiancati sui ripiani con dorsi a tinta piena, titolo e autore tipografici, senza immagini sul dorso; derivare il colore dal campione della copertina quando disponibile e usare la palette viola in assenza di copertina. La copertina completa può apparire nel dettaglio. Nome approvato: **BubaBook**.

### Token iniziali

Centralizzare i token in CSS custom properties, così da poterli regolare senza modificare ogni componente.

- **Sfondo:** grigio antracite; superfici grafite.
- **Testo:** bianco caldo per il testo principale, lilla-grigio per quello secondario.
- **Primario:** viola medio per azioni principali e selezioni.
- **Accento:** lilla per stati e dettagli, ambra per valutazioni.
- **Spaziatura:** scala 4, 8, 12, 16, 24, 32, 48 px.
- **Raggi:** piccoli per controlli, medi per card, ampi per pannelli e dialog.
- **Tipografia:** carattere serif o display per titoli editoriali; sans serif leggibile per controlli e testo operativo.
- **Movimento:** transizioni brevi e discrete, senza affidare le informazioni al solo movimento.

I valori visivi definitivi si consolidano quando sono disponibili le prime schermate. Controllare contrasto, focus visibile, dimensioni dei target e riduzione delle animazioni.

### Componenti condivisi

- Pulsanti primari, secondari e icona, con stati focus, hover, disabilitato e caricamento.
- Campi testo, textarea, select e ricerca con etichette ed errori leggibili.
- Chip per stato e genere; controllo per valutazione.
- Card libro, griglia e copertina sostitutiva.
- Dialog o pannello per aggiunta/modifica e conferma eliminazione.
- Messaggi di esito, stato vuoto, nessun risultato e caricamento.

## Schermate e comportamento

### Catalogo

- Barra di navigazione e accesso evidente all'aggiunta di un libro.
- Ricerca per titolo, autore, ISBN e genere; filtri per stato/genere e ordinamento.
- Accesso alla ricerca ISBN manuale o tramite scanner fotocamera.
- Griglia adattiva di copertine e schede sintetiche.
- Stato vuoto con invito ad aggiungere il primo libro; nessun risultato con possibilità di azzerare filtri.

### Adattamento ai dispositivi

- **Desktop:** più ripiani visibili insieme, ricerca e filtri sulla stessa riga.
- **Tablet:** navigazione e strumenti compatti; scaffali scorrevoli orizzontalmente per mantenere le copertine leggibili.
- **Mobile:** un ripiano alla volta con scorrimento orizzontale, comandi impilati e pulsanti comodi da toccare.
- Evitare che la pagina si allarghi oltre lo schermo; mantenere titoli, autori e azioni leggibili a ogni larghezza.

### Dettaglio libro

- Copertina, titolo, autore e metadati.
- Stato di lettura modificabile, valutazione e note.
- Azioni per modificare e rimuovere il libro.

### Form libro

- Campi essenziali ben distinguibili da quelli facoltativi.
- Validazione inline; mantenere i dati inseriti se la validazione fallisce.
- Modalità aggiunta e modifica con comportamento coerente.

### Raccolte

- Viste per stato di lettura, con conteggi e collegamento ai libri.
- Filtri combinabili e ordinamento mantenuti in modo prevedibile.

## Architettura Angular

Organizzare per funzionalità, evitando componenti monolitici:

```text
src/app/
  core/          servizi condivisi, configurazione e tipi centrali
  shared/        controlli e componenti riutilizzabili
  catalog/       pagina catalogo, ricerca e filtri
  books/         dettaglio, form e logica dei libri
  collections/   viste per stato/genere
```

Usare Angular Router per le viste e componenti standalone, secondo la versione Angular scelta. Tenere separati UI e accesso ai dati tramite un `BookService` o repository. Lo storage locale deve essere sostituibile in futuro da un'API senza riscrivere le schermate.

## Fasi operative

### Fase 1 — Fondamenta

- [x] Creare il progetto Angular con routing e stili globali.
- [ ] Definire modello `Book`, stati ammessi e dati iniziali di esempio.
- [ ] Impostare struttura per funzionalità e navigazione base.
- **Pronto quando:** l'app si avvia e mostra le viste iniziali senza errori.

### Fase 2 — Design system e layout

- [x] Aggiungere token di colore, tipografia, spaziatura, raggi e ombre.
- [x] Costruire shell responsive e componenti condivisi essenziali.
- [x] Definire focus, errori, stati vuoti e copertina sostitutiva.
- **Pronto quando:** le schermate condividono uno stile consistente e sono utilizzabili da tastiera.

### Fase 3 — Catalogo e persistenza

- [x] Implementare servizio/repository per leggere e salvare libri.
- [x] Usare IndexedDB con fallback a `localStorage` quando IndexedDB non è disponibile.
- [x] Creare gli scaffali illustrati dinamicamente e le viste catalogo vuoto/nessun risultato.
- [x] Aggiungere esportazione e importazione backup JSON.
- **Pronto quando:** i libri salvati ricompaiono dopo aver ricaricato l'app.

### Fase 4 — CRUD e dettaglio

- [x] Implementare aggiunta e modifica con validazione.
- [x] Creare dettaglio libro e cambio dello stato di lettura.
- [x] Implementare eliminazione con conferma.
- **Pronto quando:** si può completare il ciclo aggiungi, consulta, modifica ed elimina.

### Fase 5 — Ricerca, filtri e raccolte

- [x] Implementare ricerca per titolo, autore, ISBN e genere senza distinguere maiuscole e minuscole.
- [x] Aggiungere scansione ISBN da fotocamera con inserimento manuale alternativo.
- [x] Integrare la ricerca Open Library per titolo/autore/ISBN e importare metadati/coperte nel modulo senza configurare una chiave API.
- [x] Aggiungere filtri combinabili per stato e genere.
- [x] Aggiungere ordinamento per titolo, autore, data di modifica o valutazione.
- [x] Creare ripiani per stato con conteggi.
- **Pronto quando:** filtri e ordinamento producono risultati coerenti e si possono azzerare facilmente.

### Fase 6 — Rifinitura

- [x] Adattare scaffali, menu e form a mobile, tablet e desktop.
- [x] Aggiungere focus visibile, etichette e contrasto per i controlli principali.
- [x] Curare feedback di salvataggio, errori e conferme.
- [ ] Verificare i flussi end-to-end su dispositivi e correggere i difetti emersi.
- **Pronto quando:** i flussi MVP sono chiari e fruibili sui formati di schermo previsti.

## Flussi principali da mantenere funzionanti

1. Aggiungere un libro e trovarlo nel catalogo.
2. Cercare un libro per titolo, autore, ISBN o genere.
3. Inquadrare un codice ISBN oppure inserirlo manualmente e verificare la corrispondenza.
4. Combinare genere e stato, poi rimuovere i filtri.
5. Aprire un libro, aggiornare stato, valutazione o note e vedere i dati persistiti.
6. Modificare un libro e annullare una rimozione prima della conferma.
7. Usare catalogo vuoto, risultati vuoti e moduli non validi senza perdere orientamento.

## Decisioni e sviluppi successivi

- Prima persistenza locale con IndexedDB; in seguito backend/API se serve sincronizzazione tra dispositivi.
- Salvare nei record solo metadati e URL delle copertine, non duplicati di immagini; caricare le copertine in modo differito. Offrire backup JSON per proteggere la raccolta.
- Prima catalogazione manuale; in seguito possibile ricerca di metadati e copertine tramite provider esterno.
- Aggiungere nuove funzioni solo dopo aver verificato l'MVP: statistiche, liste personalizzate, esportazione/importazione e autenticazione.

## Registro di avanzamento

Aggiornare questa sezione mentre si lavora, segnando le caselle completate e annotando decisioni che cambiano il piano.

- Stato: MVP implementato; build Angular completata con successo. Resta la verifica manuale dei flussi su desktop, tablet e mobile.
- Prossimo passo: avviare BubaBook, provare aggiunta/ricerca/modifica/backup e fare la rifinitura responsive/accessibile.

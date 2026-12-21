# BubaBook

Libreria personale responsive, progettata per telefono, tablet e desktop. I libri restano salvati nel browser del dispositivo.

## Funzioni

- Ricerca di libri per titolo, autore o ISBN tramite Open Library
- Scansione ISBN con la fotocamera, nei browser compatibili
- Scaffale con dorsi colorati dalla copertina e dimensioni basate sul numero di pagine
- Stati di lettura, valutazione, piccantezza e preferiti
- Backup locale esportabile e importabile

## Avvio in locale

Richiede Node.js e npm.

```bash
npm install
npm start
```

Apri `http://localhost:4200/`.

## Build di produzione

```bash
npm run build
```

Angular scrive i file pubblicabili in `dist/catalogo-libri/browser`.

## Dati e servizi

La libreria viene conservata nello storage del browser e non si sincronizza tra dispositivi. Le ricerche e alcuni metadati dei libri usano le API pubbliche di Open Library. Le preferenze di font vengono salvate localmente nel browser.

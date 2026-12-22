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

## Pubblicazione su GitHub Pages

Il workflow in `.github/workflows/deploy.yml` compila e pubblica il sito a ogni push sul branch `main`. La prima volta, nelle impostazioni della repository, imposta **Pages → Build and deployment → Source → GitHub Actions**. Dopo il primo deploy, il sito sarà disponibile su `https://bloodylety.github.io/Bubabook/`.

## Installazione su telefono

Su iPhone apri il sito in Safari, tocca **Condividi** e scegli **Aggiungi alla schermata Home**. Su Android apri il sito in Chrome e scegli **Installa app** dal menu del browser. Il manifest include le icone BubaBook per la schermata Home.

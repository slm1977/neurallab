# ADR 001 — Stack e interfaccia

**Stato:** approvato in M0.

## Contesto

Il laboratorio deve funzionare interamente nel browser e rendere interattivi e osservabili i calcoli.

## Decisione

Adottare React, TypeScript strict e Vite. Usare SVG per la rete, gli elementi matematici interattivi e le alternative tabellari per l'accessibilità. Adottare Recharts per i grafici di analisi quando richiesti dalle funzionalità.

Il motore matematico resterà una libreria TypeScript pura, con funzioni deterministiche e dipendenze esplicite. Worker, orchestrazione e presentazione costituiscono livelli distinti.

Lingua iniziale italiana, testi di interfaccia in `src/i18n/`. Su schermi piccoli, pannelli a schede con canvas zoomabile. I requisiti WCAG 2.2 AA del capitolo 13 orientano la progettazione fin dal microscopio M1.

## Conseguenze

React gestisce la presentazione, SVG rende nodi e connessioni ispezionabili e TypeScript consente di rendere espliciti gli invarianti dei dati. Vite produce asset statici. La quantità di nodi SVG e la frequenza degli aggiornamenti saranno misurate durante le milestone con reti e training.

Le dipendenze iniziali sono fissate in `package.json` e `package-lock.json`. Recharts è approvato per la milestone dei grafici.

# NeuralLab

**Versione 1.0.0** · Software realizzato da Stefano Leone Monni esclusivamente per scopi didattici ed educativi · Licenza [MIT](LICENSE).

Laboratorio web interattivo per comprendere, costruire e addestrare reti neurali al liceo scientifico. Build. Train. Understand.

Le milestone M0–M10 del laboratorio sono implementate. Il percorso didattico comprende microscopio, rete, training e Time Machine, dataset, analisi, inferenza, esperimenti, progetti e funzionalità avanzate. I report documentano le verifiche e i limiti.

## Avvio locale

Usare Node.js 22 LTS (versione di riferimento 22.24.0, indicata in `.nvmrc`) e npm 10.9.9.

Con nvm, eseguire `nvm install` e `nvm use` dalla directory del progetto per selezionare la versione prevista.

```bash
npm ci
npm run dev
```

Aprire l'indirizzo indicato da Vite. La schermata iniziale è in italiano.

## Costruisci la rete

L'editor si apre con una rete 2 → 1 e i pesi e bias della fixture T01, in modalità di inizializzazione manuale. Per costruire una rete 2 → 3 → 1:

1. Selezionare «Aggiungi layer nascosto» e confermare la modifica scegliendo se mantenere i parametri compatibili o reinizializzare la rete.
2. Nel layer nascosto impostare il numero di neuroni a 3, premere «Applica dimensione» e confermare. Si possono modificare anche le dimensioni di ingresso e uscita, aggiungere o rimuovere layer nascosti e scegliere le attivazioni scalari. Softmax è disponibile nel layer di uscita.
3. Selezionare un neurone, un arco dello schema o l'elemento corrispondente nella tabella. Nell'inspector si modifica il bias del neurone, il peso dell'arco oppure lo stato attivo della connessione.
4. Usare l'inizializzazione manuale per conservare i valori, oppure scegliere zero, uniforme, Xavier o He e premere «Inizializza». Un seed identico con la stessa struttura e metodo produce gli stessi pesi. L'inizializzazione conserva le maschere delle connessioni.
5. Ingrandire, adattare o scorrere il canvas e filtrare la coppia di layer da visualizzare. Le etichette numeriche automatiche si mostrano fino a 100 archi visibili. I valori completi sono sempre consultabili nella tabella paginata e nell'inspector.

Il riepilogo indica forma della rete, parametri attivi/totali (pesi e bias) e connessioni attive/totali. I parametri con valori non validi e le topologie oltre i limiti concordati vengono rifiutati.

Nei display piccoli i pannelli Topologia, Rete e Inspector sono disponibili a schede. «Microscopio» apre l'esempio manuale indipendente di M1. «Propagazione» usa la rete costruita nell'editor. «Addestra» usa la stessa rete e condivide gli aggiornamenti confermati. Gli ambienti mantengono lo stato di lavoro durante il cambio vista.

## Propagazione in avanti

1. Costruire e configurare la rete, quindi aprire «Propagazione». Inserire un valore finito per ciascun neurone di ingresso.
2. Premere «Calcola forward». Il core calcola tutti i layer nell'ordine stabilito, conservando pre-attivazioni, uscite e operazioni realmente eseguite.
3. Nello schema, selezionare un neurone per esaminarne gli ingressi, i prodotti, la somma, il bias e l'attivazione, oppure selezionare un arco per vederne il contributo. Scegliere pesi o prodotti per le etichette degli archi. Il colore e lo spessore continuano a rappresentare i pesi.
4. Consultare la traccia in ordine logico, filtrarla per layer e selezionare una riga per ritrovare l'elemento corrispondente nell'inspector.
5. Selezionare softmax nel layer di uscita per osservare la normalizzazione con sottrazione del logit massimo. Le uscite sono valori tra 0 e 1 la cui somma è circa 1.
6. Dopo aver modificato parametri, topologia o ingressi, ripetere il forward. In caso di modifica o di errore, la vista identifica chiaramente il risultato dell'ultimo calcolo valido.

Un esempio riproducibile con calcoli semplici si ottiene costruendo una rete 2 → 3 → 1, con ReLU nel layer nascosto e identità in uscita, inizializzando uniformemente tutti i pesi con minimo e massimo uguali a 1. I bias sono zero. Con ingressi 1 e 2 i tre neuroni nascosti producono ciascuno 3 e l'uscita è 9. È possibile seguire i 26 passaggi nella traccia.

Il forward è un'inferenza deterministica e conserva i parametri.

## Addestra la rete

1. In «Costruisci» configura dimensioni, attivazioni, maschere e pesi iniziali. In «Dataset» prepara i campioni da usare per il training, oppure scegli uno degli esempi rapidi in «Addestra». Gli esempi AND, OR e XOR richiedono 2 ingressi e 1 uscita sigmoid, la regressione lineare 2 ingressi e 1 uscita identità, le tre classi 2 ingressi e 3 uscite softmax.
2. Scegli la funzione di loss compatibile (BCE o MSE per sigmoid, MSE per identità, CE per softmax), learning rate, dimensione batch, seed dello shuffle ed epoche massime. «Prepara sessione» conserva esattamente i parametri iniziali. Il Worker esegue tutto l'addestramento nel browser.
3. «Avvia» esegue automaticamente le fasi. «Pausa» e «Stop» conservano fase, campione e batch in corso. «Micro-step», «Passo fase», «Passo campione», «Passo batch» e «Passo epoca» permettono di avanzare con granularità diverse. Le velocità Lenta e Normale mostrano una operazione alla volta. Prima di UPDATE, osserva la proposta di aggiornamento nella tabella. I pesi effettivi cambiano soltanto al commit del batch.
4. Nei pannelli Calcolo del campione e Gradienti scegli layer e neurone. Osserva input, target, uscita, loss, z, a, derivata, delta, gradiente del campione, gradiente medio del batch, pesi/bias prima e dopo. Su mobile usa le schede Configura, Controlli, Calcoli, Gradienti e Debugger.
5. Le metriche train sono ricalcolate dopo l'epoca con i parametri finali. Le tabelle logiche usano tutte le quattro righe per il training. La stima indipendente della generalizzazione richiede gli split di M6.
6. «Reset sessione» ripristina lo snapshot iniziale, compresi contatori e shuffle, e azzera la storia. «Chiudi sessione» conserva gli aggiornamenti confermati e riabilita le modifiche in Costruisci. In presenza di un batch incompleto, viene richiesta conferma prima di scartarlo. Propagazione usa sempre l'ultimo snapshot confermato della rete.

### Demo riproducibile XOR

Costruisci 2 → 3 → 1 con tanh nel layer nascosto e sigmoid in uscita. Inizializza con Xavier e seed 42. Scegli XOR, BCE, learning rate 0,5, batch 4, seed shuffle 42, mescolamento attivo ed epoche massime 4.000. Prepara la sessione e avvia in modalità rapida. Nei test M4 la rete ha classificato tutte le quattro righe correttamente, con BCE circa 0,001292. La stessa configurazione è verificata per AND e OR con rete 2 → 1 sigmoid.

## Debugger visuale e Time Machine

1. Prepara la sessione, poi premi «Micro-step» oppure «Avanza operazione» nel Debugger. La prima operazione seleziona il campione. Le successive mostrano prodotti, somme, attivazioni, termini della loss, delta, gradienti, accumulo e proposte di correzione. Il commit del batch è un'operazione atomica. Il riquadro a destra riporta fase, campione, revisione, formula, operandi e risultato effettivi.
2. Segui gli archi evidenziati nello schema, con frecce in direzione forward o backward. Seleziona un arco o un neurone, oppure usa «Ispeziona elemento attivo». Puoi passare da pesi a gradienti del campione o variazioni del batch e consultare l'alternativa tabellare. Lo spessore ha saturazione fissa a valore assoluto 3.
3. Metti in pausa e usa la Time Machine. Il cursore temporale si sposta con il mouse o la tastiera. Con i pulsanti Operazione precedente/successiva procedi un punto per volta. Con «Vai a» cerca per indice di operazione, campione completato, aggiornamento batch o epoca completata nell'intervallo disponibile.
4. In STORICO i valori mostrati appartengono al punto scelto. Costruisci e Propagazione conservano la rete LIVE. «Torna al presente» recupera lo stato più avanzato della sessione.
5. «Riprendi da qui» richiede conferma, rende corrente il punto storico, elimina le operazioni successive e incrementa il numero della diramazione. Puoi quindi proseguire anche da metà fase o da prima di un commit. Seed, ordine e cache sono ricostruiti deterministicamente.
6. Il budget della Time Machine è configurabile prima di preparare la sessione (4–64 MiB, default 64). Gli indici del riepilogo indicano l'intervallo conservato e la memoria stimata. Quando il budget si riempie, i segmenti più vecchi vengono rimossi mantenendo il checkpoint iniziale del segmento disponibile. Reset e chiusura terminano la storia della sessione. La storia rimane in memoria per la durata della sessione.

Per una prova semplice con AND, scegli batch 1 e shuffle disattivato. Avanza fino a UPDATE, osserva il bias proposto, completa il commit, torna indietro di un'operazione e confronta i valori. Torna al presente oppure conferma la ripresa da prima dell'aggiornamento. Il successivo commit riproduce gli stessi parametri.

## Dataset

Apri la sezione **Dataset**. La compatibilità in alto indica le dimensioni necessarie della rete e l'attivazione di uscita. Il dataset attivo è condiviso con Addestra.

1. In «Preset didattici» scegli AND, OR, XOR, NOT, punti separabili, cerchi, spirali, regressione lineare/non lineare, dati rumorosi/sbilanciati o cifre sintetiche 5×7. Per i preset generati scegli seed e numero di campioni. Gli esempi sintetici partono da una suddivisione 70/15/15. Le tabelle logiche minuscole utilizzano tutte le righe per il training.
2. In alternativa crea un dataset vuoto con nome, tipo di problema, numero di feature e target. Nella scheda Tabella aggiungi/elimina righe, rinomina e aggiungi/elimina colonne, modifica le celle e conferma con Invio o cambio campo. Per classificazione multiclasse la classe selezionata determina atomicamente il target one-hot. Usa Copia tabella per gli appunti o incolla un blocco di celle tabulate a partire dalla cella scelta. La tabella è paginata e filtrabile per partizione.
3. Per classificazione con due feature apri «Punti 2D». Seleziona la classe dei nuovi punti e clicca sullo sfondo per crearli. Seleziona e trascina un punto per modificarne le coordinate; cambia classe o elimina il campione. Per regressione con una feature e un target, il grafico mostra coppie x/y. «Annulla modifica» ripristina le modifiche grafiche recenti. Le forme indicano la partizione e i colori/etichette indicano la classe. La tabella consente le stesse modifiche numeriche da tastiera.
4. Il preset Cifre sintetiche permette di modificare 35 pixel in una griglia 5×7, aggiungere una cifra, scegliere la classe tra 0 e 9 e caricare il template sintetico. Le perturbazioni sono generate deterministicamente. I campioni sono sintetici.
5. In «Importa» seleziona un file locale CSV/TSV o JSON (massimo 10 MiB), oppure incolla il contenuto. Per CSV scegli delimitatore e separatore decimale, visualizza l'anteprima, associa le colonne a Feature, Target o Ignora e scegli il tipo di problema. Premi «Importa dataset» per applicare la sostituzione. Righe malformate, valori non finiti, target incoerenti e JSON di schema incompatibile vengono rifiutati prima di applicare il nuovo dataset. «Esporta JSON» scarica un documento versionato reimportabile con valori originali, ID, partizioni, metadata e opzione di normalizzazione. Il limite di 10 MiB vale anche per l'export reimportabile.
6. In «Suddivisione» configura le percentuali validation/test e il seed; il training riceve la quota restante. Per classificazione la stratificazione distribuisce le classi proporzionalmente quando possibile. Ogni riga appartiene a una sola partizione. Puoi cambiare manualmente le partizioni nella tabella per i dataset ordinari.
7. Con «Standardizza ingressi (z-score)» vengono calcolate media e deviazione delle feature sui soli campioni train. Validation, test e inferenza riusano le stesse statistiche congelate quando prepari la sessione. Le feature costanti usano divisore 1. La tabella Dataset conserva gli ingressi originali e Addestra mostra gli ingressi effettivi usati dal Worker.
8. Apri Costruisci per adeguare la rete e Addestra per avviare SGD. Durante una sessione i dati e la rete sono consultabili. Chiudi la sessione per modificare l'editor. Una sessione usa il dataset, le partizioni e le statistiche congelate, così la Time Machine può riprodurre le operazioni.

Per interrogare la rete dopo il training apri **Interroga** (oppure Propagazione per lo schema dettagliato) e inserisci i valori nelle unità originali. Se era attiva la standardizzazione, la vista mostra gli ingressi normalizzati con le statistiche della sessione associata ai parametri condivisi. La rete conserva tale trasformazione anche dopo la chiusura della sessione. La modifica della struttura degli ingressi invalida la trasformazione incompatibile.

## Analizza e interroga

In Analizza consulta le metriche per epoca, la distribuzione dei parametri e lo storico del parametro selezionato ai checkpoint della Time Machine. Scegli una partizione e valuta su richiesta loss, accuracy o MAE/MSE, matrice di confusione e metriche per classe. La griglia di decisione 2D supporta risoluzioni 20–200; la curva di regressione è disponibile con una feature e un target.

In Interroga inserisci gli ingressi numerici oppure carica una riga di dataset, scegli il confronto con target e premi Calcola previsione. L'uscita, la classe e la traccia derivano dal core e dalla revisione indicata. La normalizzazione congelata è riutilizzata automaticamente.

## Esperimenti, progetti e laboratorio avanzato

- Esperimenti E01–E12: schede con ipotesi, configurazione riproducibile, passi, domande e criteri di successo. Esporta la relazione Markdown.
- Progetto: esporta e recupera rete, dati, parametri, split e configurazione in JSON v1, con anteprima e conferma. La nuova sessione parte dai parametri confermati. Autosave locale opzionale in IndexedDB. Esporta dataset CSV; le metriche CSV sono in Analizza.
- Avanzato: confronto di due sessioni A/B con budget comune, modifica manuale dei parametri e registro, ablazione di neuroni nascosti temporanea o applicata al training, challenge quantitativo XOR e inspector del codice reale.
- Guida: orientamento nell'applicazione, collegamenti agli ambienti, formule, glossario e riferimenti. Vedi anche la [guida didattica](docs/GUIDA.md).
- Tutorial guidato: costruzione di una rete 2→1, caricamento della tabella AND, addestramento e verifica delle quattro previsioni con ingressi manuali.

## Microscopio del neurone

L'esempio iniziale contiene due ingressi, x₁ = 1 e x₂ = 0,5, i pesi w₁ = 0,8 e w₂ = −0,4 e il bias b = 0,1. Con sigmoid, la pre-attivazione z è 0,7 e l'uscita è circa 0,6681877722 (fixture T01).

1. Modificare ingressi, pesi e bias nei campi numerici oppure con i cursori. I cursori coprono l'intervallo da −3 a 3, mentre i campi numerici accettano qualsiasi valore finito.
2. Osservare i prodotti xᵢ · wᵢ nella tabella e nello schema, la loro somma e la pre-attivazione z = Σ + b.
3. Selezionare identità, sigmoid, tanh, ReLU o step. Il grafico mostra f(z) e l'ispettore riporta l'uscita e la derivata del motore. Step usa la soglia inclusiva z ≥ 0 ed è disponibile per inferenza manuale.
4. Variare i decimali visualizzati per confrontare i risultati. La precisione interna rimane Float64. Il grafico rappresenta la finestra −6 ≤ z ≤ 6 e indica quando z esce da questo intervallo.
5. In caso di campo non valido o overflow, leggere l'errore e correggere il valore. Il microscopio conserva l'ultima configurazione valida. Il pulsante «Ripristina esempio» riporta i parametri e l'attivazione alla fixture iniziale.

Tutti i campi e cursori sono azionabili da tastiera. La tabella e le formule testuali offrono un'alternativa allo schema SVG. Su schermi stretti i pannelli del microscopio si dispongono verticalmente e lo schema è scorribile. Il tema iniziale è scuro, con testo chiaro. È disponibile anche un tema chiaro selezionabile.

Le icone informative «i» accanto ai titoli e ai controlli spiegano a cosa servono le varie parti del laboratorio. Passare il mouse sull'icona, raggiungerla con Tab oppure toccarla per leggere la spiegazione. Esc o un tocco all'esterno chiude il riquadro.

## Verifiche

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npx playwright install chromium firefox
npm run test:e2e
npm audit
# Benchmark del Worker (dopo la build e con i browser installati)
node tests/benchmarks/training.mjs
node tests/benchmarks/dataset-ui.mjs
```

Su Linux, se mancano le librerie di sistema richieste dai browser, usare `npx playwright install --with-deps chromium firefox`.

## Build statica

```bash
npm run build
npm run preview
```

La build è in `dist/`. Per il sottopercorso del repository usare `npm run build:subpath`, che genera `dist-subpath/` con base `/neurallab/`. La base è configurabile tramite l'opzione Vite `--base`.

## Documentazione

- [Specifica tecnica](NEURALLAB_SPEC.md)
- [Architettura e roadmap](docs/ARCHITECTURE.md)
- [Decisioni architetturali](docs/adr/README.md)
- [Piano dei test](docs/TEST_PLAN.md)
- [Report M0](docs/milestones/M0.md)
- [Report M1](docs/milestones/M1.md)
- [Report M2](docs/milestones/M2.md)
- [Report M3](docs/milestones/M3.md)
- [Report M4](docs/milestones/M4.md)
- [Report M5](docs/milestones/M5.md)
- [Report M6](docs/milestones/M6.md)
- [Report M7](docs/milestones/M7.md)
- [Report M8](docs/milestones/M8.md)
- [Report M9](docs/milestones/M9.md)
- [Report M10](docs/milestones/M10.md)
- [Guida didattica](docs/GUIDA.md)
- [NeuralLab Tutor](docs/TUTOR.md)
- [Preparazione pubblicazione](docs/PUBBLICAZIONE.md)
- [Changelog](CHANGELOG.md)

## Crediti e licenza

Copyright © 2026 Stefano Leone Monni. Distribuito con licenza [MIT](LICENSE).

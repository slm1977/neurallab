# NeuralLab

Laboratorio web interattivo per comprendere, costruire e addestrare reti neurali al liceo scientifico. Build. Train. Understand.

Le milestone M0, M1 e M2 sono state accettate. La milestone M3 introduce la propagazione multistrato e la traccia delle operazioni sulla rete costruita nell'editor.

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

Nei display piccoli i pannelli Topologia, Rete e Inspector sono disponibili a schede. «Microscopio» apre l'esempio manuale indipendente di M1. «Propagazione» usa la rete costruita nell'editor. I tre ambienti mantengono lo stato di lavoro durante il cambio vista.

## Propagazione in avanti

1. Costruire e configurare la rete, quindi aprire «Propagazione». Inserire un valore finito per ciascun neurone di ingresso.
2. Premere «Calcola forward». Il core calcola tutti i layer nell'ordine stabilito, conservando pre-attivazioni, uscite e operazioni realmente eseguite.
3. Nello schema, selezionare un neurone per esaminarne gli ingressi, i prodotti, la somma, il bias e l'attivazione, oppure selezionare un arco per vederne il contributo. Scegliere pesi o prodotti per le etichette degli archi. Il colore e lo spessore continuano a rappresentare i pesi.
4. Consultare la traccia in ordine logico, filtrarla per layer e selezionare una riga per ritrovare l'elemento corrispondente nell'inspector.
5. Selezionare softmax nel layer di uscita per osservare la normalizzazione con sottrazione del logit massimo. Le uscite sono valori tra 0 e 1 la cui somma è circa 1.
6. Dopo aver modificato parametri, topologia o ingressi, ripetere il forward. In caso di modifica o di errore, la vista identifica chiaramente il risultato dell'ultimo calcolo valido.

Un esempio riproducibile con calcoli semplici si ottiene costruendo una rete 2 → 3 → 1, con ReLU nel layer nascosto e identità in uscita, inizializzando uniformemente tutti i pesi con minimo e massimo uguali a 1. I bias sono zero. Con ingressi 1 e 2 i tre neuroni nascosti producono ciascuno 3 e l'uscita è 9. È possibile seguire i 26 passaggi nella traccia.

Il forward è un'inferenza deterministica e conserva i parametri. L'esecuzione dell'addestramento e i controlli temporali del debugger saranno introdotti nelle milestone successive.

## Microscopio del neurone

L'esempio iniziale contiene due ingressi, x₁ = 1 e x₂ = 0,5, i pesi w₁ = 0,8 e w₂ = −0,4 e il bias b = 0,1. Con sigmoid, la pre-attivazione z è 0,7 e l'uscita è circa 0,6681877722 (fixture T01).

1. Modificare ingressi, pesi e bias nei campi numerici oppure con i cursori. I cursori coprono l'intervallo da −3 a 3, mentre i campi numerici accettano qualsiasi valore finito.
2. Osservare i prodotti xᵢ · wᵢ nella tabella e nello schema, la loro somma e la pre-attivazione z = Σ + b.
3. Selezionare identità, sigmoid, tanh, ReLU o step. Il grafico mostra f(z) e l'ispettore riporta l'uscita e la derivata del motore. Step usa la soglia inclusiva z ≥ 0 ed è disponibile per inferenza manuale.
4. Variare i decimali visualizzati per confrontare i risultati. La precisione interna rimane Float64. Il grafico rappresenta la finestra −6 ≤ z ≤ 6 e indica quando z esce da questo intervallo.
5. In caso di campo non valido o overflow, leggere l'errore e correggere il valore. Il microscopio conserva l'ultima configurazione valida. Il pulsante «Ripristina esempio» riporta i parametri e l'attivazione alla fixture iniziale.

Tutti i campi e cursori sono azionabili da tastiera. La tabella e le formule testuali offrono un'alternativa allo schema SVG. Su schermi stretti i pannelli del microscopio si dispongono verticalmente e lo schema è scorribile. Il tema globale è scuro, con testo chiaro.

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
- [Changelog](CHANGELOG.md)

Licenza [MIT](LICENSE).

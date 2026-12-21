# Architettura e roadmap

La [specifica tecnica](../NEURALLAB_SPEC.md) stabilisce requisiti e criteri di accettazione. Gli [ADR](adr/README.md) fissano le decisioni approvate in M0.

## Struttura dei sorgenti

| Percorso | Responsabilità | Prima milestone pertinente |
|---|---|---|
| `src/core/` | Rappresentazione numerica, forward, loss, gradienti, SGD e RNG | M1 |
| `src/training/` | Transazioni batch, macchina a stati, eventi, replay e timeline | M4 |
| `src/worker/` | Worker e protocollo tipizzato delle sessioni | M4 |
| `src/datasets/` | Fixture interne, validazione, preset, import, split e normalizzazione | M4, M6 |
| `src/analysis/` | Valutazione immutabile, serie storiche e griglia di predizione | M7 |
| `src/project/` | Schemi, import/export, autosave, configurazioni ed esperimenti | M8 |
| `src/ui/advanced/` | Confronto A/B, manual training, ablazione, challenge e sorgenti | M9 |
| `src/ui/` | Componenti, viste, visualizzazione SVG, inspector e grafici | M0 |
| `src/state/` | Stato di progetto, selettori e orchestrazione della UI | M2 |
| `src/i18n/` | Cataloghi di testi e glossario | M0 |
| `src/tests/` | Fixture e test d'integrazione | M0 |
| `tests/e2e/` | Verifiche nel browser della build statica | M0 |

M0 ha introdotto le cartelle necessarie alla demo e ai test. M1 popola `src/core/` con il neurone scalare e le attivazioni, ed estende `src/ui/neuron/` con il microscopio manuale. M2 aggiunge lo schema e le operazioni pure sulla rete in `src/core/network.ts`, il generatore in `src/core/rng.ts`, i selettori in `src/state/networkEditor.ts` e l'editor in `src/ui/network/`. M3 aggiunge il forward multistrato in `src/core/forward.ts`, i selettori dei risultati in `src/state/forwardExplorer.ts` e la vista di esplorazione in `src/ui/forward/`. M4 aggiunge `src/core/trainingMath.ts`, `src/training/session.ts`, le fixture in `src/datasets/`, il protocollo e il Worker in `src/worker/`, `src/state/useTraining.ts` e la vista `src/ui/training/`. M5 estende il motore con `src/training/events.ts`, `src/training/timeline.ts`, il debugger e la Time Machine in `src/ui/training/`. M6 estende `src/datasets/` con un modello editabile, i preset, import/export, split e normalizzazione e aggiunge `src/ui/dataset/`. M7–M10 aggiungono analisi, progetto, funzionalità avanzate e guida, mantenendo il core comune.

### Core del singolo neurone (M1)

`forwardNeuron` in `src/core/neuron.ts` accetta un vettore degli ingressi, una riga di W, il bias e l'identificatore di attivazione. I vettori sono Float64Array con lunghezza da 1 a 64. La somma percorre gli ingressi in ordine crescente, produce una traccia con prodotti, somma, z, uscita e derivata e conserva gli input. Ogni prodotto, addizione e risultato viene controllato per finitezza. Gli errori tipizzati in `src/core/errors.ts` identificano fase e indice interessato.

`evaluateActivation` in `src/core/activations.ts` calcola valore e derivata scalari. Sigmoid e tanh usano esponenziali di argomenti non positivi per la derivata stabile. Step assume valore 1 in z = 0 e restituisce derivata per SGD assente. I grafici SVG campionano la medesima funzione del core.

Nella vista manuale, `manualNeuron.ts` distingue le bozze dei campi dalla configurazione valida con la relativa traccia. Ogni modifica viene valutata prima di sostituire la configurazione. Il microscopio visualizza i dati del core e applica il numero di decimali esclusivamente in presentazione.

Il tema globale è scuro per scelta del committente. I colori sono definiti come proprietà CSS condivise, così le viste successive adotteranno la stessa palette.

Il componente `InfoTip` offre spiegazioni contestuali accanto ai titoli e alle etichette con testi conservati nel catalogo italiano. Le nuove viste lo riutilizzano per illustrare il significato didattico dei controlli, con accesso da mouse, tastiera e touch e chiusura mediante Esc.

### Schema ed editor della rete (M2)

`NetworkSpec` versione 1 identifica la rete, gli strati ordinati, i neuroni, le maschere in ingresso e la configurazione di inizializzazione. Un contatore monotono genera ID di layer e neuroni. Un arco è identificato univocamente dalla coppia ordinata di ID dei suoi estremi consecutivi. I riferimenti rimangono stabili per gli elementi compatibili quando si ridimensiona o modifica la topologia. Il layer di ingresso ha attivazione nulla e una maschera vuota. Ogni altro layer ha una riga di W per neurone, bias per riga e maschera con la stessa forma di W.

Il core valida 2–10 layer complessivi, dimensioni intere da 1 a 64, massimo 20.000 parametri, attivazioni scalari valide, ID, forme, maschere e finitezza. Lo schema accetta solo connessioni tra layer consecutivi. I pesi delle connessioni disattivate rimangono memorizzati. `forwardNeuron` accetta una maschera opzionale, con prodotti nulli per gli archi disattivati.

Le operazioni di modifica restituiscono una nuova rete, con copie dei dati interessati. Per una modifica strutturale l'editor costruisce una proposta validata e chiede conferma. La scelta di conservazione mantiene bias per ID del neurone e pesi e maschere per ID dell'arco compatibile. Le nuove connessioni sono attive e inizializzate secondo la configurazione corrente. La reinizializzazione strutturale rigenera pesi e bias e ripristina le connessioni attive. L'inizializzazione esplicita a topologia invariata conserva le maschere. I parametri nuovi in modalità manuale partono da zero.

Mulberry32 `mulberry32-v1` usa uno stato uint32 esplicito, implementato in `nextRandom`. L'inizializzazione attraversa le matrici in ordine layer, riga, colonna e usa lo stream del seed configurato. Uniforme, Xavier e He applicano i limiti del capitolo 4.4. I bias iniziali sono zero.

L'editor e il microscopio M1 sono ambienti distinti con stato conservato al cambio vista. Lo schema SVG e la tabella usano gli stessi identificatori e gli stessi valori; il filtro e la precisione visuale appartengono alla presentazione. Su schermi stretti i tre pannelli dell'editor diventano schede raggiungibili da tastiera. Il tooltip didattico riutilizzabile accompagna titoli e controlli significativi anche nelle viste M2.

### Forward multistrato e trace (M3)

`forwardNetwork` valida la rete e la forma/finitezza del vettore di input, copia il vettore e percorre i layer in ordine. Per ogni riga di W richiama `preactivateNeuron`, la stessa routine usata da `forwardNeuron` nel microscopio. Le somme sono accumulate in ordine crescente, con prodotto nullo per la maschera disattivata. Il risultato contiene l'input, una cache per ogni layer con z, a e derivate scalari disponibili, e una copia del vettore di output. La cache sarà consumabile dalle prossime milestone di training.

L'output può usare softmax come attivazione vettoriale. Il core calcola dapprima tutti i logits del layer, quindi il massimo, gli esponenziali dei logits traslati e la loro somma, infine le probabilità normalizzate. Massimo e normalizzatore sono conservati nella cache. La derivata scalare della softmax e quella di step sono assenti.

Il metodo può eseguire il forward senza generare eventi. Con trace attiva, `ForwardTraceEvent` registra ogni prodotto, somma progressiva, bias e attivazione, nonché massimo, esponenziali, somme progressive e normalizzazioni della softmax. Ogni evento ha indice logico, ID, fase FORWARD, operazione, riferimenti al layer e se applicabili al neurone/arco, operandi, risultato, formula, unità e identificatori del campione e della revisione dei parametri. Le somme tracciate sono i risultati delle addizioni eseguite effettivamente. Un errore di calcolo riporta layer, neurone e arco quando pertinente.

In M3 lo stato della rete e la sua revisione risiedono in `App` e sono condivisi fra Costruisci e Propagazione. Ogni modifica confermata dell'editor incrementa la revisione. La vista del forward conserva lo snapshot della rete e il risultato dell'ultima esecuzione valida. Se il docente o lo studente modifica la rete o gli ingressi, una segnalazione esplicita distingue lo snapshot storico dalla configurazione da ricalcolare. Il microscopio M1 rimane un esempio manuale autonomo.

Schema SVG e tabella dell'editor sono riutilizzati nella vista Propagazione con valori dei neuroni, etichette dei prodotti e dettagli della traccia. La precisione visuale condivisa nella vista agisce sulla sola formattazione. La traccia è paginata e filtrabile per layer preservando gli indici logici. Il motore del forward rimane indipendente dalla UI, dalla selezione degli elementi e dalla presentazione.

### Addestramento supervisionato (M4)

`calculateLoss` riutilizza la cache del forward e produce i termini della loss e il delta di output. La BCE utilizza una softplus stabile da logits, la CE usa il massimo e il normalizzatore di softmax già calcolati. MSE e BCE sono mediate sul numero di output. Softmax + CE usa il delta fuso. La compatibilità fra attivazioni, loss e target è validata prima di addestrare. Step è ammessa solo per inferenza.

`backpropagate` percorre i layer a ritroso con le maschere e le derivate scalari conservate nella cache. Il bias riceve il delta, i pesi ricevono il prodotto tra delta e attivazione precedente; i gradienti masked sono zero. `accumulateGradients` calcola la media progressiva dividendo ciascun contributo per la dimensione effettiva del batch. `proposeUpdate` costruisce e valida una copia dei parametri. Le connessioni disattivate mantengono esattamente il peso. Il commit del batch sostituisce la rete in un solo passaggio dopo le verifiche di finitezza.

`TrainingSession` mantiene uno snapshot iniziale, cache del campione, fase, ordine Fisher–Yates, RNG, contatori, accumulatore e proposta. `advance` attraversa READY, FORWARD, LOSS, BACKWARD, ACCUMULATE e UPDATE; l'ultima fase è l'unico punto di commit. Il Worker può conservare lo stato a ogni confine di fase. Le modalità rapida e tracciata invocano la stessa funzione. Al termine di un'epoca, le metriche sono calcolate sulla rete candidata con tutti gli esempi di training prima di confermare l'ultimo update; per regressione sono riportati MAE e MSE, per classificazione accuracy con soglia 0,5 o argmax. Lo shuffle usa uno stream inizializzato dal seed della sessione, separato da quello di inizializzazione dei pesi.

Il modulo Worker accetta `init`, `start`, `pause`, `stop`, `step`, `reset` e risponde con `snapshot` o `error`. Ogni risposta usa identificativi di sessione, richiesta, revisione crescente e indicatore di conferma. `useTraining` accetta solo risposte relative all'ultima richiesta e sessione con revisione successiva. Il main thread invia un comando alla volta fino alla conferma; il loop Worker cede il controllo dopo chunk di circa 8 ms (o dopo il completamento della fase corrente), con snapshot rapidi ogni circa 75 ms e snapshot finali a richiesta. I messaggi usano structured clone, preservando i buffer autorevoli. La M5 estende il protocollo con seek, ritorno LIVE e ripresa confermata. Le modifiche dei parametri continuano a richiedere la chiusura esplicita della sessione attiva.

`App` condivide con Costruisci e Propagazione i parametri dell'ultimo update ricevuto, incrementando la revisione di progetto; l'editor rimane consultabile e i controlli di modifica sono bloccati fino alla chiusura della sessione. Reset applica i parametri iniziali; chiusura conserva l'ultimo commit e richiede conferma per scartare un batch incompleto. La vista Addestra mostra la prossima fase, il campione, la proposta e le metriche con la revisione di riferimento. Le schede mobili mantengono le stesse selezioni e cache. La configurazione M4 è limitata alle fixture interne, con tutte le righe nel training set.

### Debugger e Time Machine (M5)

Il forward espone un observer opzionale mantenendo la trace M3. Loss/backward/accumulo/proposta SGD producono operandi e risultati nei punti in cui li calcolano. `TrainingSession` prepara una fase in un piano privato con `PhaseRecorder` e una futura cache. Il micro-step consuma un solo evento numerato, mantenendo il cursore del piano. Le cache della fase sono pubblicate quando il piano è consumato; il commit resta un unico evento atomico. Il percorso rapido conserva solo conteggio e ultimo evento della fase, senza allocare la lista completa. Entrambi chiamano le stesse funzioni, con identico ordine logico, e possono alternarsi anche a fase parzialmente consumata. I metadati del commit riportano il completamento di epoca e sessione.

`TrainingTimeline` conserva segmenti contigui di indici logici. Un checkpoint include rete, cache numerica del campione, proposta, accumulatore, RNG/ordine, metriche, fase e contatori. Configurazione e dataset immutabili appartengono alla sessione e sono riutilizzati per il replay. Il segmento conserva un intervallo di operazioni e gli indici dei campioni, dei batch e delle epoche completati. Il log è compatto: le operazioni vengono ricostruite dal checkpoint, mentre start, pause e step regolano la schedulazione senza cambiare l'ordine matematico. Reset e ripresa modificano esplicitamente la diramazione, con il punto di origine conservato nei metadati. I checkpoint sono verificati con un'impronta deterministica FNV-1a eseguita sul grafo dei valori e con test di equivalenza numerica.

La storia parte dal checkpoint zero, ne aggiunge uno ogni 20 update, con intervallo ridotto per batch grandi o per mantenere spazio sufficiente al segmento. Il budget predefinito è 64 MiB, selezionabile tra 4, 8, 16, 32 e 64 MiB prima dell'inizializzazione. Il conteggio conservativo include buffer, valori, metadati e indici dei segmenti. Quando supera il limite si rimuove il segmento più vecchio per intero. I piani di fase, il presente e le copie di replay sono memoria di lavoro, esterna alla storia contabilizzata.

Seek valida l'intervallo e l'impronta del checkpoint precedente più vicino, crea una sessione di replay e avanza per fasi fino all'indice esatto. Se una fase è parziale, ricostruisce anche il piano e il cursore. Il Worker cede il controllo tra chunk di circa 8 ms; la richiesta è confermata al termine del replay. La consultazione storica è separata dal presente. Ritorno LIVE elimina la copia storica. Ripresa confermata sostituisce il presente con la copia storica, tronca gli indici e i checkpoint futuri e incrementa la diramazione. Reset ricrea il checkpoint zero. La UI aggiorna la rete condivisa soltanto dagli snapshot LIVE e filtra sessione, richiesta e revisione obsolete.

La vista Addestra riusa NetworkCanvas con evidenziazione direzionale, selezione e tabella alternativa. Pesi attuali, gradienti del campione e variazioni del batch usano una scala fissa con saturazione a 3. L'operazione corrente mostra formula e operandi effettivi, mentre le cache e metriche sono riferite alle rispettive fasi e revisioni. La Time Machine offre navigazione fine, ricerca delle frontiere, stato LIVE/STORICO, avviso e intervallo disponibile. Il budget è configurabile prima della sessione e la ripresa dal passato richiede conferma. La storia rimane in memoria in M5.

### Dataset e trasformazioni (M6)

`LabDataset` in `src/datasets/types.ts` è il dataset canonico editabile di `App`. Contiene ID, versione schema, revisione, nome, task, nomi delle colonne, righe con vettori Float64Array, ID stabili e una partizione per riga. `editDataset` costruisce una nuova revisione solo dopo validazione completa. Le funzioni pure gestiscono modifiche di celle, righe, colonne e incolla rettangolare atomico. Il task prevede target numerici per regressione, binari 0/1 e one-hot per multiclasse. L'editor delle classi agisce sull'intero vettore target. Le forme sono controllate rispetto ai limiti di 64 feature, 64 target e 10.000 righe. Le tabelle logiche con fino a quattro righe mantengono tutto il training.

`presets.ts` genera dati sintetici con Mulberry32 e usa uno stream di split separato da quello di generazione. Include porte logiche, punti separabili, cerchi, spirali, regressioni, dati rumorosi e sbilanciati, cifre con template 5×7 e perturbazioni. `splitDataset` calcola quote globali con arrotondamento a resti maggiori e mantiene almeno un campione di training. Per la classificazione distribuisce le quote tra gruppi di target, con correzione deterministica dei resti. La funzione assegna ogni ID esattamente a una partizione e conserva l'ordine originale nella tabella.

`importExport.ts` contiene il parser CSV/TSV a stati (quoting, escape, newline tra virgolette, delimitatore esplicito) e la mappatura tipizzata feature/target/ignore. I valori sono convertiti con parsing decimale rigoroso. Il JSON `kind: neurallab-dataset`, `schemaVersion: 1` rappresenta i vettori come array numerici e conserva tutte le informazioni necessarie per ricostruire il dataset grezzo. Limita la dimensione a 10 MiB e valida dimensioni e tipi prima di allocare i vettori. La UI presenta un'anteprima prima della sostituzione. Il TSV per gli appunti neutralizza i prefissi di formula delle intestazioni.

`fitNormalization` calcola media e deviazione standard di popolazione sui soli train, con aritmetica scalata per gestire valori finiti estremi. La trasformazione z-score riusa gli stessi parametri su tutte le partizioni, con divisore 1 per feature costanti. `prepareTrainingDataset` produce uno snapshot indipendente con partizioni numeriche normalizzate e statistiche congelate. Il Worker valida forme e ID sulle partizioni disgiunte, mescola e accumula gradienti sui soli train, calcola validation a fine epoca senza mutare RNG o gradienti e conserva test per valutazione successiva. Un errore di valutazione validation viene esposto nelle metriche e preserva il percorso SGD. La Time Machine usa lo stesso snapshot per tutti i replay.

`App` conserva il dataset attivo e la trasformazione associata all'ultima sessione preparata con esito positivo. La vista Propagazione applica tale trasformazione agli ingressi originali, visualizzando quelli normalizzati effettivamente ricevuti dalla rete. Il cambio di struttura degli ingressi elimina la trasformazione incompatibile. Durante una sessione sono bloccate le modifiche al dataset e alla rete; chiusura o reset seguono il protocollo precedente. Le modifiche grafiche mantengono una pila di undo locale limitata a 20 stati precedenti. L'interfaccia è paginata, con schede per origine, tabella, punti, pixel, importazione e split. Per mantenere reattiva la UI con 1.000 campioni, i pannelli nascosti conservano lo stato locale senza ridisegnarsi a ogni snapshot del Worker e ricevono il presente aggiornato al passaggio di vista. Gli snapshot rapidi sono limitati a circa 10 Hz, mentre il micro-step pubblica ogni evento.

## Flusso di esecuzione previsto

```mermaid
flowchart TD
    UI["UI / inspector / grafici"] --> State["Stato di progetto e orchestrazione"]
    State <-->|"Comandi e snapshot revisionati"| Worker["Web Worker"]
    Worker --> Training["Sessione, debugger e timeline"]
    Training --> Core["Core matematico"]
    Datasets["Dataset validati"] --> Worker
    State --> Persistence["Import/export e IndexedDB"]
    Experiments["Esperimenti"] --> State
```

Le funzioni del core accettano input espliciti e producono risultati numerici e tracce opzionali. Nelle milestone iniziali potranno essere invocate direttamente dalla UI per inferenza manuale. Dalla M4 il worker orchestra lo stato autorevole del training. Le viste consumano snapshot, anche quando si naviga nel passato.

La validazione delle forme e dei limiti precede le allocazioni. I valori UI sono formattati a partire dalla precisione numerica del core. Le configurazioni dei progetti e il protocollo delle sessioni includono le versioni necessarie alla riproducibilità.

## Invarianti delle sessioni

- Un update usa i gradienti di tutti i campioni del batch calcolati sui medesimi parametri pre-update.
- La media del batch usa il numero effettivo di campioni. Ogni commit è atomico e l'epoca termina dopo l'intero training set.
- Errori numerici arrestano la sessione conservando l'ultimo stato valido.
- Gli snapshot sono copie indipendenti. Le revisioni e gli identificatori di sessione impediscono l'applicazione di risposte obsolete.
- I checkpoint e il log deterministico conservano le informazioni necessarie al ripristino nel budget disponibile.

## Decisioni didattiche e di prodotto

- Limiti iniziali approvati: 8 layer nascosti, 64 neuroni per layer, 20.000 parametri, 10.000 righe, file da 10 MiB. Validazione prima dell'allocazione e calibrazione mediante benchmark.
- Canvas e inspector desktop con pannelli a schede su schermi piccoli, SVG zoomabile e alternative tabellari accessibili.
- Preset del capitolo 8 e percorso E01–E12. I test su tabelle logiche valutano tutte le righe con configurazioni deterministiche.
- Challenge con criteri quantitativi riproducibili e riflessione dello studente. Le configurazioni deterministiche di AND, OR e XOR verificate in M4 usano Xavier seed 42, BCE, η = 0,5, batch 4, shuffle seed 42 e 4.000 epoche (tanh nascosta per XOR 2→3→1). Il challenge completo appartiene a M9.
- Il motore, la persistenza e l'accessibilità seguono rispettivamente i capitoli 4, 12 e 13.

## Rischi e verifiche

| Rischio | Misura progettuale | Verifica prevista |
|---|---|---|
| Gradienti errati o perdita di stabilità | Unico core, combinazioni loss/output validate, controlli di finitezza | T01–T08 |
| Divergenza fra modalità rapida e didattica | Medesimo ordine di operazioni e commit | T09 |
| Concorrenza fra worker e UI | Protocollo revisionato, mutazioni serializzate e pause atomiche | T10, T14, T21 |
| Replay divergente e uso eccessivo di memoria | Stati RNG, checkpoint, log e segmenti coerenti | T11–T13 |
| Perdita dati o import incoerente | Validazione e anteprima prima della sostituzione, schema versionato | T15–T17 |
| Metriche fuorvianti | Split dichiarati, inferenza su snapshot e fixture manuali | T18, T19 |
| Prestazioni e accessibilità | Limiti calibrati, snapshot a frequenza limitata, controlli tastiera e alternative tabellari | T22, T24 |
| Asset errati in hosting statico | Base configurabile e test su due percorsi | T23 |

## Roadmap e gate

| ID | Deliverable | Gate |
|---|---|---|
| M0 | Analisi, ADR, struttura, piano test, demo di avvio | Decisioni approvate e verifiche della configurazione |
| M1 | Core del neurone, attivazioni, microscopio e tracciamento del singolo neurone | T01, fixture manuali, errori numerici e accessibilità iniziale |
| M2 | Editor di rete, schema, topologia, pesi, maschere, SVG e tabella | Topologie valide, modifiche coerenti e azioni accessibili |
| M3 | Forward multistrato e trace | Fixture multistrato, softmax stabile, tracce coerenti |
| M4 | Loss, backprop, SGD, RNG e worker con fixture dataset interne | Gradient check, AND/OR/XOR, commit atomici, pausa, reset e protocollo |
| M5 | Debugger e Time Machine in memoria | Parità modalità, seek e ripresa, budget e riproducibilità |
| M6 | Dataset editor, CSV/JSON, preset, split | Validazione, riproducibilità e assenza di leakage |
| M7 | Metriche, grafici, confini 2D e inferenza | Fixture metriche e inferenza immutabile |
| M8 | Esperimenti E01–E11, persistenza e guida base | Fruibilità, roundtrip e ripresa dichiarata |
| M9 | Comparison, ablation, challenge, code inspector ed E12 | Isolamento, ripristino esatto e criteri verificabili |
| M10 | Guida completa, tutor e distribuzione | Audit, benchmark, build statica completa e approvazione separata alla pubblicazione |

Ogni gate richiede demo, test, documentazione e report con esiti misurati. Il committente autorizza la milestone successiva dopo aver valutato il gate.

## Analisi, progetto e confronto (M7–M10)

L'analisi usa copie del modello/dataset e la normalizzazione associata alla rete. Le operazioni pesanti di valutazione e griglia avvengono in un Worker separato cancellabile. Le serie per epoca conservano al massimo 2.000 punti, con campionamento progressivo. Reset e cambio ramo troncano il futuro. La storia del parametro deriva dai checkpoint nel budget. SVG e Canvas nativi seguono il pattern delle viste precedenti e conservano le dipendenze.

Il formato progetto JSON v1 valida topologia, forme, tipi, intervalli, ID e dimensioni, poi ricostruisce i buffer. La sessione worker è separata dal documento (`resumable: false`). L'autosalvataggio IndexedDB usa transazioni atomiche e il recupero passa dalla stessa anteprima dell'import.

Il confronto crea due Worker con snapshot separati e configurazioni esplicite. Una maschera facoltativa degli ID di neuroni nascosti è indipendente dalle maschere delle connessioni e determina la maschera effettiva di forward, backprop e update. I valori dei parametri mascherati sono conservati. I sorgenti del Code Inspector sono importati come testo e caricati nel chunk Avanzato su richiesta.

La build statica mantiene tutte le risorse sulla stessa origine con CSP e tema scuro iniziale; un comando permette il tema chiaro. Il tutor è documentato separatamente. La pubblicazione è autorizzata separatamente.

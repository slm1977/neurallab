# Architettura e roadmap

La [specifica tecnica](../NEURALLAB_SPEC.md) stabilisce requisiti e criteri di accettazione. Gli [ADR](adr/README.md) fissano le decisioni approvate in M0.

## Struttura dei sorgenti

| Percorso | Responsabilità | Prima milestone pertinente |
|---|---|---|
| `src/core/` | Rappresentazione numerica, forward, loss, gradienti, SGD e RNG | M1 |
| `src/training/` | Transazioni batch, macchina a stati, eventi, replay e timeline | M4 |
| `src/worker/` | Worker e protocollo tipizzato delle sessioni | M4 |
| `src/datasets/` | Validazione, preset, import, split e normalizzazione | M6 |
| `src/persistence/` | Schemi, import/export, migrazioni e autosave | M8 |
| `src/experiments/` | Esperimenti e criteri di successo | M8 |
| `src/ui/` | Componenti, viste, visualizzazione SVG, inspector e grafici | M0 |
| `src/state/` | Stato di progetto, selettori e orchestrazione della UI | M2 |
| `src/i18n/` | Cataloghi di testi e glossario | M0 |
| `src/tests/` | Fixture e test d'integrazione | M0 |
| `tests/e2e/` | Verifiche nel browser della build statica | M0 |

M0 ha introdotto le cartelle necessarie alla demo e ai test. M1 popola `src/core/` con il neurone scalare e le attivazioni, ed estende `src/ui/neuron/` con il microscopio manuale. M2 aggiunge lo schema e le operazioni pure sulla rete in `src/core/network.ts`, il generatore in `src/core/rng.ts`, i selettori in `src/state/networkEditor.ts` e l'editor in `src/ui/network/`. M3 aggiunge il forward multistrato in `src/core/forward.ts`, i selettori dei risultati in `src/state/forwardExplorer.ts` e la vista di esplorazione in `src/ui/forward/`. Le altre cartelle saranno create con i relativi moduli.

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
- Challenge con criteri quantitativi riproducibili e riflessione dello studente. Le configurazioni specifiche di convergenza di AND, OR e XOR saranno fissate mediante test M4, con challenge completo in M9.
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

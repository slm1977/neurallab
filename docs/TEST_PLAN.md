# Piano dei test e accettazione

I criteri T01–T24 derivano dal [capitolo 15 della specifica](../NEURALLAB_SPEC.md#15-test-e-accettazione). La colonna milestone indica la prima applicazione e, quando necessario, le estensioni previste. Le verifiche M0 riguardano il bootstrap. Gli esiti delle milestone successive saranno riportati nei rispettivi report.

## Test numerici

| ID | Milestone | Verifica e criterio | Livello |
|---|---|---|---|
| T01 | M1 | Neurone fixture, z = 0,7 e sigmoid ≈ 0,6681877722, tolleranza 1e−9 | Unitario |
| T02 | M4 | MSE, delta, gradienti e un update conosciuti, tolleranza 1e−12 | Unitario |
| T03 | M4 | Differenze centrali ε = 1e−5 su MSE/BCE/CE, bias, batch e maschere, assoluto ≤1e−7 oppure relativo ≤1e−5 con denominatore della specifica | Unitario |
| T04 | M3, M4 | Softmax su logits grandi, somma 1 entro 1e−12, BCE su logits estremi finita | Unitario |
| T05 | M4 | Batch incompleto, media sulla dimensione reale, un commit e confine epoca corretto | Integrazione |
| T06 | M2, M4, M6 | Sequenze RNG, inizializzazione, shuffle e split deterministici, equivalenza entro 1e−12 nello stesso runtime | Unitario, integrazione |
| T07 | M4 | AND/OR 100% e XOR 2→3→1 100% sulle quattro righe, BCE XOR <0,1 entro 20.000 epoche, seed e learning rate verificati | Integrazione |
| T08 | M1–M4, M6, M8 | Forme, valori finiti, step durante SGD, loss/output e import invalidi, conservazione dell'ultimo stato valido | Unitario, integrazione |

Le fixture del core devono riportare input, valori attesi, tolleranza e criterio di confronto. T03 evita i punti di non derivabilità di ReLU e include accumulatori batch e percorsi mascherati. T07 misura l'apprendimento delle quattro righe per ciascuna porta logica. La valutazione della generalizzazione richiede gli split previsti dal capitolo 8.

## Test funzionali e di integrazione

| ID | Milestone | Verifica e criterio | Livello |
|---|---|---|---|
| T09 | M4–M5 | Rapido e micro-step producono parametri e contatori equivalenti dopo gli stessi batch | Integrazione |
| T10 | M4–M5 | Pausa e ripresa durante batch coerenti, update eseguito una sola volta | Integrazione, E2E |
| T11 | M5 | Seek prima/dopo commit ripristina parametri, cache, gradienti e RNG | Integrazione, E2E |
| T12 | M5 | Ripresa previa conferma, sostituzione del futuro, replay riproducibile | E2E |
| T13 | M5 | Superamento budget, eliminazione per segmenti coerenti, intervallo visibile | Integrazione, E2E |
| T14 | M4–M5 | Reset uguale allo snapshot iniziale, inclusi seed e contatori | Integrazione, E2E |
| T15 | M8 | Roundtrip JSON, dati/config/parametri, stato completo per ripresa dichiarata | Integrazione, E2E |
| T16 | M6, M8 | CSV/JSON malformati rifiutati con motivazione e conservazione progetto valido | Unitario, integrazione, E2E |
| T17 | M6 | ID delle partizioni disgiunti, seed riproducibile, normalizzazione solo fit su train e feature costanti | Unitario, integrazione |
| T18 | M3, M4, M7 | Forward, inferenza e validation conservano i parametri e RNG del training | Integrazione |
| T19 | M7 | Loss e metriche su split dichiarato, confronto con fixture manuali | Unitario, integrazione |
| T20 | M9 | Sessioni A/B isolate, ablation con maschere e ripristino esatto | Integrazione, E2E |
| T21 | M4–M5 | Risposte worker obsolete ignorate dopo reset/cambio progetto | Integrazione |
| T22 | M0–M10 | Smoke responsive in M0, navigazione tastiera, zoom 200%, controlli e alternative tabellari per ogni funzione | E2E, manuale |
| T23 | M0, M10 | Costruzione e caricamento degli asset su root e /neurallab/, ripetuti sulle funzionalità complete | Integrazione, E2E |
| T24 | M4–M5, M10 | Benchmark 2→8→8→1, 1000 campioni, batch 16, pausa ≤250 ms e assenza di blocchi training oltre i 50 ms o deroga approvata | Benchmark |

## Verifiche M0

| Comando | Criterio |
|---|---|
| `npm ci` | Installazione consistente con il lockfile e con Node di riferimento |
| `npm run lint` | Zero errori o avvisi ESLint |
| `npm run typecheck` | Zero errori TypeScript |
| `npm run test:unit` | Render della demo in italiano con struttura semantica |
| `npm run test:integration` | Vite accetta root e sottopercorso del repository |
| `npm run test:e2e` | Entrambe le build funzionano in Chromium e Firefox, CSS caricato, risorse locali, nessun errore di pagina e viewport 320 px senza overflow |
| `npm audit` | Risultato audit documentato |

L'esecuzione CI ripete gli script locali su installazione da lockfile con browser Playwright. I risultati numerici e prestazionali saranno misurati quando esisteranno le funzionalità relative.

## Verifiche M1

| Area | Verifica |
|---|---|
| T01 | Float64Array con prodotti 0,8 e −0,2, somma 0,6, z = 0,7 e sigmoid entro 1e−9. Derivata confrontata con fixture manuale. |
| Attivazioni scalari | Valore e derivata per identità, sigmoid, tanh, ReLU e step, incluso z = 0, convenzione step e saturazioni estreme. |
| T08 (parte M1) | Forme vuote/incompatibili/eccessive, valori non finiti, overflow di prodotto/somma/z, identificatore di attivazione invalido. |
| Coerenza stato manuale | Immutabilità dei parametri e indipendenza delle tracce, aggiornamenti transazionali, correzione di campi errati e reset esempio. |
| Microscopio | Test nel browser per T01, valori e formule aggiornati, precisione visuale, cursori da tastiera, selezione attivazione e reset. |
| T22 (parte M1) | Tabella e alternative testuali accessibili, focus e Tab, attivazione da tastiera di controlli, viewport 320 px, tema scuro e testo ridimensionato al 200%. Icone informative affiancate ai titoli, apertura con hover, focus e touch, chiusura con Esc e posizionamento entro la finestra. |
| T23 | Build del microscopio e verifica delle interazioni su root e /neurallab/ in Chromium e Firefox. |

Softmax e la stabilità BCE del test T04 saranno verificati rispettivamente in M3 e M4. Le verifiche complete di T08 seguiranno l'introduzione delle combinazioni loss/output, del training e degli import.

## Verifiche M2

| Area | Verifica |
|---|---|
| Schema | Creazione 2→3→1, matrici [out,in], bias, maschere, ID stabili e conteggi dei parametri. |
| T06 (parte M2) | Sequenza nota Mulberry32, seed uint32, Xavier, He, uniforme e zero riproducibili, bias iniziali e maschere conservate durante inizializzazione. |
| T08 (parte M2) | Rifiuto forme, ID, attivazioni, seed, intervalli e valori non validi, limite layer/neuron/parametri, conservazione delle strutture valide. |
| Modifiche strutturali | Inserimento, ridimensionamento e rimozione; conferma e annullamento; scelta fra conservazione degli archi e bias compatibili e reinizializzazione. |
| Inspector | Modifica di peso e bias, disattivazione e riattivazione con conservazione del peso, prodotto masked uguale a zero. |
| Rappresentazione | SVG e tabella con ID e valori coerenti, filtri dichiarati, etichette configurabili, zoom, pan e adattamento. Tutte le righe accessibili tramite paginazione. |
| T22 (parte M2) | Selezione da tastiera e tabella, pannelli mobili, reflow a 320 px e testo 200%, icone informative affiancate e consultabili. |
| T23 | Build del microscopio e dell'editor, con verifiche di regressione M1 e interazioni M2 su root e /neurallab/ in Chromium e Firefox. |

## Verifiche M3

| Area | Verifica |
|---|---|
| Forward | Rete 2→2→1 con fixture manuale, z e a per ogni layer, riuso della fixture T01, step e derivate disponibili. |
| Trace | Ordine di prodotti, somme, bias, attivazioni e riferimenti stabili a rete/layer/neurone/arco; parità tra forward con e senza trace. |
| T04 (parte M3) | Softmax su logits (1000,1001,1002), saturazione su logits finiti estremi, probabilità normalizzate entro 1e−12 e assenza di derivata scalare. |
| T08 (parte M3) | Forme e valori del campione non validi, overflow con riferimenti al layer/neurone/arco e mantenimento dell'ultimo risultato valido. |
| T18 (parte M3) | Input, rete e maschere immutabili, forward ripetibile, copie dei dati in ingresso e di uscita. |
| Vista Propagazione | Esecuzione della rete costruita in M2, valori dei neuroni e prodotti degli archi, inspector, scelta della precisione e caso 2→3→1 con fixture manuale, filtro e paginazione trace. |
| T22 (parte M3) | Schede responsive, selezione da tastiera tramite tabella, icone informative, testo al 200% e accessibilità della traccia. |
| T23 | Build e interazioni di M1–M3 su root e /neurallab/ in Chromium e Firefox. |

## Verifiche M4

| Area | Verifica |
|---|---|
| T02 | Fixture MSE 2→1 identità, delta −1,8, gradienti −1,8 e −3,6, SGD con η = 0,1. |
| T03 | Differenze centrali su batch di 2 esempi per MSE/identità, MSE/sigmoid, BCE/sigmoid e CE/softmax, con hidden tanh o ReLU, bias e maschere in entrambi i layer. |
| T04/T08 | BCE da logits ±1000 e ±Number.MAX_VALUE, CE con logits uguali a 1e300, incompatibilità, target errati, `step` in hidden e overflow SGD senza commit parziale. |
| T05/T06 | Batch di 2 più ultimo batch di 1 su 3 campioni, ordine Fisher–Yates riproducibile, media esatta, un update a batch, fine epoca dopo tutti i campioni. |
| T07 | Core e demo XOR in Worker: Xavier seed 42, BCE, η = 0,5, batch 4, shuffle seed 42, 4.000 epoche. AND/OR 2→1 sigmoid, XOR 2→3→1 tanh/sigmoid. Accuracy 100% sulle quattro righe e loss <0,1. |
| T09/T10/T14 | Equivalenza del motore con trace attiva/disattiva; singola fase e passi aggregati, pausa prima del commit e durante esecuzione, ripresa, reset esatto di rete, ordine e contatori. Micro-step a livello di singola operazione e replay in M5. |
| T18/T19 | Calcolo metriche di fine epoca su snapshot di parametri, assenza di mutazioni o consumi RNG durante valutazione. |
| T21 | Risposta valida solo con stesso ID sessione/richiesta e revisione crescente; copie dello snapshot e invalidazione della sessione alla chiusura. |
| T22/T23 | Interfaccia Addestra, tooltip, schede mobili, blocco delle modifiche durante sessione, rete condivisa, test browser Chromium/Firefox a root e sottopercorso. |
| T24 | Benchmark riproducibile via `node tests/benchmarks/training.mjs` con 1000 campioni, rete 2→8→8→1, batch 16; cinque pause per browser, tempo richiesta/ack, intervallo frame e Long Tasks dove supportato. La verifica UI completa sul dataset grande segue la disponibilità dell'editor dataset. |

## Verifiche M5

| Area | Verifica |
|---|---|
| T09 | Motore rapido e micro-step producono snapshot e checkpoint identici su MSE/BCE/CE, reti multistrato, maschere e batch incompleti. Indici logici consecutivi ed eventi per ogni tipo di operazione. |
| T10/T11 | Seek a metà fase, prima/dopo commit e a confine checkpoint. Confronto di cache, valori, stato RNG, contatori, metriche, ultimo evento e rete con stati di riferimento. Navigazione avanti/indietro e ritorno LIVE lasciano il presente intatto. |
| T12 | Conferma obbligatoria di ripresa storica, invalidazione dell'intervallo futuro e ripetizione deterministica fino allo stesso checkpoint finale. Verifica nel browser della rete condivisa con Propagazione prima e dopo ripresa. |
| T13/T14 | Budget di prova 64 KiB, verifica durante tutta la sessione, rimozione di segmenti completi, seek al primo punto disponibile, ripresa e reset del checkpoint zero. |
| T21 | Protocollo revisionato comprende seek, ritorno e ripresa. Le risposte storiche aggiornano la vista senza sostituire i parametri del presente. |
| T22/T23 | Navigazione con tastiera, slider, selezione per campione/batch/epoca, iconografia didattica, modalità tabellare, viewport 320 px e testo 200%, due percorsi statici e due browser. |
| T24 | Ripetizione del benchmark Worker 2→8→8→1, 1000 campioni, batch 16, cinque pause per browser con registrazione dei checkpoint attiva. |

## Verifiche M6

| Area | Verifica |
|---|---|
| Schema/editor | ID stabili dopo aggiunta/rimozione, feature e target, nomi univoci, one-hot atomico, incolla rettangolare con rifiuto dell'intera modifica invalida. |
| T06 | Tutti i preset deterministici con seed riproducibile, forme valide, 35 pixel binari e dieci target one-hot per le cifre sintetiche. |
| T15/T16 | JSON dataset versionato, roundtrip righe/etichette/partizioni/metadata, schema errato e ID duplicati respinti. CSV con quoting, escape, delimitatore e separatore decimale, righe vuote, mappatura, rifiuto di forme e valori non validi, limiti 10 MiB e 10.000 righe. |
| T17 | Quota globale di split, distribuzione stratificata per classe, riproducibilità, nessuna sovrapposizione ID. Fit sul solo train, valori estremi e feature costanti, identica trasformazione per validation/test/inferenza. |
| T18 | Cambiare gli esempi validation/test non cambia gradienti, RNG, ordine o parametri finali di SGD. Errore di valutazione validation segnalato senza influenzare l'addestramento. |
| T22/T23 | Editor tabellare, incolla, caricamento e anteprima CSV/JSON, split, normalizzazione in Propagazione, blocco delle modifiche durante sessione, punti 2D con drag e undo, editor pixel. Verifiche a 320 px e testo 200%, Chromium/Firefox, root e sottopercorso. |
| T24 | Benchmark Worker già disponibile e benchmark aggiuntivo della UI reale con 1.000 campioni train, rete 2→8→8→1, batch 16 e misurazione di pausa/aggiornamento della UI. |

## Verifiche M7–M10

| Area | Verifica |
|---|---|
| T18/T19 | Confusione, loss manuale, soglia configurabile, inferenza e checkpoint immutabili, griglia e trace nei browser. |
| T15/T16 | Roundtrip di tutte le configurazioni didattiche, statistiche e maschere; rifiuto schema, maschere, seed non validi; anteprima e recupero IndexedDB dopo reload. |
| T20 | Parametri, RNG e contatori indipendenti in sessioni parallele; ablazione con output e gradienti incidenti zero; update conserva i parametri mascherati e riattivazione esatta. |
| T22/T23 | Tutte le nuove sezioni a 320 px e testo al 200%, nomi accessibili, navigazione con tastiera, tema scuro e chiaro, CSP blocca script inline, root e sottopercorso. |
| T24 | Benchmark UI di riferimento e carico massimo esplorativo con hardware e browser dichiarati. |

## Accettazione didattica finale

La verifica di integrazione del MVP seguirà il percorso indicato nel capitolo 15.3: costruzione rete 2→3→1, dataset XOR, osservazione di un update, navigazione nel passato, ripresa, quattro inferenze ed export. Le verifiche del capitolo 13 comprendono browser target, temi, zoom, tastiera, lettore schermo, CSP e benchmark con hardware e browser dichiarati. Ogni milestone consegna guida e report aggiornati.

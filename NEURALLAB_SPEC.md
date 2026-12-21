# NeuralLab — Specifica tecnica per Codex

**Versione:** 1.3 · 20 dicembre 2026

**Stato:** gate M0–M5 accettati · M6–M10 implementate e collaudate localmente · consegna finale 21 dicembre 2026 · pubblicazione soggetta ad autorizzazione separata

**Destinatari:** sviluppatori e agenti di coding; laboratorio per il liceo scientifico.

## Indice

1. [Mandato e obiettivi](#1-mandato-e-obiettivi)
2. [Architettura](#2-architettura)
3. [Modello dati](#3-modello-dati)
4. [Motore matematico](#4-motore-matematico)
5. [Interfaccia](#5-interfaccia)
6. [Debugger visuale](#6-debugger-visuale)
7. [Time Machine](#7-time-machine)
8. [Dataset](#8-dataset)
9. [Analisi e inferenza](#9-analisi-e-inferenza)
10. [Esperimenti didattici](#10-esperimenti-didattici)
11. [Funzionalità avanzate](#11-funzionalità-avanzate)
12. [Persistenza e tutor](#12-persistenza-e-tutor)
13. [Requisiti non funzionali](#13-requisiti-non-funzionali)
14. [Milestone](#14-milestone)
15. [Test e accettazione](#15-test-e-accettazione)
16. [Protocollo operativo Codex](#16-protocollo-operativo-codex)

## 1. Mandato e obiettivi

NeuralLab è un laboratorio web interattivo, indipendente da SteganoLab ma ispirato alla sua filosofia: rendere osservabili e manipolabili processi normalmente invisibili. Motto proposto: **Build. Train. Understand.**

Lo studente deve poter costruire una rete da zero, impostarne i parametri, creare dati, eseguire inferenza, addestrarla, osservare ogni calcolo e spiegare perché i parametri cambiano. L'obiettivo non è la potenza predittiva, bensì la comprensione sperimentale. Il percorso deve essere fruibile anche prima dello studio delle derivate, con approfondimenti matematici opzionali.

Vincoli: esecuzione interamente nel browser, nessun backend obbligatorio, nessuna GPU, nessuna API a pagamento, nessun framework ML nel motore. Non modificare SteganoLab. Lingua iniziale italiana, predisposizione i18n. Licenza MIT confermata. Non creare repository, pubblicare o implementare codice sulla sola base di questo documento: attendere approvazione esplicita.

Ambito iniziale: reti feed-forward dense, supervisione, regressione e classificazione. Connessioni disattivabili; niente cicli, CNN, RNN, transformer o addestramento di LLM. Non presentare le reti del laboratorio come equivalenti ai modelli generativi commerciali.

## 2. Architettura

Stack approvato in M0: React, TypeScript strict, Vite, SVG per rete interattiva, Recharts per grafici, Vitest e Playwright per test, ESLint e GitHub Actions per la qualità, Web Workers per addestramento. Dipendenze UI ammesse, ma nessuna dipendenza ML o autodifferenziazione nel core. Hosting statico GitHub Pages; base path configurabile, routing compatibile con hosting statico. Lockfile e versione Node LTS documentati.

Separare dominio, orchestrazione e presentazione. Struttura indicativa, non codice da creare ora:

```text
src/
  core/          # tensori semplici, rete, attivazioni, loss, gradienti, SGD, RNG
  training/      # sessioni, scheduler, eventi, debugger, timeline
  worker/        # protocollo e worker
  datasets/      # import, validazione, split, preset
  persistence/   # schema, migrazioni, export/import
  experiments/   # esperimenti e rubriche
  ui/            # componenti, viste, inspector, grafici
  state/         # stato applicativo e selettori
  i18n/          # testi e glossario
  tests/         # fixture condivise
```

Il core non dipende da React, DOM, worker, storage o tempo di sistema. Funzioni matematiche deterministiche con input espliciti; usare Float64Array in ordine per righe e maschere Uint8Array. UI non calcola gradienti: consuma risultati del core. Un solo motore per esecuzione rapida e didattica, con tracciamento opzionale; evitare due implementazioni divergenti.

Il worker possiede lo stato autorevole della sessione attiva. Messaggi tipizzati: init, start, pause, step, seek, reset, edit, snapshot, error; ogni comando include sessionId e requestId, ogni risposta include revisione monotona. Ignorare risposte obsolete. Un solo comando mutante in volo; pausa confermata a confine atomico. Snapshot immutabili per UI; trasferire copie, non buffer autorevoli. Aggiornamenti grafici limitati a circa 10–20 Hz in modalità rapida; nessun campionamento delle operazioni in modalità micro-step.

## 3. Modello dati

- NetworkSpec: identificativo, versione, dimensioni layer, attivazioni per layer, ID stabili di neuroni e archi, maschere connessioni, configurazione inizializzazione.
- Parameters: matrici W per layer di forma [out,in], vettori b di lunghezza out. Un arco disattivato ha contributo e gradiente nulli; non aggiornare il suo peso. Bias per ogni neurone non di input.
- Dataset: ID, featureNames, targetNames, righe con ID stabile, vettori x e y, metadati, partizione train/validation/test.
- TrainingConfig: seed, learning rate, batch size, shuffle, loss, optimizer SGD, maxEpochs, criteri di stop opzionali, precisione visuale separata da quella numerica.
- TrainingState: parametri, epoca completata, indice batch/campione, ordine campioni, stato RNG, contatori update, accumulatori gradienti, fase debugger, cache forward, metriche e versione dataset.
- TraceEvent: ID, indice logico, fase, riferimenti a layer/neurone/arco/campione, operandi, risultato, formula, unità di visualizzazione, revisione parametri.
- ProjectFile: schemaVersion, appVersion, network, dataset, config, parametri correnti, metadati; storia opzionale e stato di ripresa completo se dichiarato resumable.

Validare forme, valori finiti, ID univoci, compatibilità loss/output, dimensioni e limiti prima di allocare. Nessuna modifica implicita dei parametri durante la visualizzazione. Arrotondare soltanto in UI.

## 4. Motore matematico

### 4.1 Forward propagation

Per layer l, con a⁰=x:

- zˡ = Wˡ aˡ⁻¹ + bˡ
- aˡ = fˡ(zˡ)

Memorizzare z e a per backpropagation. Esporre prodotti individuali, somma, bias e attivazione. Funzioni: identità, sigmoid stabile numericamente, tanh, ReLU (derivata convenzionale 0 in zero), step (solo inferenza/manuale), softmax stabile sottraendo il massimo logit. Softmax inizialmente solo in output con cross entropy; niente derivata elemento per elemento erronea.

### 4.2 Loss

Per singolo campione con m output:

- MSE = (1/m) Σ(aᵢ−yᵢ)²; derivata rispetto ad aᵢ = 2(aᵢ−yᵢ)/m.
- BCE = −(1/m) Σ[yᵢ log(aᵢ)+(1−yᵢ) log(1−aᵢ)]; con sigmoid calcolare da logits mediante softplus stabile, delta = (a−y)/m.
- Categorical cross entropy = −Σ yᵢ log(aᵢ); con softmax usare log-sum-exp, delta = a−y per target con somma 1.

Loss batch = media delle loss dei campioni. Regressione: identità + MSE; binaria: sigmoid + BCE (MSE ammessa); multiclasse: softmax + CE. Bloccare combinazioni non supportate e step durante SGD; spiegare il motivo.

### 4.3 Backpropagation e aggiornamento

Per MSE: delta output = derivata loss rispetto ad a ⊙ f'(z). Per BCE/CE usare delta fuso sopra. Per layer nascosto: deltaˡ = ((Wˡ⁺¹)ᵀ deltaˡ⁺¹) ⊙ f'(zˡ), considerando maschere. Gradienti: dWˡ = deltaˡ (aˡ⁻¹)ᵀ; dbˡ = deltaˡ. Media sui campioni del batch. SGD: W_new = W_old − η dW, b_new = b_old − η db.

Tutti i gradienti di un batch sono calcolati sui medesimi parametri pre-update. Aggiornamento atomico solo dopo il completamento del batch. Il debugger può mostrare valori proposti prima del commit, senza alterare la matematica. Batch size 1 per SGD online, N per full batch, valori intermedi per mini-batch; ultimo batch incompleto diviso per la sua dimensione reale. Un'epoca è un passaggio su tutto il training set, non un singolo update.

### 4.4 Inizializzazione e riproducibilità

Manuale, uniforme con intervallo configurabile, Xavier uniforme ±sqrt(6/(fanIn+fanOut)), He uniforme ±sqrt(6/fanIn). Bias iniziali zero salvo scelta manuale. RNG seedable Mulberry32 con algoritmo/versione documentati; shuffle Fisher–Yates. Stream separati ed espliciti per inizializzazione, split e shuffle. Inizializzazione tutta a zero consentita come esperimento di simmetria, con avviso.

### 4.5 Stabilità

Controllare NaN/Infinity a forward, loss, gradienti e prima del commit; in caso di errore fermarsi conservando ultimo stato valido e indicare campione/layer/parametro. Nessun clipping silenzioso. Learning rate positivo finito. Non promettere convergenza per qualsiasi seed o configurazione. Nessun aggiornamento durante inferenza, validation o test.

## 5. Interfaccia

Layout desktop: barra superiore con progetto, salvataggio, guida; pannello sinistro configurazione; canvas centrale rete; inspector destro; pannello inferiore controlli temporali e metriche. Su schermi piccoli pannelli a schede, canvas zoomabile. Tutte le funzioni essenziali accessibili anche senza mouse.

Tema scuro globale con testo chiaro, come richiesto dal docente in M1. In ogni sezione, anche nelle milestone successive, affiancare ai titoli e ai controlli significativi icone informative con spiegazioni chiare e concise, comprensibili agli studenti. Illustrare la funzione delle diverse parti dell'applicazione e rendere le spiegazioni accessibili al passaggio del mouse, tramite tastiera e touch.

Ambienti: Costruisci, Dataset, Addestra, Analizza, Interroga, Esperimenti. Stato condiviso senza perdita di dati al cambio vista.

Editor: aggiungi/rimuovi layer e neuroni, scegli attivazioni, modifica pesi e bias, disattiva archi, inizializza, mostra conteggio parametri attivi/totali. Conferma modifiche strutturali che invalidano sessione o timeline; conservare parametri compatibili solo con scelta esplicita. Layer input/output coerenti con dataset.

Canvas SVG: nodi con ID e attivazione, archi con peso numerico, spessore monotono rispetto a |w| con saturazione dichiarata, colore e segno testuale per distinguere positivi/negativi, zero neutro. Modalità peso/gradiente/variazione; legenda e scala fissa o esplicitamente automatica. Zoom/pan, adatta, selezione, tooltip, filtro layer, visibilità etichette, tabella alternativa. Non nascondere connessioni per ragioni di performance senza indicarlo.

Microscopio neurone: input, pesi, prodotti, somma, bias, z, funzione e grafico attivazione, output, derivata, delta, gradienti. Slider e campi numerici per modalità manuale; formule con sostituzione numerica e precisione configurabile. Inspector arco: origine/destinazione, peso prima/dopo, gradiente, learning rate, variazione −ηg, grafico storico. Distinguere valori del campione corrente da metriche aggregate.

## 6. Debugger visuale

Macchina a stati: READY → FORWARD → LOSS → BACKWARD → ACCUMULATE → UPDATE → READY; fine epoca e fine sessione come eventi. PAUSED e ERROR preservano fase e cache. Transizioni esplicite e testabili.

Modalità:

| Controllo | Semantica |
|---|---|
| Micro-step | Una operazione didattica: prodotto, somma, attivazione, termine di loss, delta, gradiente o commit |
| Step campione | Completa il campione corrente; commit solo se termina il batch |
| Step batch | Completa il batch e un update |
| Step epoca | Completa il resto dell'epoca corrente |
| Automatico | Ripete operazioni con velocità regolabile, pausa e stop |

Forward animato da sinistra a destra, backward da destra a sinistra; evidenziare operandi, risultato e formula; non affidarsi solo al colore. Mostrare fase, campione, batch, epoca, numero update. Possibilità di fermarsi prima del commit e confrontare parametri vecchi/proposti. Nessuna modifica manuale durante una transazione incompleta: chiedere annullamento o completamento.

La modalità rapida può omettere la generazione delle tracce, ma deve produrre gli stessi parametri a parità di ordine e operazioni. Velocità visuale distinta da learning rate. Stop conserva ultimo stato valido; reset ripristina lo snapshot iniziale, non genera un nuovo seed senza richiesta.

## 7. Time Machine

Navigazione avanti/indietro con slider temporale, pulsanti e selezione per epoca, batch, campione e micro-step disponibili. Mostrare chiaramente LIVE o STORICO. Consultare il passato non modifica il futuro. Riprendere da un punto passato richiede conferma e crea una nuova diramazione logica; MVP può eliminare il futuro dopo conferma ed esportazione facoltativa, senza gestione multi-branch persistente.

Strategia: checkpoint completi periodici a confini batch (parametri, RNG, ordine, contatori, metriche, config e dataset versionati), log deterministico degli eventi e comandi, replay dal checkpoint più vicino. Per micro-step ripristinare cache, accumulatori e fase mediante replay; nessuna inversione approssimata di SGD. Evitare snapshot completi per ogni prodotto. Verificare hash o equivalenza numerica dei checkpoint. Non usare clock reale per determinare il risultato del replay.

Budget iniziale approvato 64 MiB per storia, configurabile entro limiti sicuri; checkpoint ogni 20 update, adattabile. Conservare checkpoint base del segmento disponibile; eliminare segmenti coerenti, non eventi isolati indispensabili. Indicare intervallo disponibile e avvisare prima della perdita di dettaglio. In modalità rapida conservare checkpoint e log sufficienti al replay; micro-step ricostruibili solo se dati/config e log necessari sono disponibili. Export storia opzionale; se omessa non promettere recupero temporale dopo reload.

## 8. Dataset

Editor tabellare con aggiunta/rimozione righe e colonne, copia/incolla, validazione cella, etichette e partizioni. Editor 2D con click per creare punti, trascinamento, cambio classe, cancellazione e undo locale. Per regressione mostrare punti x/y. Import CSV con intestazione, delimitatore esplicito, anteprima e mappatura feature/target; JSON versionato. Gestire quoting CSV, righe vuote, separatore decimale esplicito; rifiutare valori non finiti o colonne incoerenti. Nessuna esecuzione di contenuti importati.

Preset: AND, OR, XOR, NOT, punti separabili, cerchi concentrici, spirali, regressione lineare e non lineare, dati rumorosi/sbilanciati, cifre su griglia. Generazione deterministica con seed. Dataset cifre: griglia iniziale 5×7, template sintetici e perturbazioni, editor pixel; non dichiarare accuratezza su MNIST.

Split train/validation/test configurabile e riproducibile, stratificato quando possibile; nessuna sovrapposizione ID. Per tabelle logiche minuscole usare tutto il dataset per training e dichiarare assenza di stima indipendente della generalizzazione. Normalizzazione opzionale fit solo su train, applicata invariata agli altri split e inferenza; feature costanti gestite senza divisione per zero. Target binari 0/1, multiclasse one-hot, regressione numerica. Modificare dataset durante training richiede pausa e nuova sessione o reset esplicito.

## 9. Analisi e inferenza

Grafici loss e accuracy per epoca, train/validation distinti, storico peso/bias/gradiente selezionato, distribuzione parametri, metriche per classe e matrice confusione. Loss per epoca calcolata con parametri finali su split dichiarato; eventuale loss online durante training etichettata separatamente. Accuracy binaria soglia 0,5 configurabile, multiclasse argmax con tie-break deterministico; regressione MAE/MSE, non accuracy. Test set valutato su richiesta, non usato per selezione automatica.

Decision boundary 2D su griglia (default 100×100, regolabile), colori con legenda e probabilità/punteggi; calcolo su snapshot congelato, senza mutazioni. Per input >2 fissare le altre feature esplicitamente o disabilitare vista. Regressione 1D: curva predetta e punti reali. Inferenza manuale con input numerici, output e forward trace; confronto target opzionale, nessun update. Export metriche CSV e grafici SVG/PNG opzionale.

## 10. Esperimenti didattici

Ogni esperimento contiene obiettivo, prerequisiti, configurazione riproducibile, consegna, ipotesi, passi suggeriti, osservazioni, domande finali e criteri di successo. Modalità libera sempre disponibile. Non mostrare automaticamente soluzione o pesi ottimali.

| ID | Esperimento | Evidenza attesa |
|---|---|---|
| E01 | Singolo neurone manuale | Calcolare z e prevedere effetto di peso/bias |
| E02 | AND | Addestrare 2→1 e verificare tabella |
| E03 | OR | Interpretare confine lineare |
| E04 | XOR senza hidden | Riconoscere impossibilità di separazione lineare |
| E05 | XOR con hidden | Progettare 2→2/3→1 e verificare tutti i casi |
| E06 | Regressione | Confrontare fit lineare e non lineare |
| E07 | Classificazione 2D | Interpretare confine e complessità |
| E08 | Cifre 5×7 | Confrontare predizioni su template e varianti |
| E09 | Learning rate e seed | Confrontare velocità, instabilità, riproducibilità |
| E10 | Rumore e sbilanciamento | Distinguere accuracy, errori per classe e generalizzazione |
| E11 | Overfitting | Confrontare train/validation con reti di capacità diversa |
| E12 | Ablation | Misurare effetto della disattivazione di neuroni |

E04 non deve dipendere dal fallimento di un particolare training: spiegare il limite geometrico del singolo neurone con attivazione monotona. E05 usare un seed/config verificati nei test, senza garantire tutti i seed. Attività graduate: osservare, prevedere, applicare, analizzare, valutare, creare; schede esportabili con risultati e riflessioni.

## 11. Funzionalità avanzate

Network Comparison: due sessioni indipendenti A/B, stesso dataset/split e seed ove applicabile, configurazioni visibili, grafici con asse comune e budget confrontabile (epoche e update). Pausa e reset indipendenti o sincronizzati; nessuna condivisione mutabile dei parametri. Manual Training: modifica esplicita parametri e verifica immediata senza SGD; log modifiche. Neuron Ablation: maschera output del neurone a zero, gradiente nullo lungo i percorsi mascherati; distinguere ablation temporanea in inferenza da modifica di training; ripristino esatto. Code Inspector: formule e frammenti reali del core con riferimenti a versione, non codice fittizio; evidenziare operazione corrente. Challenge Mode: criteri verificabili localmente, ad esempio accuratezza XOR completa o confronto loss, con spiegazione dello studente; nessuna valutazione automatica della comprensione concettuale.

## 12. Persistenza e tutor

Export JSON con schema versionato e validazione rigorosa all'import; anteprima prima di sostituire progetto. Autosave locale opzionale tramite IndexedDB, recupero dopo reload, cancellazione dati esplicita. Gestire quota e file corrotti senza perdere sessione corrente. Export dataset e metriche CSV; neutralizzare formule pericolose nelle celle testuali esportate. Nessun upload automatico, telemetria o dati personali richiesti. Condivisione tramite file, non account.

Guida integrata in italiano con glossario, formule, esempi e riferimenti. NeuralLab Tutor futuro in Teams: agente separato, guida socratica, usa documentazione pubblica versionata, chiede ipotesi e osservazioni, non consegna soluzioni subito, non richiede dati personali. Nessuna integrazione API o accesso automatico alle sessioni nel MVP. Predisporre formato report condivisibile volontariamente, senza identificativi personali.

## 13. Requisiti non funzionali

Limiti iniziali approvati: 8 layer nascosti, 64 neuroni per layer, 20.000 parametri, 10.000 righe, file import 10 MiB; validare prima dell'allocazione. Preset didattici molto più piccoli; modalità etichette complete consigliata sotto 100 archi. Limiti da calibrare con benchmark, non dichiarati come misurati.

Target browser Chrome/Edge/Firefox recenti, desktop e tablet; niente dipendenza da WebGL. Benchmark di riferimento su CPU ordinaria: rete 2→8→8→1, 1000 campioni, batch 16; UI reattiva durante training, pausa confermata entro 250 ms in condizioni normali, nessun blocco UI prolungato oltre 50 ms imputabile al training. Misurare e documentare hardware/browser; se target non raggiunto, ridurre chunk o frequenza snapshot. Worker fallback solo se esplicitamente limitato e segnalato.

Accessibilità WCAG 2.2 AA come obiettivo: contrasto, focus visibile, navigazione tastiera, alternative tabellari, testo ridimensionabile, reduced motion, annunci non invasivi, nessuna informazione solo cromatica. Testare zoom 200%, tema chiaro/scuro e lettore schermo. Errori in italiano comprensibile. Sicurezza: CSP compatibile con hosting, niente eval, sanitizzazione testo importato, dipendenze minime e audit. Build riproducibile e CI per lint, typecheck, unit, integration, e2e e build.

## 14. Milestone

Ogni milestone produce demo, test, documentazione e report con limiti noti; nessun passaggio alla successiva senza approvazione del committente. Priorità MVP M0–M8; M9–M10 completamento avanzato.

| ID | Deliverable | Gate di accettazione |
|---|---|---|
| M0 | Analisi, ADR, struttura e piano test | Specifica e decisioni approvate; nessun codice prima del via libera |
| M1 | Core neurone e microscopio | Fixture manuali, attivazioni e accessibilità |
| M2 | Editor rete e schema | Topologia valida, modifica parametri, SVG e tabella |
| M3 | Forward multistrato e trace | Risultati fixture e tracce coerenti |
| M4 | Loss, backprop, SGD, worker | Gradient check, XOR, pause/reset, parità modalità |
| M5 | Debugger e Time Machine | Replay, seek micro-step, budget, ripresa deterministica |
| M6 | Dataset editor/import/split | Validazione, split senza leakage, preset |
| M7 | Analisi e inferenza | Metriche corrette, confini 2D, inferenza immutabile |
| M8 | Esperimenti e persistenza | E01–E11 fruibili, roundtrip JSON, guida base |
| M9 | Comparison, ablation, challenge, code inspector | Sessioni isolate, E12, criteri verificabili |
| M10 | Guida completa, tutor e pubblicazione | Audit accessibilità, build statica, documentazione tutor; pubblicazione autorizzata separatamente |

M4 usa fixture dataset minime interne prima dell'editor M6. M5 può usare checkpoint solo in memoria; persistenza definitiva M8. M10 tutor non implica creazione o pubblicazione effettiva in Teams senza autorizzazione e accessi.

## 15. Test e accettazione

### 15.1 Test numerici obbligatori

- T01: x=(1,0.5), w=(0.8,−0.4), b=0.1 → z=0.7, sigmoid≈0.6681877722; tolleranza 1e−9.
- T02: rete 2→1 identità, x=(1,2), w=(0.2,−0.1), b=0.1, y=1: a=0.1, MSE=0.81, delta=−1.8, dW=(−1.8,−3.6), db=−1.8. Con η=0.1: w=(0.38,0.26), b=0.28. Tolleranza 1e−12.
- T03: gradient check central difference (L(θ+ε)−L(θ−ε))/(2ε), ε=1e−5; errore assoluto ≤1e−7 oppure relativo ≤1e−5 con denominatore max(1e−8, |g_num|+|g_analytic|). Reti multistrato, bias, MSE/BCE/CE, maschere, batch; evitare kink ReLU.
- T04: softmax logits (1000,1001,1002), output finiti, somma 1 entro 1e−12; BCE logits estremi senza NaN.
- T05: ultimo batch incompleto, media corretta, un solo commit per batch, epoca dopo N campioni.
- T06: seed e shuffle ripetibili; stesso runtime/config produce parametri identici o tolleranza documentata ≤1e−12; nessuna promessa bitwise cross-browser.
- T07: AND/OR 100% su quattro righe con fixture deterministica; XOR 2→3→1 100% su quattro righe, loss BCE <0.1 entro budget proposto 20.000 epoche con seed e η da verificare e fissare in M4. Non confondere con generalizzazione.
- T08: NaN/Infinity, input errati, step non differenziabile, dimensioni incompatibili: errore esplicito e nessun commit parziale.

### 15.2 Test funzionali e integrazione

| ID | Scenario | Risultato atteso |
|---|---|---|
| T09 | Rapido vs micro-step | Stessi parametri e contatori dopo identici batch |
| T10 | Pausa durante batch | Stato coerente; ripresa senza duplicare update |
| T11 | Seek prima/dopo commit | Parametri, cache, gradienti e RNG ripristinati |
| T12 | Ripresa da passato | Conferma, futuro invalidato, replay riproducibile |
| T13 | Budget storia superato | Segmenti validi conservati, intervallo visibile |
| T14 | Reset | Snapshot iniziale identico |
| T15 | Import/export | Roundtrip parametri/config/dati; ripresa se dichiarata |
| T16 | CSV/JSON malformati | Rifiuto motivato senza alterare progetto |
| T17 | Split e normalizzazione | Nessun leakage, seed riproducibile |
| T18 | Inferenza/validation | Nessuna mutazione di parametri o RNG training |
| T19 | Metriche | Confronto con fixture calcolate a mano |
| T20 | Comparison e ablation | Isolamento sessioni, maschere e ripristino esatto |
| T21 | Worker obsoleto | Messaggi vecchi ignorati dopo reset/cambio progetto |
| T22 | Tastiera e zoom | Tutte le azioni essenziali raggiungibili, nessun clipping critico |
| T23 | Hosting statico | Build e asset funzionanti su root e sottopercorso |
| T24 | Benchmark | Report misurato e target del capitolo 13 rispettati o deroga approvata |

### 15.3 Definition of Done

Tutti i test pertinenti passano in CI; nessun errore TypeScript o lint bloccante; nessuna regressione nota critica; formule e valori mostrati derivano dal core; nessuna rete o servizio esterno necessario per training; guida aggiornata; limiti e decisioni documentati; demo riproducibile con seed. Per accettazione didattica, docente deve poter costruire rete 2→3→1, caricare XOR, osservare un update completo, tornare indietro, riprendere, verificare quattro predizioni ed esportare il progetto senza assistenza tecnica. I risultati numerici e prestazionali sono criteri futuri, non test già eseguiti.

## 16. Protocollo operativo Codex

1. Leggere integralmente questa specifica e verificare l'eventuale repository locale, branch, working tree e istruzioni AGENTS.md. Non presumere che esista già un progetto.
2. Restituire analisi di fattibilità, architettura proposta, ADR (stack, rappresentazione matrici, RNG, worker, timeline, persistenza), rischi, dipendenze e piano M0–M10. Evidenziare divergenze e decisioni aperte.
3. Chiedere autorizzazione esplicita prima di creare/modificare file applicativi, installare dipendenze, creare repository o pubblicare. Questa specifica non è autorizzazione all'implementazione.
4. Dopo autorizzazione, operare una milestone per volta; testare e riportare file modificati, comandi, esiti reali, screenshot se disponibili, limiti e prossimi passi. Fermarsi al gate per approvazione. Non eseguire push o deploy senza richiesta esplicita.
5. Conservare documentazione tecnica e changelog; aggiornare specifica solo con decisioni approvate. Non introdurre servizi cloud o librerie ML senza consenso.

Decisioni confermate dal docente in M0 il 20 dicembre 2026: nome NeuralLab, repository esistente `slm1977/neurallab`, GitHub Pages, licenza MIT, Recharts, limiti iniziali del capitolo 13 e budget della storia del capitolo 7, UX responsive a schede con canvas zoomabile, micro-step per singola operazione didattica con commit atomico, preset del capitolo 8 e challenge con criteri quantitativi riproducibili e riflessioni dello studente. Le decisioni tecniche sono raccolte negli [ADR](docs/adr/README.md). I seed e le configurazioni didattiche che richiedono verifica sperimentale saranno fissati nelle milestone pertinenti.

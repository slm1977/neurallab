# Changelog

## 1.0.0 — 21 dicembre 2026

- Versione 1.0.0 del laboratorio, con crediti a Stefano Leone Monni, finalità esclusivamente didattica ed educativa e licenza MIT consultabile dall'interfaccia.

## M10 — 20–21 dicembre 2026

- Guida completa in italiano e indicazioni documentali per NeuralLab Tutor, distribuzione statica e verifica finale.
- Tema scuro iniziale e tema chiaro facoltativo, controllo tastiera e ridimensionamento, CSP per la build, caricamento differito del laboratorio avanzato.
- Release locale 0.1.0, collaudo completo su due browser e due percorsi statici, benchmark e report M10. Dimensione del confine di decisione adattata per visualizzare insieme grafico e legenda.

## M9 — 20 dicembre 2026

- Confronto A/B in Worker indipendenti, grafici comuni e budget configurabile.
- Modifica manuale con registro, ablazione temporanea e di training con parametri conservati, challenge XOR, sorgenti reali nel Code Inspector, E12.

## M8 — 20 dicembre 2026

- Schede E01–E11, configurazioni riproducibili, quaderno esportabile e guida base.
- Progetto JSON v1 con anteprima, parametri confermati e nuova sessione, IndexedDB opzionale, dataset CSV.

## M7 — 20 dicembre 2026

- Analisi train/validation per epoca, confusione e metriche per classe, distribuzione e storico parametri, confine 2D e curva di regressione in Worker.
- Interrogazione manuale con target opzionale e trace, metriche CSV e valutazione test su richiesta.

## M6 — 20 dicembre 2026

- Introdotto dataset editabile condiviso con Addestra, con identificatori di riga stabili, etichette, task, partizioni, revisioni e validazione rigorosa di forme e finitezza.
- Realizzati editor tabellare paginato con aggiunta/rimozione e rinomina colonne, modifica celle, copia/incolla, selezione classe one-hot e assegnazione partizioni; grafico 2D con creazione, trascinamento, cambio classe, eliminazione e undo; griglia pixel 5×7 per cifre sintetiche.
- Aggiunti preset deterministici AND/OR/XOR/NOT, punti separabili, cerchi, spirali, regressioni, rumore, sbilanciamento e cifre con template/perturbazioni.
- Implementati import CSV/TSV con quoting, mappatura, anteprima, delimitatore e separatore decimale espliciti, più import/export JSON versionato. Limiti di righe, colonne e 10 MiB rispettati.
- Aggiunti split riproducibili, stratificazione, normalizzazione z-score fit sul training e riuso su validation/test e inferenza. Il Worker usa il solo train per aggiornare i parametri e misura validation a fine epoca.
- Congelati dataset e statistiche per sessione e preservata la compatibilità con il debugger e la Time Machine. La vista Propagazione applica la trasformazione associata alla rete.
- Estesi test numerici, di parsing/import, split, assenza di leakage e interazioni browser. Conservati tema scuro, tooltip e schede responsive. Ottimizzata la UI durante il training con dataset grande e verificata la latenza di pausa.

## M5 — 20 dicembre 2026

- Aggiunti eventi logici numerati per forward, loss, delta, contributi backward, gradienti, accumulo, proposta SGD, commit e conclusione di epoca/sessione. Micro-step e modalità rapida condividono il motore matematico.
- Realizzato il debugger visuale con frecce direzionali, evidenziazione di archi e neuroni, formula, operandi, risultato, selezione dei parametri e modalità peso/gradiente/variazione.
- Introdotta la Time Machine con cursore, passi avanti/indietro, selezione per campione/batch/epoca/operazione, stato LIVE/STORICO e ritorno al presente.
- Conservati checkpoint in memoria, indici deterministici, controllo di integrità, budget configurabile 4–64 MiB e rimozione di segmenti completi. Replay e ripresa da metà fase ricostruiscono cache e accumulatori.
- Ripresa storica previa conferma, invalidazione del futuro, nuova diramazione e aggiornamento della rete condivisa solo quando il punto diventa presente. Reset azzera storia, parametri e contatori.
- Estesi test numerici, di replay, budget, diramazione, interfaccia e accessibilità. Riutilizzate le icone informative e il tema scuro.

## M4 — 20 dicembre 2026

- Implementate loss MSE, BCE stabile da logits e CE stabile da softmax, delta, backpropagation con maschere e media dei gradienti sulla dimensione reale del batch.
- Introdotto SGD con proposta e commit atomico, shuffle Fisher–Yates deterministico su stream separato, metriche finali di training e controllo dei valori non finiti.
- Aggiunto Web Worker con protocollo revisionato, esecuzione a chunk, pausa, stop, avanzamento per fase/campione/batch/epoca e reset dello snapshot iniziale.
- Realizzata la vista Addestra con esempi AND, OR, XOR, regressione lineare e tre classi, configurazione, metriche, calcoli del campione e inspector di gradienti e aggiornamenti. I parametri confermati sono condivisi con Costruisci e Propagazione.
- Conservati tema scuro, icone didattiche affiancate e schede responsive accessibili da tastiera.
- Verificati gradienti con differenze centrali e apprendimento deterministico AND/OR/XOR, più benchmark del Worker sul carico di riferimento.

## M3 — 20 dicembre 2026

- Implementato il forward multistrato con cache Float64 di pre-attivazioni e uscite, derivate scalari e trace opzionale delle operazioni.
- Riutilizzato il calcolo della somma pesata del microscopio, rispettando le maschere delle connessioni e controllando forme, finitezza e posizione degli errori.
- Aggiunta softmax stabile nel solo layer di uscita, con massimo, esponenziali, normalizzatore e probabilità tracciabili.
- Condivisa la rete revisionata fra editor e vista Propagazione, con ingressi manuali, risultati dell'ultimo calcolo valido e segnalazione delle modifiche non ancora ricalcolate.
- Esteso lo schema SVG con valori dei neuroni e prodotti degli archi. Aggiunti inspector dei calcoli, tabella e traccia paginata, precisione visuale e schede responsive.
- Conservati tema scuro, icone informative e controlli da tastiera e touch.

## M2 — 20 dicembre 2026

- Implementato lo schema della rete densa con layer, ID univoci e stabili, matrici Float64Array, bias e maschere Uint8Array.
- Aggiunti validazione di topologie e parametri, conteggi attivi/totali, inizializzazione manuale, zero, uniforme, Xavier e He con Mulberry32 versionato.
- Realizzato l'editor con conferma delle modifiche strutturali e scelta esplicita di conservazione dei parametri compatibili.
- Aggiunti canvas SVG interattivo con filtro, zoom, adatta, pan, etichette e tabella paginata, inspector di neuroni e connessioni.
- Conservato il microscopio M1 come ambiente accessibile dalla navigazione, con mantenimento dello stato al cambio vista.
- Riutilizzate le icone informative con spiegazioni sintetiche e didattiche, tema scuro e schede responsive.

## M1 — 20 dicembre 2026

- Implementato il forward del singolo neurone con Float64Array, prodotti individuali, somma, bias e validazione degli intermedi.
- Aggiunte le attivazioni scalari identità, sigmoid, tanh, ReLU e step, con derivate per le attivazioni differenziabili e gestione stabile delle saturazioni.
- Realizzato il microscopio manuale con campi e slider sincronizzati, schema SVG, tabella dei prodotti, formule, grafico e derivata.
- Aggiunti controllo della precisione visuale, reset della fixture T01 e conservazione dell'ultima configurazione valida in caso di errore.
- Impostato il tema scuro globale con testo chiaro e accenti verde acqua, su richiesta del committente.
- Aggiunte icone informative accanto a titoli, parametri, risultati e grafici, con spiegazioni didattiche consultabili tramite mouse, tastiera e touch.
- Aggiornata la specifica alla versione 1.2 con le preferenze di interfaccia confermate durante M1.
- Estese le verifiche di correttezza, interazione da tastiera, reflow, tema scuro e ridimensionamento del testo.

## M0 — 20 dicembre 2026

- Approvate le decisioni architetturali iniziali e l'impostazione della roadmap.
- Inizializzato il progetto React, TypeScript strict e Vite con lockfile.
- Aggiunta la demo di avvio in italiano e la configurazione per hosting statico.
- Predisposti lint, typecheck, test unitari, di integrazione, end-to-end e CI.
- Documentati i criteri di accettazione T01–T24 e le verifiche di M0.

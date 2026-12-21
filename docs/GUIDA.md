# NeuralLab — Guida didattica v1

Software realizzato da Stefano Leone Monni esclusivamente per scopi didattici ed educativi. Versione 1.0.0, licenza [MIT](../LICENSE).

NeuralLab è un laboratorio interattivo in italiano per lo studio delle reti neurali al liceo. I calcoli e i dati sono elaborati nel browser. Il tema iniziale è scuro. Il comando Tema chiaro permette di cambiare la combinazione cromatica. Le icone «i» accanto ai titoli e ai controlli mostrano spiegazioni con mouse, tastiera o touch. I termini sottolineati con tratto puntinato mostrano la definizione del glossario. Passa il mouse sul termine o selezionalo con la tastiera. Esc chiude la spiegazione.

## La tua prima rete con il tutorial AND

Apri **Tutorial** dal menu principale oppure **Apri tutorial guidato** nella Guida. Inizia il tutorial dopo aver esportato eventuali lavori da conservare. La rete, il dataset e la configurazione saranno sostituiti dopo la conferma.

1. In Costruisci aggiungi il secondo ingresso, lascia un neurone di uscita con sigmoid e inizializza con Xavier uniforme, seed 42. Hai costruito una rete 2→1 con due pesi e un bias.
2. In Dataset carica il preset AND. Le quattro righe rappresentano tutti i possibili stati di due interruttori. Il target vale 1 solo quando entrambi sono accesi. Tutte le righe appartengono al training e la standardizzazione è disattivata.
3. In Addestra usa BCE, learning rate 0,5, batch 4, seed 42 e 500 epoche. Premi Prepara sessione, poi Passo batch e Avvia. Confronta la loss iniziale e finale e attendi che l'accuracy raggiunga il 100%.
4. In Interroga inserisci a mano (0,0), (0,1), (1,0) e (1,1), premendo Calcola previsione dopo ogni coppia. Lascia la soglia a 0,5. Il tutorial registra le uscite effettive e verifica le classi attese 0, 0, 0 e 1.

Ogni passaggio viene verificato prima di sbloccare il successivo. Il tutorial resta accessibile mentre ti sposti tra gli ambienti. Alla fine puoi analizzare, interrogare ed esportare il progetto addestrato. Queste quattro previsioni verificano l'apprendimento della tabella logica, perché gli esempi sono gli stessi utilizzati durante il training.

## Un percorso completo con XOR

1. In Esperimenti scegli E05 e prepara l'esperimento. La rete ha forma 2→3→1, tanh nei neuroni nascosti, sigmoid in uscita, Xavier seed 42. Il training utilizza BCE, learning rate 0,5, batch 4, shuffle seed 42 e massimo 4.000 epoche.
2. In Costruisci puoi esaminare la topologia, i pesi e le connessioni. In Dataset osserva i quattro campioni XOR. Le quattro righe formano il training; il risultato misura la capacità di riprodurre la tabella.
3. In Addestra premi Prepara sessione. Usa Micro-step per vedere prodotti e somme e Passo batch per osservare gradienti e commit. In Time Machine cerca un'operazione precedente e confronta i numeri; conferma Riprendi da qui per proseguire da quel punto.
4. Avvia il training fino al completamento. Analizza mostra la loss per epoca, il confine e la matrice di confusione. La configurazione riproducibile, verificata nei test, raggiunge accuracy 100% e BCE inferiore a 0,1. Altri seed o iperparametri possono dare risultati diversi.
5. In Interroga carica ogni riga oppure inserisci le quattro coppie (0,0), (0,1), (1,0), (1,1). Calcola previsione, confronta con il target e consulta la traccia.
6. In Progetto esporta JSON. Alla riapertura carica il file e conferma l'anteprima. In Esperimenti salva la relazione, includendo ipotesi, configurazione effettiva, osservazioni e risposte alle domande.

## Ambienti e azioni

| Ambiente | Azioni essenziali |
|---|---|
| Microscopio | Varia ingresso, peso, bias e attivazione; osserva z, a e derivata. |
| Costruisci | Aggiungi/rimuovi strati e neuroni, scegli inizializzazione, modifica pesi, bias e maschere. |
| Propagazione | Calcola la traccia completa a partire dagli ingressi; ispeziona nodi e archi. |
| Addestra | Prepara una sessione, step, pausa, reset, Time Machine, gradienti e aggiornamenti. Chiudi la sessione per modificare dati o rete. |
| Dataset | Preset, tabella, punti 2D, editor pixel 5×7, import CSV/JSON, split riproducibile e standardizzazione. |
| Analizza | Grafici train/validation per epoca, distribuzione, storico parametri, valutazione su richiesta, confine 2D o curva 1D. |
| Interroga | Ingressi numerici originali, uscita, classe, confronto target e traccia. |
| Esperimenti | E01–E12 con configurazione, domande, relazione e criteri di successo. |
| Progetto | JSON con anteprima, CSV dataset, autosave locale e recupero esplicito. |
| Avanzato | Confronto A/B, manual training, ablazione, challenge, codice reale del motore. |
| Guida | Orientamento nell'applicazione, collegamenti agli ambienti, glossario e riferimenti. |
| Tutorial | Percorso interattivo AND in quattro passaggi con verifica di rete, dataset, addestramento e previsioni. |

## Formule

| Concetto | Formula o significato |
|---|---|
| Preattivazione | z = Σ wᵢxᵢ + b |
| Sigmoid | a = 1/(1+exp(−z)), f′(z) = a(1−a) |
| Tanh | a = tanh(z), f′(z) = 1−a² |
| ReLU | a = max(0,z), derivata 1 per z>0 e 0 per z≤0 |
| Softmax | exp(zᵢ−max z) / Σ exp(zⱼ−max z) |
| MSE | media (aᵢ−yᵢ)² |
| BCE | media −[y ln(a)+(1−y)ln(1−a)], calcolata in forma stabile dai logits |
| CE | −Σ yᵢ ln(aᵢ), calcolata dai logits softmax |
| Gradiente del peso | ∂L/∂wᵢ = δ · aᵢ precedente |
| SGD | θ ← θ − η · media del gradiente di batch |
| Accuracy | classificazioni corrette / numero di campioni (binario soglia 0,5 predefinita) |
| Precision e recall | TP/(TP+FP) e TP/(TP+FN) |
| F1 | 2 · precision · recall / (precision+recall), se definita |
| MAE | media degli errori assoluti |
| Standardizzazione | x′=(x−μtrain)/σtrain, feature costanti con divisore 1 |

La classification multiclasse sceglie l'argmax e, in caso di parità, l'indice minore. L'errore del training è calcolato con i parametri finali di ogni epoca. Il test è riservato alla valutazione su richiesta. Il campionamento delle serie di metriche e dei checkpoint è indicato nell'interfaccia.

## Leggere e confrontare i dati

- AND, OR, XOR e NOT sono tabelle logiche minuscole. I preset generati con seed includono dati separabili, cerchi, spirali, regressione lineare e non lineare, dati rumorosi/sbilanciati e cifre sintetiche.
- Per classification 2D il confine mostra la classe prevista per ciascuna cella e il punteggio. Puoi ispezionare riga/colonna con i campi numerici. Il grafico di regressione 1D mostra la curva predetta e le osservazioni.
- Confronta a parità di split, seed e budget. Una differenza tra train e validation può indicare overfitting. Una classe rara può avere recall basso anche quando accuracy è alta.
- L'ablazione temporanea confronta due inferenze; la maschera di training azzera l'uscita e i gradienti incidenti del neurone, preservando i pesi e il bias. L'analisi quantitativa dell'effetto può essere fatta anche sull'intera partizione.

## Salvataggio e accessibilità

Il progetto JSON v1 contiene rete (ID, topologia, maschere e parametri confermati), dataset grezzo, split, normalizzazione, configurazione SGD e riferimento esperimento. All'importazione il file viene validato, quindi mostrato in anteprima. I file possono pesare fino a 10 MiB. Una nuova sessione riutilizza quei parametri; il file conserva i parametri correnti e omette lo stato in corso di SGD e Time Machine. L'autosalvataggio è facoltativo, usa IndexedDB e consente recupero e cancellazione espliciti. Le schede delle attività e le riflessioni si esportano a parte.

I pannelli si adattano allo schermo. Usa Tab per i controlli, Invio o Spazio per attivare i pulsanti, le frecce nelle schede e nei cursori, Esc per chiudere le informazioni. Per i grafici e lo schema sono disponibili valori numerici, tabelle o controlli di ispezione. Sono supportati zoom e ridimensionamento del testo. Le icone offrono spiegazioni senza occupare spazio aggiuntivo nella pagina.

## Riferimenti

- Michael A. Nielsen, *Neural Networks and Deep Learning*, 2015, capitoli 1–2 (reti e backpropagation).
- Ian Goodfellow, Yoshua Bengio, Aaron Courville, *Deep Learning*, MIT Press, 2016, capitoli 5–6 (machine learning e reti feed-forward).
- [Specifica e requisiti](../NEURALLAB_SPEC.md), [architettura](ARCHITECTURE.md), [piano dei test](TEST_PLAN.md).

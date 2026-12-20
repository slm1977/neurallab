# ADR 002 — Rappresentazione numerica

**Stato:** approvato in M0.

## Contesto

Forward, gradienti, tracciamento, snapshot e serializzazione devono condividere una rappresentazione documentata e mantenere la precisione numerica.

## Decisione

Usare `Float64Array` per dati numerici del core. Per un layer con `out` neuroni e `in` ingressi, la matrice W ha forma logica `[out, in]` e memorizza il peso di indice `(j, i)` alla posizione `j * in + i`. Il bias ha forma `[out]`. Le maschere delle connessioni sono `Uint8Array` con lo stesso ordine della matrice W, valori 0 e 1.

Validare forme, ID, valori finiti, maschere e limiti prima di allocare. I layer non di input hanno un bias per neurone. Un arco disattivato ha contributo e gradiente nulli, e il suo peso resta identico durante SGD.

## Conseguenze

L'ordine di iterazione esplicito agevola la riproducibilità, le copie e le verifiche. La rappresentazione esterna JSON conterrà array numerici e dimensioni validate prima della conversione. L'interfaccia arrotonda i valori esclusivamente per mostrarli. I test useranno tolleranze numeriche del capitolo 15.

# ADR 008 — Strumenti di qualità

**Stato:** approvato in M0.

## Contesto

La correttezza matematica, il comportamento del worker e l'accessibilità richiedono verifiche ripetibili durante ogni milestone.

## Decisione

Usare Vitest per test unitari e di integrazione, Playwright per test end-to-end, TypeScript strict per typecheck ed ESLint per lint. Versioni fissate tramite `package-lock.json`, Node.js LTS indicato in `.nvmrc` e installazione riproducibile tramite `npm ci`.

GitHub Actions esegue lint, typecheck, unità, integrazione, build per root e sottopercorso, E2E in Chromium e Firefox e audit npm. I test numerici saranno eseguiti nel core e riferiti agli ID T01–T24 del capitolo 15.

## Conseguenze

L'esecuzione locale usa gli stessi script di CI. Le verifiche dei browser reali, il benchmark e l'audit di accessibilità rimangono criteri progressivi delle milestone. Le configurazioni didattiche riproducibili saranno validate prima di fissare seed e budget definitivi degli esperimenti.

Riferimenti per la configurazione CI [actions/checkout](https://github.com/actions/checkout) e [actions/setup-node](https://github.com/actions/setup-node).

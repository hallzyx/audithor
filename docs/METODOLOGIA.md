# Metodología de Audithor

Pregunta central: **¿qué porcentaje de los ingresos de un agente procede de contrapartes independientes de su dueño?** Solo datos públicos de Hedera (Mirror Node). Scoring por **reglas** (sin aprendizaje automático); puede producir falsos positivos y falsos negativos. Cada informe declara los umbrales usados (`thresholds`) y sus límites (`limits.notes`).

## Definiciones

- **Ingreso**: crédito neto a la cuenta auditada en una transacción exitosa, descontando comisiones de red y excluyendo cuentas de sistema (≤ 0.0.1000) y recompensas de staking. Se prorratea entre las cuentas que enviaron valor. Un pago x402 (tx pagada por el facilitador) se atribuye al cliente que transfirió, no al facilitador.
- **Costo**: débito neto hacia cuentas **no vinculadas**, más las comisiones de red que paga la cuenta. Las transferencias a cuentas vinculadas o circulares se informan como movimientos internos.
- **Aportes del dueño**: transferencias directas del creador o de cuentas declaradas del dueño. No cuentan como ingresos.
- **Activo principal**: el activo (HBAR o token HTS) con más transacciones de ingreso. Los porcentajes se calculan sobre él.
- **Cuenta concentradora (hub)**: fondea a ≥ `signals.hubMinDistinctRecipients` cuentas distintas en sus últimas 100 transacciones, o está en `knownHubs` (facilitadores x402 de testnet). No genera vínculos (si no, todos los usuarios de un faucet parecerían del mismo dueño).

## Dueño

1. Cuenta que creó/fondeó al agente (primer crédito), si no es concentradora.
2. Cuentas con la misma llave pública que el agente (`/accounts?account.publickey=`).
3. Cuentas declaradas por el solicitante.

## Clasificación de cada contraparte (en este orden)

| Clase | Regla | Evidencia |
|---|---|---|
| Vinculado | Es una cuenta del dueño, o comparte llave con el agente/dueño | Tx de creación, cuenta |
| Circular | El agente le pagó antes de que ella le pagara (2 saltos), o el agente aparece en su cadena de fondeo (hasta `maxHops` niveles; p. ej. agente → M → cliente → agente = 3 saltos) | Tx del ciclo |
| Vinculado | Una cuenta del dueño aparece en su cadena de fondeo (hasta `maxHops`) | Tx de fondeo |
| Sin historial (evidencia insuficiente) | Creada ≤ `noHistoryMaxAgeDaysBeforeFirstPayment` días antes de su primer pago y con ≤ `noHistoryMaxCounterparties` contrapartes propias | Pagos |
| No analizada | Se agotó el límite de rastreo (`maxClientsTraced` o presupuesto) | — |
| Tercero | Ninguna de las anteriores | Señales: «Sin fondeo común», «Contraparte con historial propio» |

## Dictamen (valores por defecto de `config/methodology.json`)

| Dictamen | Regla |
|---|---|
| Sin dictamen | 0 ingresos en la ventana (90 días) |
| Sospechoso | vinculados + circulares ≥ 50 %, o circulares ≥ 30 % |
| Verificado | terceros ≥ 80 %, ≥ 3 clientes terceros, mayor cliente ≤ 60 %, ≥ 3 transacciones de ingreso |
| Parcial | el resto |

**Puntaje** (0-100): % de terceros − hasta 20 puntos si el mayor cliente supera el 50 % (lineal hasta 100 %). Sospechoso ≤ 30.

**Recomendación MCP** (`should_pay`): Verificado, o Parcial con puntaje ≥ 60 y vinculados < 20 %.

## Límites operativos

- ≤ 20 páginas de 100 transacciones del agente (si hay más, la ventana efectiva se acorta y se declara).
- ≤ 40 clientes rastreados (por ingreso), ≤ 450 peticiones a Mirror Node, ≤ 45 s por auditoría.
- Origen de fondos: primeros 25 créditos de cada cuenta, hasta 4 fondeadores por nivel y 6 nodos por nivel.

## Límites del método

- Un dueño que usa cuentas sin relación visible en cadena (otra llave, un exchange, otro faucet) no se detecta.
- Vínculos más profundos que `maxHops` o posteriores a los primeros créditos no se detectan.
- Un cliente real que crea una cuenta solo para pagar aparece como «sin historial» (evidencia insuficiente), no como vinculado.
- Las cuentas concentradoras se excluyen del grafo; un dueño que opera un faucet propio con mucha actividad quedaría fuera.

## Calibración

Los umbrales son iniciales. Observación en testnet (2026-12-03): la mayoría de cuentas que reciben pagos x402 vía Blocky402 son pruebas de desarrollo donde el propio agente fondea al comprador (flujo circular de 2 saltos), lo que el método marca como Sospechoso con evidencia enlazada. Ajusta `config/methodology.json` con cuentas reales y de control; cada informe registra los valores usados.

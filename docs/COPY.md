# Audithor · Catálogo de microcopy (español)

Dos voces: **Skald** (formal, nunca bromea) y **Bonk** (guiño de una línea). Variables entre llaves: `{cuenta}`, `{pct}`, `{n}`, `{tema}`, `{seq}`, `{fecha_ini}`, `{fecha_fin}`, `{dias}`, `{ens}`, `{precio}`.

Regla rápida: si hay dinero, certificado, evidencia o una cuenta de terceros de por medio → **Skald**.

## 1. Marca
| Uso | Texto |
|---|---|
| Lema | Los hechos se graban en piedra. A los que fingen, les cae el martillo. |
| Lema corto | Los hechos se graban en piedra. |
| Descripción (Skald) | Audithor audita a agentes de IA en Hedera: separa los ingresos de terceros de los flujos circulares y graba el dictamen en una piedra rúnica verificable. |
| Bio redes (Bonk) | El Thing de los agentes de IA. ¿Wash trading? Bonk. |

## 2. Navegación y botones
| Clave | Texto |
|---|---|
| `cta.audit` | Auditar |
| `cta.audit_agent` | Auditar un agente |
| `cta.auditing` | Juzgando… |
| `cta.view_evidence` | Ver evidencias |
| `cta.view_stone` | Ver piedra rúnica |
| `cta.verify_hashscan` | Verificar en HashScan |
| `cta.copy` / `cta.copied` | Copiar / Copiado |
| `cta.share_stone` | Compartir piedra |
| `cta.download_cert` | Descargar certificado |
| `cta.claim_name` | Reclamar nombre rúnico |
| `cta.pay` | Pagar {precio} y auditar |
| `cta.retry` | Reintentar |
| `cta.back_home` | Volver al Thing |
| `nav.hall` | Salón de Piedras |
| `nav.mcp` | Consulta MCP |
| `toggle.sound` | Sonido de dictamen |

## 3. Formulario de cuenta
| Clave | Texto |
|---|---|
| `input.label` | Cuenta Hedera del agente |
| `input.placeholder` | 0.0.4519027 |
| `input.hint` (Bonk) | Pega una cuenta. Que hablen las piedras. |
| `input.hint_skald` | Formato shard.realm.num, p. ej. 0.0.4519027. |
| `err.format` | Eso no es una cuenta Hedera. Usa el formato 0.0.12345. |
| `err.not_found` | La cuenta {cuenta} no existe en {red}. Revisa el número y la red. |
| `err.no_history` | La cuenta {cuenta} no tiene ingresos en los últimos {dias} días. No hay nada que juzgar todavía. |

## 4. Proceso (loaders y pasos)
| Paso | Skald | Bonk |
|---|---|---|
| Leer Mirror Node | Leyendo el historial en Mirror Node. | Huginn y Muninn están leyendo… |
| Clasificar | Clasificando {n} transacciones: terceros, vinculadas y circulares. | Separando el trigo de Loki. |
| Dictar | Calculando el dictamen. | El Thing delibera. |
| Pago x402 | Esperando confirmación del pago ({precio}). | — (siempre Skald) |
| Grabar HCS | Grabando la piedra en HCS (tema {tema}). | Cincel en mano. |
| ENS | Registrando el nombre rúnico {ens}. | Tallando tu nombre. |

## 5. Dictámenes
| Dictamen (texto oficial) | Escena | Skald (UI, certificado, API) | Bonk (animación, redes, toast) |
|---|---|---|---|
| **Verificado** | Grabado | Dictamen: Verificado. El {pct} % de los ingresos de los últimos {dias} días procede de terceros sin vínculo detectable con el dueño. | Grabado en piedra. |
| **Parcial** | Grieta | Dictamen: Parcial. El {pct} % de los ingresos procede de terceros; el resto pasa por cuentas vinculadas al dueño. Revisa las {n} contrapartes marcadas. | La piedra aguanta, pero tiene grieta. |
| **Sospechoso** | Bonk | Dictamen: Sospechoso. El {pct_circ} % de los ingresos retorna al origen en {saltos} saltos o menos (flujo circular). Solo el {pct} % procede de terceros independientes. | ¿Wash trading? Bonk. |

Alternativas Bonk (redes, sin nombrar cuentas de terceros): «El martillo siempre vuelve. Tu dinero también.» · «Loki firmó desde cinco wallets. Las cinco eran Loki.» · «Si el dinero da la vuelta al mundo y vuelve a casa, no es comercio: es Mjölnir.»

Etiquetas de clasificación (chips): **Tercero** · **Vinculado** · **Circular** · **Congelada**.
Señales (tabla de evidencias, Skald): «Sin fondeo común» · «Retorna al origen en {saltos} saltos ({min} min)» · «Fondeada por el dueño el {fecha}» · «Contraparte con historial propio» · «Pago x402 de servicio».

## 6. Piedra-certificado (Skald, texto completo)
```
PIEDRA RÚNICA · N.º {seq}
{ens}
Dictamen: {dictamen}

Se examinaron {n} transacciones de la cuenta {cuenta} entre el {fecha_ini} y el {fecha_fin}.
El {pct} % de los ingresos procede de terceros sin vínculo detectable con el dueño;
el {pct_vinc} % procede de cuentas vinculadas o de flujos circulares.

Grabada en Hedera Consensus Service · tema {tema} · secuencia #{seq}
Hash del informe: {hash}
Verificable en: https://hashscan.io/{red}/topic/{tema}
Emitida el {fecha_emision} (UTC) por Audithor. Este dictamen describe flujos de fondos observables
en la cadena durante la ventana indicada; no es una afirmación sobre la intención de ninguna persona.
```
Etiquetas de campos: Cuenta · Grabada en HCS · Hash · Ventana · Fecha · Terceros · Vinculados.

## 7. Toasts
| Tipo | Título | Mensaje |
|---|---|---|
| éxito | Piedra grabada en HCS | Tema {tema} · secuencia #{seq}. |
| éxito | Nombre rúnico registrado | {ens} ya apunta a tu piedra. |
| éxito | Copiado | El hash está en tu portapapeles. |
| aviso | Historial incompleto | Mirror Node devolvió {dias_ok} de {dias} días. El dictamen indica la ventana real. |
| error | Pago x402 no confirmado | No se cobró nada. Vuelve a intentarlo. |
| error | Mirror Node no respondió | No se cobró nada. Reintenta en unos segundos. |
| error | No se pudo grabar en HCS | El pago quedó registrado; reintentaremos la grabación automáticamente. |
| info (Bonk) | ¿Wash trading? Bonk. | El martillo siempre vuelve. Tu dinero también. |

## 8. Estados vacíos y 404 (Bonk)
| Pantalla | Título | Texto | CTA |
|---|---|---|---|
| Inicio sin auditorías | Aún no hay juicios | Pega una cuenta. Que hablen las piedras. | Auditar un agente |
| Salón de Piedras vacío | El Salón de Piedras está vacío | Aún no hay piedras grabadas. La primera puede ser la tuya. | Auditar un agente |
| Sin evidencias sospechosas | Nada que martillar | Ninguna transacción vuelve al origen. Los cuervos están aburridos. | Ver piedra rúnica |
| Búsqueda sin resultados | Ni rastro | Ninguna piedra lleva ese nombre rúnico. | Auditar esa cuenta |
| 404 | Bonk. Esta piedra no existe. | Ni Huginn ni Muninn encontraron esta página. Puede que la ruta nunca se grabara. | Volver al Thing |
| 500 | El martillo se resbaló | Algo falló de nuestro lado. No se cobró nada. | Reintentar |

## 9. MCP (Heimdall / Bifröst)
| Uso | Texto |
|---|---|
| Badge | MCP · consulta antes de pagar |
| Título sección | Consulta antes de cruzar el puente |
| Descripción (Skald) | Los agentes compradores pueden consultar el dictamen de cualquier cuenta auditada por MCP antes de pagar. La respuesta incluye dictamen, porcentaje de terceros, ventana y enlace a la piedra en HCS. |
| Bonk | Heimdall mira antes de abrir el puente. |
| Descripción de la tool | Devuelve el dictamen de Audithor para una cuenta Hedera: verdict (verified/partial/suspect), third_party_pct, window_days, hcs_topic, hcs_sequence, hashscan_url. |

## 10. Nunca escribir
«estafador», «fraude», «scam», «tramposo», «pillado», «culpable», nombres o handles de personas junto a «Sospechoso», ni Bonk en certificados, informes, emails transaccionales o errores de pago.

# Relatório de conflitos entre fontes clínicas

Gerado em 2026-08-06 a partir do `pacote_fontes_pals`.

Nenhuma divergência abaixo foi resolvida. Não há média, preferência implícita nem
combinação de fontes. Cada divergência está implementada como **regras distintas por
perfil**, e o motor de seleção (`clinical/engine.mjs`) recusa devolver uma regra de um
perfil quando outro foi pedido.

Legenda de status:

| Status | Significado |
|---|---|
| `BLOQUEIA_PUBLICACAO` | A regra não pode ser publicada até decisão institucional documentada. |
| `SEPARAR_POR_PERFIL` | Resolvido estruturalmente: cada organização tem a sua regra, exibida só no seu perfil. |
| `NAO_E_DIVERGENCIA` | Registrado para evitar que alguém "corrija" um dos lados por engano. |

---

## 1. Atropina — dose máxima e dose mínima

**ID:** `conflict-atropine-dose-and-maximum` · **Status:** `SEPARAR_POR_PERFIL`

| | AHA 2025 | ANZCOR 2026 / CREDD |
|---|---|---|
| Dose por kg | 0,02 mg/kg | 20 microgramas/kg |
| Dose máxima | **0,5 mg** (dose única máxima) | **600 microgramas** (0,6 mg) |
| Dose mínima | **0,1 mg** | não declarada |
| Repetição | May repeat once | não declarada |
| Indicação | aumento do tônus vagal **ou bloqueio AV primário** | bradicardia causada por **aumento do tônus vagal** |
| Fonte | doc 02, p. 1, "Doses/Details" | doc 07, p. 3, §2.1; doc 08, p. 7, Table 2 |

**Observação importante:** a dose por kg é numericamente idêntica (0,02 mg/kg = 20 microg/kg).
A divergência real está no **teto** (0,5 mg vs 0,6 mg), na **existência de dose mínima**
(só a AHA declara 0,1 mg) e no **escopo da indicação** (a AHA inclui bloqueio AV primário).

Consequência prática: acima de 25 kg os dois perfis produzem doses diferentes (AHA trava em
0,5 mg; ANZCOR trava em 0,6 mg). Abaixo de 5 kg só o perfil AHA eleva a dose até o piso de 0,1 mg.

**Implementado como:** `aha-2025-atropine-bradycardia` e `anzcor-2026-atropine-bradycardia`.

---

## 2. Adenosina — número de etapas

**ID:** `conflict-adenosine-number-of-steps` · **Status:** `SEPARAR_POR_PERFIL`

| Etapa | AHA 2025 | ANZCOR 2026 |
|---|---|---|
| 1ª | 0,1 mg/kg (máx 6 mg) | 100 microg/kg (máx 6 mg) |
| 2ª | 0,2 mg/kg (máx 12 mg) — "Consider repeat dose" | 200 microg/kg (máx 12 mg por dose única) |
| 3ª | **não existe** | 300 microg/kg (máx 12 mg por dose única) |
| 4ª | **não existe** | 400 microg/kg (máx 12 mg) — **só com orientação especializada** |
| 5ª | **não existe** | 500 microg/kg (máx 12 mg) — **só com orientação especializada** |
| Fonte | doc 03, p. 1, "Doses/Details" | doc 07, p. 4, §1.1 |

As duas primeiras etapas coincidem em valor. O perfil AHA **não deve expor** as etapas 3, 4 e 5.
As etapas 4 e 5 do perfil ANZCOR não são progressão automática: a diretriz condiciona a
"expert advice should be sought". A regra carrega `requiresExpertAdvice: true` nessas etapas
para que a interface não as apresente como continuação natural da 3ª.

**Implementado como:** `aha-2025-adenosine-svt` (2 etapas) e `anzcor-2026-adenosine-svt` (5 etapas, 2 delas travadas).

---

## 3. Cardioversão sincronizada — energia inicial

**ID:** `conflict-cardioversion-initial-energy` · **Status:** `SEPARAR_POR_PERFIL`

| | AHA 2025 | ANZCOR 2026 |
|---|---|---|
| Dose inicial | **0,5–1 J/kg** (faixa) | **1 J/kg** (valor único) |
| Dose seguinte | 2 J/kg se não efetiva | 2 J/kg se necessário |
| Fonte | doc 03, p. 1 | doc 07, p. 4–5, §1.1 e §1.2 |

A AHA declara uma faixa; o ANZCOR declara um ponto. Em uma criança de 12 kg isso é
6–12 J no perfil AHA contra 12 J no perfil ANZCOR. A faixa **não foi colapsada** em um
valor único: a regra AHA guarda `dosePerKgRange: [0.5, 1]`.

O CREDD (doc 08, p. 7) registra "Synchronised cardioversion 1–2 J/kg" atribuindo a APLS e ANZCOR,
o que é consistente com o lado ANZCOR e não pode ser usado para arbitrar o lado AHA.

**Implementado como:** `aha-2025-synchronized-cardioversion`, `anzcor-2026-synchronised-cardioversion-svt`, `anzcor-2026-synchronised-cardioversion-vt`.

---

## 4. Desfibrilação — sequência de energia

**ID:** `conflict-defibrillation-initial-energy` · **Status:** `SEPARAR_POR_PERFIL`

| Choque | AHA 2025 | ANZCOR 2026 |
|---|---|---|
| 1º | **2 J/kg** | **4 J/kg** |
| 2º | 4 J/kg | 4 J/kg |
| Subsequentes | ≥4 J/kg, **máximo 10 J/kg ou dose adulta** | 4 J/kg **até a dose adulta recomendada**, a cada 2 minutos |
| Fonte | doc 01, p. 1, "Shock Energy for Defibrillation" | doc 06, p. 31 §13.2 e p. 33 §15.1 |

Esta é a divergência de maior impacto numérico do pacote: no primeiro choque o perfil
ANZCOR entrega o dobro da energia do perfil AHA. Em 12 kg, 24 J contra 48 J.

Nenhum dos dois documentos numera a "dose adulta" que serve de teto. O ANZCOR acrescenta que
os desfibriladores precisam entregar de 0,5 a 4 J/kg (doc 06, p. 29) e que, havendo níveis
discretos de energia, deve-se escolher o nível mais próximo — o CREDD, por sua vez, arredonda
**para cima** para o próximo nível do aparelho (doc 09, p. 112). Essas três instruções de
arredondamento são de organizações diferentes e não foram unificadas.

**Implementado como:** `aha-2025-defibrillation-vf-pvt` e `anzcor-2026-defibrillation-vf-pvt`.

---

## 5. Bolus de volume — contexto e volume

**ID:** `conflict-fluid-bolus-context-and-volume` · **Status:** `BLOQUEIA_PUBLICACAO`

| Fonte | Volume | Contexto declarado |
|---|---|---|
| AHA 2026 Mock Code (doc 05, p. 22) | **10 a 20 mL/kg** em 5 a 20 minutos | choque séptico, em material de **simulação** |
| ANZCOR 12.2 (doc 06, p. 27, §12.2) | **10 mL/kg** | hipovolemia suspeita como causa da **parada** |
| ANZCOR 12.2 (doc 06, p. 33, §14.2) | **10 mL/kg** | **AESP persistente**, repetido conforme reavaliação |
| CREDD (doc 08, p. 7) | **10 mL/kg** e **20 mL/kg**, duas linhas | hipovolemia |

Nenhuma fonte deste pacote apresenta 10 mL/kg como conduta universal de emergência
pediátrica. Cada declaração vem com um cenário clínico anexo, e as fontes discordam
sobre a faixa (valor fixo de 10 vs faixa de 10–20).

A regra pedida para o aplicativo (`normal-saline-bolus-10mlkg`) foi criada em
`INSTITUCIONAL_DRAFT` com `protocolStatus: "pending_review"`, `notUniversalConduct: true`,
sem limite máximo, sem velocidade e sem repetição — porque nenhum desses campos foi
definido pelo protocolo institucional nem por fonte escolhida e documentada.

**Bloqueio:** a regra não pode ser publicada enquanto a instituição não declarar por escrito
(a) o cenário clínico em que ela aparece, (b) se o valor é 10 ou 10–20 mL/kg e (c) qual fonte
foi escolhida como base. O item deve ser configurável e desativável na interface.

---

## 6. Bicarbonato de sódio — recomendação negativa versus indicação distinta

**ID:** `conflict-sodium-bicarbonate-indication` · **Status:** `BLOQUEIA_PUBLICACAO`

| Fonte | Posição |
|---|---|
| ANZCOR 12.2 (doc 06, p. 29, §12.6) | "ANZCOR suggest that **sodium bicarbonate is not used** in the management of paediatric cardiac arrest." |
| CREDD (doc 08, p. 8) | Bicarbonato de sódio 8,4%, **1 mmol/kg**, 1 mmol/mL, IV — indicação **hiperpotassemia** |

Não é uma contradição direta: são contextos clínicos diferentes (parada versus hiperpotassemia).
Mas um aplicativo que exiba "Bicarbonato — 1 mmol/kg" dentro de uma tela de parada
cardiorrespiratória estaria, na prática, contrariando o ANZCOR.

O ANZCOR acrescenta que a revisão de 2025 sobre parada associada a hiperpotassemia encontrou
**evidência insuficiente** para recomendar a favor ou contra — ou seja, nem o cruzamento dos
dois contextos está resolvido na literatura.

**Bloqueio:** o bicarbonato só pode aparecer atrelado a uma indicação explícita. É proibido
listá-lo em uma categoria genérica de parada ou "distúrbios metabólicos" sem o contexto.

---

## 7. Gluconato de cálcio — unidade de dose

**ID:** `conflict-calcium-gluconate-unit` · **Status:** `BLOQUEIA_PUBLICACAO`

A única fonte do pacote que dosa gluconato de cálcio é o CREDD (doc 08, p. 8), e ele dosa em
**mmol/kg**: 0,11 mmol/kg, concentração final 0,2 mmol/mL, máximo 4,5 mmol (= 20 mL a 10%).

Nenhuma fonte deste pacote declara dose de gluconato de cálcio em mg/kg. Converter mmol para mg
exige a massa molar do sal e a definição de qual sal e qual apresentação — é uma inferência
clínica, não uma conversão aritmética, e por isso **não foi feita**.

**Bloqueio:** a regra em mg/kg precisa ser definida pela farmácia da instituição a partir da
apresentação brasileira disponível, e registrada como fonte institucional própria.

---

## 8. Adrenalina/epinefrina — mesma dose, unidades diferentes

**ID:** `conflict-epinephrine-dose-unit` · **Status:** `NAO_E_DIVERGENCIA`

| | AHA 2025 | ANZCOR 2026 |
|---|---|---|
| Dose | 0,01 mg/kg | 10 microgramas/kg |
| Máximo | 1 mg | 1 mg (dose única) |

0,01 mg/kg e 10 microg/kg são **o mesmo valor**. Está registrado aqui para que ninguém
"harmonize" um dos lados achando que há erro, e porque a diferença de unidade é um risco real
de erro de dose de fator 1000 na interface: a mesma tela não deve alternar entre mg e microgramas
sem rótulo explícito.

Cada perfil preserva a unidade **como escrita na sua fonte**. A conversão só acontece dentro do
motor de cálculo, por uma tabela de fatores explícita e testada (`UNIT_FACTORS` em `engine.mjs`).

---

## 9. Adrenalina — intervalo de repetição (divergência interna ao ANZCOR)

**ID:** `conflict-anzcor-epinephrine-interval` · **Status:** `BLOQUEIA_PUBLICACAO`

O mesmo documento (doc 06) declara o intervalo de quatro maneiras:

| Página | Seção | Texto |
|---|---|---|
| 27 | 12.3 | "every second loop (i.e. **every 3 to 5 minutes**) of the PALS pathway" |
| 28 | 12.3 | "administration at **intervals of 4 minutes** (or every second loop of the PALS pathway) continues" |
| 32 | 14.1 | "repeated adrenaline (epinephrine) **every 3 to 5 minutes**" |
| 33 | 14.2 | "adrenaline (epinephrine) 10 mcg/kg IV or IO **every 4 minutes**" |

As quatro afirmações estão preservadas em `timingStatements` na regra
`anzcor-2026-adrenaline-cardiac-arrest`. Não foi escolhido um intervalo, não foi calculada
uma média e nenhuma delas foi descartada.

**Bloqueio:** a instituição precisa escolher qual texto o aplicativo exibe, ou exibir os dois
ancorados em "a cada segundo ciclo".

---

## 10. Via aérea — fórmulas do protótipo sem lastro nas fontes

**ID:** `conflict-airway-formulas-vs-prototype` · **Status:** `BLOQUEIA_PUBLICACAO`

Única fonte de equipamento no pacote: CREDD, doc 08, p. 9, Table 3.

| Item | Protótipo atual | CREDD (doc 08, p. 9) | Situação |
|---|---|---|---|
| Tubo **sem** cuff | idade/4 + 4 | **Age/4 + 4.0** (≥ 1 ano) | ✅ confere |
| Tubo **com** cuff | idade/4 + 3,5 | **não existe fórmula** | ❌ sem fonte |
| Profundidade | diâmetro do tubo × 3 | **Age/2 + 12** (lábios), **Age/2 + 15** (narinas) | ❌ fórmula diferente |
| Dreno torácico | faixas próprias por peso | **4 × tubo sem cuff** | ❌ método diferente |
| Cateter central | faixas próprias por peso | **não existe** | ❌ sem fonte |
| Lâmina | faixas próprias por idade | tabelado por peso, sem fórmula | ❌ método diferente |
| LMA | ausente | faixas por peso (< 5 kg = 1 … 51–70 kg = 4) | ausente no app |

Verificação em 12 kg (CREDD doc 09, p. 112): tubo microcuff **4,5 mm**, lâmina **2**,
lábios **12 cm**, narinas **15 cm**, LMA **2**, NG **8–10 Fr**, dreno **12–16 Fr**.
O protótipo, com 2 anos e 4 meses, calcula tubo com cuff 4,1 mm e profundidade 12,2 cm — perto,
mas por um caminho que nenhuma fonte deste pacote sustenta.

**Bloqueio:** a tela de via aérea não pode ser publicada com as fórmulas atuais. Ou se adota a
Table 3 do CREDD com atribuição, ou a instituição documenta a própria fonte.

---

## 11. Causas reversíveis — listas diferentes com nomes parecidos

**ID:** `conflict-reversible-causes-list` · **Status:** `SEPARAR_POR_PERFIL`

| | AHA 2025 | ANZCOR 2026 |
|---|---|---|
| Nome | "Reversible Causes" | "4Hs and 4Ts" |
| Itens | **11** (6 H + 5 T) | **10**, apesar do nome sugerir 8 |
| Onde | doc 01, p. 1, quadro do algoritmo | doc 06, p. 32, §14.2, em texto corrido |

Os conjuntos não coincidem. Só o ANZCOR cita **hipertermia**, **hipocalcemia** e
**embolia gasosa**; só a AHA cita **hipoglicemia**, **trombose coronariana** e separa
**trombose pulmonar** de embolia. A AHA fala em hipo/hiper**calemia**, o ANZCOR só em
hiper**potassemia**. E o ANZCOR chama o conjunto de "4Hs and 4Ts" mas enumera dez itens
— o nome não fecha com a própria lista.

Nenhuma das duas foi corrigida, completada com a outra nem reordenada. O aplicativo
exibe hoje a lista da AHA (6 H e 5 T), que é a do perfil `AHA_2025`.

**Implementado como:** `aha-2025-reversible-causes` e `anzcor-2026-reversible-causes`.

---

## 12. Naloxona — duas estratégias de dose, não um erro

**ID:** `conflict-naloxone-dose-strategy` · **Status:** `BLOQUEIA_PUBLICACAO`

| | CREDD (doc 08, p. 8) | UpToDate (tópico de intoxicação opioide, p. 14 e tabela 6) |
|---|---|---|
| Indicação escrita | "Opioid reversal" | Coma profundo e depressão respiratória por intoxicação opioide |
| Dose | **10 microg/kg** (0,01 mg/kg) | **0,1 mg/kg** (< 20 kg), **2 mg fixos** (> 20 kg) |
| Máximo por dose | **400 microg** | **2 mg** |
| Concentração | 400 microg/mL | 0,4 mg/mL, com diluição a 0,04 mg/mL para titular |
| Repetição | a cada 2–3 min | a cada poucos minutos; > 10 mg cumulativos na primeira meia hora dificilmente ajudam |
| Estratégia | dose baixa única | reversão plena, com esquema separado de titulação para adolescente com suspeita de dependência |

**Fator de 10 entre as duas — e as duas estão certas no que se propõem.** O CREDD dosa
para reverter sem precipitar abstinência; o UpToDate dosa para reverter apneia e coma, e
traz separadamente o esquema incremental (0,04 a 0,08 mg por dose, titulado até
frequência respiratória ≥ 12) justamente para o cenário em que a abstinência é o risco.

Não é uma divergência que se resolva escolhendo o número maior ou o menor: **depende de
quem é o paciente.** Uma criança pequena apneica por opioide e um adolescente com
dependência conhecida que respira sozinho recebem doses que diferem por mais de uma
ordem de grandeza, nas duas fontes.

**Correção de um registro anterior deste relatório.** A seção 13 marcava a naloxona do
protótipo (0,1 mg/kg, máx 2 mg) como "❌ 10× a dose do CREDD". A comparação estava certa,
a conclusão não: naquele momento o CREDD era a única fonte do pacote, e o valor do
protótipo aparecia sem procedência. Com o UpToDate, o valor tem fonte e reproduz a
conduta dele exatamente — inclusive acima de 20 kg, onde o teto de 2 mg faz a fórmula por
kg coincidir com a dose fixa. A linha da seção 13 foi corrigida.

**Bloqueio:** o aplicativo não pode exibir "Naloxona" com um número só. Precisa da
indicação atrelada e, se as duas estratégias forem oferecidas, de perfis separados —
nunca de uma dose média entre elas.

**Implementado como:** `credd-naloxone-opioid-reversal` (INSTITUCIONAL_DRAFT) e
`uptodate-2026-naloxone-opioid-intoxication` (UPTODATE_2026).

---

## 13. Flumazenil — dose por kg e teto cumulativo

**ID:** `conflict-flumazenil-dose-and-cumulative-limit` · **Status:** `BLOQUEIA_PUBLICACAO`

| | CREDD (doc 08, p. 8) | UpToDate (intoxicação p. 11; drug information p. 4 e 5) |
|---|---|---|
| Dose inicial | **5 microg/kg** (0,005 mg/kg) | **0,01 mg/kg** (10 microg/kg) |
| Máximo por dose | **200 microg** | **0,2 mg** (200 microg) |
| Teto cumulativo | **2 mg** | **1 mg**, ou 0,05 mg/kg — o menor |
| Repetição | a cada 60 s | a cada 1 min; até quatro repetições de 0,005 a 0,01 mg/kg |
| Concentração | 100 microg/mL | não declarada |

**Concordam no teto por dose (200 microg) e divergem em dois pontos:** a dose inicial por
kg (fator de 2) e o teto cumulativo, onde o CREDD permite o dobro. Curiosamente, a dose de
**repetição** do UpToDate (0,005 a 0,01 mg/kg) engloba o valor inicial do CREDD — o que
sugere estratégias com pontos de partida diferentes, não desacordo sobre a faixa útil.

O UpToDate diz a mesma coisa em três lugares — tópico de intoxicação, drug information para
intoxicação e drug information para reversão de sedação procedural. As três redações do teto
cumulativo estão preservadas na regra, sem escolha entre elas.

**Correção de um registro anterior deste relatório.** A seção 14 marcava o flumazenil do
protótipo (0,01 mg/kg, máx 0,2 mg) como "❌ 2× a dose do CREDD, sem fonte". A comparação
estava certa, a conclusão não — pelo mesmo motivo da naloxona: o CREDD era a única fonte
disponível. O valor do protótipo reproduz o UpToDate exatamente. A linha foi corrigida.

**O que continua faltando no protótipo, e é mais grave que a dose.** As fontes são
enfáticas em pontos que a tela não mostra:

- O flumazenil **não reverte de forma consistente a depressão respiratória** causada por
  overdose de benzodiazepínico. Um antídoto listado numa calculadora de emergência sem essa
  frase sugere uma segurança que ele não dá.
- Contraindicações que vão além do alerta atual do protótipo: ingestão desconhecida,
  benzodiazepínico usado para condição ameaçadora à vida (pressão intracraniana, estado de
  mal epiléptico), convulsão presenciada ou suspeitada, e uso como parte de "coma cocktail".
- Ressedação é esperada — a meia-vida do flumazenil é menor que a dos benzodiazepínicos de
  ação longa.

**Bloqueio:** a instituição precisa escolher entre 5 e 10 microg/kg e entre 1 e 2 mg de teto
cumulativo, e a tela precisa carregar as contraindicações antes de mostrar qualquer número.

**Implementado como:** `credd-flumazenil-benzodiazepine-reversal` (INSTITUCIONAL_DRAFT) e
`uptodate-2026-flumazenil-benzodiazepine-reversal` (UPTODATE_2026).

---

## 14. Divergências entre o protótipo atual e as fontes

**Status:** `BLOQUEIA_PUBLICACAO` para toda linha marcada ❌

Esta seção não é um conflito entre fontes — é o resultado de conferir os valores fictícios que
já estão em `src/Calculadora_Pediatrica.dc.html` contra o pacote. É o que precisa ser corrigido
antes de qualquer uso.

| Fármaco (protótipo) | Valor no protótipo | Fonte do pacote | Situação |
|---|---|---|---|
| Adrenalina PCR | 0,01 mg/kg, máx 1 mg, 0,1 mg/mL | AHA doc 01 | ✅ confere |
| Amiodarona (dose) | 5 mg/kg, máx 300 mg | AHA doc 01 | ✅ confere |
| Amiodarona (concentração) | 50 mg/mL (ampola pura) | CREDD: diluir em glicose 5% para **10 mg/mL** | ⚠️ volume 5× menor que o do CREDD |
| Adenosina | 0,1 → 0,2 mg/kg, 3 mg/mL | AHA doc 03; CREDD confirma 3 mg/mL sem diluir | ✅ confere |
| Glicose 10% | 2 mL/kg, 0,1 g/mL | CREDD doc 08 p. 7 | ✅ confere |
| Gluconato de cálcio | **50 mg/kg**, máx 2 g, 100 mg/mL | CREDD dosa em **0,11 mmol/kg** | ❌ dose sem fonte |
| Bicarbonato | 1 mEq/kg, **máx 50 mEq** | CREDD: 1 mmol/kg, **sem máximo declarado** | ❌ máximo sem fonte |
| Midazolam sedação | 0,1 mg/kg, máx 5 mg, **5 mg/mL** | CREDD: **0,15 mg/kg**, máx 10 mg, **diluir a 1 mg/mL** | ❌ dose e concentração |
| Midazolam convulsão | 0,2 mg/kg, máx 10 mg, 5 mg/mL | CREDD IM: 0,2 mg/kg, 5 mg/mL, 10 mg | ✅ confere (via IM) |
| Fentanil | 1 microg/kg, máx 50, **50 microg/mL** | CREDD sedação: **2–5** microg/kg, máx 100, **10 microg/mL** | ❌ dose, máximo e concentração |
| Cetamina | 1 mg/kg, máx 100 mg, **50 mg/mL** | CREDD: **1–2 mg/kg**, máx **200 mg**, **10 mg/mL** | ❌ máximo e concentração |
| Cetamina (indução) | 1,5 mg/kg, máx 150 mg, 50 mg/mL | idem acima | ❌ idem |
| Rocurônio | **1 mg/kg** | CREDD: **1,2 mg/kg** | ❌ dose |
| Naloxona | **0,1 mg/kg**, máx **2 mg** | UpToDate: **0,1 mg/kg** (< 20 kg), máx 2 mg · CREDD: 10 microg/kg | ✅ confere com o UpToDate (ver conflito 12) |
| Flumazenil | **0,01 mg/kg**, máx 0,2 mg | UpToDate: **0,01 mg/kg**, máx 0,2 mg · CREDD: 5 microg/kg | ✅ confere com o UpToDate; faltam as contraindicações (conflito 13) |
| Desfibrilação | 2 / 4 / 4–10 J/kg, teto 200 J | AHA doc 01 | ✅ confere com AHA (não com ANZCOR) |
| Cardioversão | 0,5–1 / 2 J/kg | AHA doc 03 | ✅ confere com AHA (não com ANZCOR) |
| Atropina | **ausente** | AHA doc 02 e ANZCOR doc 07 | ⚠️ falta no app |
| Lidocaína | **ausente** | AHA doc 01 e ANZCOR doc 06 | ⚠️ falta no app |

O **flumazenil** saiu desta lista pelo mesmo caminho da naloxona: com os dois documentos do
UpToDate, o valor do protótipo passou a ter fonte e reproduz aquela conduta. O que resta não é
erro de dose — é a ausência das contraindicações na tela. Ver o conflito 13.

A **naloxona** saiu desta lista. Ela estava marcada aqui como erro de 10×; com o tópico do
UpToDate, o valor do protótipo passou a ter fonte e reproduz aquela conduta. O que resta não
é erro de dose, é ausência de indicação na tela — ver o conflito 12.

---

## Resumo

| ID do conflito | Status | Regras afetadas |
|---|---|---|
| `conflict-atropine-dose-and-maximum` | SEPARAR_POR_PERFIL | `aha-2025-atropine-bradycardia`, `anzcor-2026-atropine-bradycardia` |
| `conflict-adenosine-number-of-steps` | SEPARAR_POR_PERFIL | `aha-2025-adenosine-svt`, `anzcor-2026-adenosine-svt` |
| `conflict-cardioversion-initial-energy` | SEPARAR_POR_PERFIL | `aha-2025-synchronized-cardioversion`, `anzcor-2026-synchronised-cardioversion-svt`, `anzcor-2026-synchronised-cardioversion-vt` |
| `conflict-defibrillation-initial-energy` | SEPARAR_POR_PERFIL | `aha-2025-defibrillation-vf-pvt`, `anzcor-2026-defibrillation-vf-pvt` |
| `conflict-fluid-bolus-context-and-volume` | BLOQUEIA_PUBLICACAO | `normal-saline-bolus-10mlkg`, `anzcor-2026-fluid-bolus-hypovolaemia` |
| `conflict-sodium-bicarbonate-indication` | BLOQUEIA_PUBLICACAO | `anzcor-2026-sodium-bicarbonate-cardiac-arrest`, `credd-sodium-bicarbonate-hyperkalaemia` |
| `conflict-calcium-gluconate-unit` | BLOQUEIA_PUBLICACAO | `credd-calcium-gluconate` |
| `conflict-epinephrine-dose-unit` | NAO_E_DIVERGENCIA | `aha-2025-epinephrine-cardiac-arrest`, `anzcor-2026-adrenaline-cardiac-arrest` |
| `conflict-anzcor-epinephrine-interval` | BLOQUEIA_PUBLICACAO | `anzcor-2026-adrenaline-cardiac-arrest` |
| `conflict-airway-formulas-vs-prototype` | BLOQUEIA_PUBLICACAO | `credd-airway-equipment` |
| `conflict-reversible-causes-list` | SEPARAR_POR_PERFIL | `aha-2025-reversible-causes`, `anzcor-2026-reversible-causes` |
| `conflict-naloxone-dose-strategy` | BLOQUEIA_PUBLICACAO | `credd-naloxone-opioid-reversal`, `uptodate-2026-naloxone-opioid-intoxication` |
| `conflict-flumazenil-dose-and-cumulative-limit` | BLOQUEIA_PUBLICACAO | `credd-flumazenil-benzodiazepine-reversal`, `uptodate-2026-flumazenil-benzodiazepine-reversal` |

Nenhuma regra deste pacote está com `protocolStatus: "approved"`.

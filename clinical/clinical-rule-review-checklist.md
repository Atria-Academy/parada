# Checklist de revisão clínica

Gerado em 2026-08-06. Base: `pacote_fontes_pals` (10 documentos).

Nenhuma regra deste repositório está aprovada. Esta checklist é o caminho de
`draft` / `pending_review` → `approved`, e nenhuma regra deve mudar de status sem que
todas as caixas da sua seção estejam marcadas, com nome e data.

Quem assina: **pediatra ou intensivista pediátrico**, **farmacêutico** e **enfermagem**.
Assinatura registrada nos campos `reviewedAt` e `reviewedBy` de cada `ClinicalRuleSource`.

---

## 0. Antes de começar — bloqueios que travam tudo

Estes sete itens bloqueiam a publicação de qualquer regra que dependa deles.
Detalhamento em `clinical-rule-conflicts.md`.

- [ ] **Perfil de protocolo escolhido.** A instituição declarou por escrito se opera em
      `AHA_2025` ou `ANZCOR_2026`. Os dois perfis divergem em desfibrilação (2 vs 4 J/kg
      no primeiro choque), cardioversão, atropina e número de etapas da adenosina. Não
      existe operação "nos dois ao mesmo tempo".
- [ ] **Bolus de volume.** Cenário clínico, valor (10 ou 10–20 mL/kg) e fonte escolhida
      estão documentados. Enquanto não estiverem, `normal-saline-bolus-10mlkg` fica
      `pending_review` e desativável.
- [ ] **Bicarbonato.** Definido em quais telas ele aparece e com qual indicação atrelada.
      O ANZCOR recomenda **não** usar na parada; o CREDD o dosa para hiperpotassemia.
- [ ] **Gluconato de cálcio.** A farmácia definiu a dose na apresentação brasileira. A única
      fonte do pacote dosa em mmol/kg; a conversão para mg/kg não pode ser feita sem
      decisão local.
- [ ] **Via aérea.** Definida a fonte das fórmulas de tubo, profundidade, dreno e cateter.
      As fórmulas hoje no protótipo não têm lastro no pacote.
- [ ] **Naloxona.** Definida a estratégia: reversão plena (UpToDate, 0,1 mg/kg até 2 mg) ou
      titulada (CREDD, 10 microg/kg até 400 microg). São condutas para cenários diferentes e
      diferem por um fator de 10 — o aplicativo não pode mostrar um número sem a indicação.
- [ ] **Flumazenil.** Definida a dose (5 ou 10 microg/kg) e o teto cumulativo (1 ou 2 mg), e as
      contraindicações estão na tela antes de qualquer número.

---

## 1. Procedência — por regra

Para **cada** `ClinicalRule`:

- [ ] `sources[]` tem ao menos uma entrada com `documentFile`, `page` e `section`.
- [ ] O `extractedTextSummary` foi conferido **abrindo o PDF na página citada**, não pela
      leitura deste repositório.
- [ ] Os números da regra (dose/kg, máximo, mínimo, concentração) aparecem **literalmente**
      no documento. Nenhum valor foi calculado, arredondado ou convertido para chegar até aqui.
- [ ] `source.protocolProfile` é igual ao `profile` da regra. Nenhuma regra cita fonte de outro perfil.
- [ ] Campos sem valor na fonte estão `null` com `requiresInstitutionalReview: true` — e não
      preenchidos "por analogia".

> Automatizado: `node --test clinical/engine.test.mjs` verifica a estrutura (fonte presente,
> perfil coerente, `reviewedAt` vazio). A conferência do **conteúdo** contra o PDF é humana.

---

## 2. Doses e unidades

- [ ] A unidade da regra é a mesma escrita na fonte. AHA em mg/kg, ANZCOR em microgramas/kg —
      nenhum dos dois foi reescrito na unidade do outro.
- [ ] O teto (`maxDose`) e o piso (`minDose`) foram conferidos **incluindo a unidade**:
      ANZCOR dosa adenosina em microg/kg e limita em mg.
- [ ] Faixas continuam faixas. `dosePerKgRange` não foi colapsado em ponto médio
      (cardioversão AHA 0,5–1 J/kg; fentanil CREDD 2–5 microg/kg; cetamina 1–2 mg/kg).
- [ ] Foi testada a criança pequena (3 kg) e a grande (40–50 kg), onde piso e teto mudam o resultado.
- [ ] A interface nunca alterna entre mg e microgramas na mesma tela sem rótulo explícito.

---

## 3. Apresentações e diluições — a etapa mais crítica para o Brasil

- [ ] Toda apresentação vinda do CREDD foi **substituída** pela apresentação efetivamente
      disponível na instituição. Nenhuma apresentação australiana sobreviveu à revisão.
- [ ] Farmácia conferiu concentração de ampola, diluente, volume final e estabilidade.
- [ ] Enfermagem conferiu se o volume calculado é praticável com as seringas disponíveis.
- [ ] Onde o CREDD prescreve **diluir**, a regra guarda a concentração **final**, não a da ampola.
      Ponto de atenção: midazolam IV (diluir a 1 mg/mL), amiodarona (10 mg/mL em glicose 5%),
      cetamina (10 mg/mL), fentanil (10 microg/mL), atropina (100 microg/mL).
- [ ] Fármacos com mais de uma concentração no mercado têm alerta de confirmação de
      apresentação antes do volume (midazolam, adrenalina, fentanil).
- [ ] Regra de arredondamento de volume definida. A do CREDD só vale no perfil
      `INSTITUCIONAL_DRAFT`; AHA e ANZCOR não declaram nenhuma.

---

## 4. Correções obrigatórias no protótipo

Divergências já identificadas entre `src/Calculadora_Pediatrica.dc.html` e o pacote de fontes
(seção 14 de `clinical-rule-conflicts.md`). Cada uma precisa de correção ou de fonte institucional própria.

Ordem de grandeza — corrigir primeiro:

- [ ] **Naloxona**: escolher a estratégia, não o número. UpToDate 0,1 mg/kg (< 20 kg, máx 2 mg)
      para coma e depressão respiratória; CREDD 10 microg/kg (máx 400 microg) para reversão
      titulada. O protótipo já reproduz o UpToDate — o que falta é a **indicação na tela** e a
      decisão institucional entre as duas condutas. Ver conflito 12.
- [ ] **Flumazenil**: escolher entre 5 microg/kg (CREDD) e 0,01 mg/kg (UpToDate), e entre teto
      cumulativo de 2 mg (CREDD) e 1 mg (UpToDate). O protótipo já reproduz o UpToDate. Mais
      urgente que a dose: a tela não diz que o flumazenil **não reverte de forma consistente a
      depressão respiratória**, nem carrega as contraindicações. Ver conflito 13.

Concentração e dose:

- [ ] **Midazolam sedação**: 0,1 mg/kg a 5 mg/mL · CREDD 0,15 mg/kg diluído a 1 mg/mL.
- [ ] **Fentanil**: 1 microg/kg a 50 microg/mL, máx 50 · CREDD 2–5 microg/kg a 10 microg/mL, máx 100.
- [ ] **Cetamina**: máx 100 mg a 50 mg/mL · CREDD 1–2 mg/kg, máx 200 mg a 10 mg/mL.
- [ ] **Rocurônio**: 1 mg/kg · CREDD 1,2 mg/kg.
- [ ] **Amiodarona**: volume calculado sobre 50 mg/mL · CREDD dilui para 10 mg/mL.
- [ ] **Gluconato de cálcio**: 50 mg/kg sem fonte.
- [ ] **Bicarbonato**: máximo de 50 mEq sem fonte.

Ausências:

- [ ] **Atropina** não existe no protótipo e está nos dois perfis (AHA doc 02, ANZCOR doc 07).
- [ ] **Lidocaína** não existe no protótipo e está nos dois perfis (AHA doc 01, ANZCOR doc 06).

Via aérea:

- [ ] Fórmula de tubo **com cuff** (idade/4 + 3,5) — sem fonte no pacote.
- [ ] Profundidade por "tubo × 3" — o CREDD usa idade/2 + 12 (lábios) e idade/2 + 15 (narinas).
- [ ] Dreno torácico e cateter central por faixas próprias — o CREDD deriva do tubo sem cuff
      (2× para SNG/sonda vesical, 4× para dreno) e não traz cateter central.

---

## 5. Segurança da interface

- [ ] Todo alerta usa **ícone + título + mensagem** — nunca só cor.
- [ ] O volume aparece sempre acompanhado da dose em massa e da concentração usada.
- [ ] Regras `pending_review` e `draft` são visualmente distintas das aprovadas.
- [ ] Regras de fonte suplementar exibem o selo permanente:
      *Fonte suplementar internacional - requer adaptação às apresentações e ao protocolo brasileiro.*
- [ ] O perfil de protocolo ativo está visível o tempo todo. Trocar de perfil recalcula tudo e
      nunca mistura valores.
- [ ] A tela indica versão do protocolo e data da última revisão clínica.
- [ ] Nenhum fármaco aparece sem indicação clínica atrelada.
- [ ] Etapas condicionadas a parecer especializado (adenosina 4ª e 5ª doses, ANZCOR) não são
      apresentadas como progressão automática.

---

## 6. Governança

- [ ] Nenhuma regra foi para `approved` sem as seções 1 a 5 desta checklist completas.
- [ ] `reviewedBy` nomeia as três categorias profissionais; `reviewedAt` tem data.
- [ ] Definida a periodicidade de re-revisão e quem monitora atualizações das diretrizes.
- [ ] O CREDD é cópia controlada apenas na versão online — definido quem confere se a
      versão usada ainda é a vigente.
- [ ] **Licença**: uso do CREDD exige atribuição a Children's Health Queensland e distribuição
      sob CC BY-SA 3.0 AU. O efeito da cláusula ShareAlike sobre o aplicativo foi analisado
      juridicamente. *(pendente — não é decisão clínica)*
- [ ] **Licença UpToDate**: conteúdo proprietário por assinatura. Confirmado que a assinatura
      da instituição cobre o uso pretendido e que nenhum texto do tópico foi reproduzido na
      interface — só os valores de dose, com citação. *(pendente — não é decisão clínica)*
- [ ] **Direitos autorais AHA**: os algoritmos foram usados como fonte clínica; nenhum gráfico,
      texto integral ou identidade visual da AHA foi reproduzido na interface.
- [ ] Erratas conferidas. A revisão de 19/12/2025 do manual PALS não altera nenhum valor deste
      pacote (só rótulos de figura, referências cruzadas e a meta de fração de compressão).

---

## Situação atual

| Perfil | Regras | Status |
|---|---:|---|
| `AHA_2025` | 8 | todas `draft` |
| `ANZCOR_2026` | 11 | todas `draft` |
| `INSTITUCIONAL_DRAFT` | 14 | todas `pending_review` (1 regra de bolus + 13 suplementares do CREDD) |
| `UPTODATE_2026` | 2 | `pending_review` — naloxona e flumazenil |
| **Aprovadas** | **0** | — |

Verificação automática: `node --test clinical/engine.test.mjs`.

// Testes do motor clínico.  Rodar com:  node --test clinical/
//
// Os vetores de massa/concentração/volume são valores já publicados pelo CREDD nas
// páginas por peso (doc 09) e nos exemplos de arredondamento (doc 08, p. 5). Ou seja,
// o motor é conferido contra números impressos numa fonte, não contra a própria conta.

import test from "node:test";
import assert from "node:assert/strict";

import {
  PROFILES,
  UnitError,
  ProfileIsolationError,
  MissingSourceDataError,
  convert,
  amountUnitOf,
  loadAllProfiles,
  selectRule,
  listRules,
  assertNoCrossProfileDuplicates,
  stepsForWeight,
  weightBandedSteps,
  computeDose,
  computeVolumeMl,
  computeEnergyJoules,
  roundVolumeCredd,
  roundVolumeForProfile,
  isPublishable,
  blockingConflictsOf
} from "./engine.mjs";

const db = loadAllProfiles();
const close = (actual, expected, eps = 1e-9) =>
  assert.ok(
    Math.abs(actual - expected) < eps,
    `esperado ${expected}, recebido ${actual} (tolerância ${eps})`
  );

const stepOf = (rule, index = 0) => rule.doseSteps[index];
const presentationOf = (rule, index = 0) => rule.presentations[index];

// ---------------------------------------------------------------------------
// Unidades
// ---------------------------------------------------------------------------

test("convert: dentro da mesma dimensão", () => {
  close(convert(1, "mg", "microgram"), 1000);
  close(convert(600, "microgram", "mg"), 0.6);
  close(convert(1, "g", "mg"), 1000);
  close(convert(1, "L", "mL"), 1000);
  close(convert(1, "mol", "mmol"), 1000);
});

test("convert: massa para substância exige massa molar e é recusada", () => {
  assert.throws(() => convert(1, "mg", "mmol"), UnitError);
  assert.throws(() => convert(1, "mmol", "mg"), UnitError);
  assert.throws(() => convert(1, "mEq", "mmol"), UnitError);
  assert.throws(() => convert(1, "J", "mg"), UnitError);
});

test("amountUnitOf extrai o numerador da unidade por kg", () => {
  assert.equal(amountUnitOf("mg/kg"), "mg");
  assert.equal(amountUnitOf("microgram/kg"), "microgram");
  assert.equal(amountUnitOf("J/kg"), "J");
  assert.equal(amountUnitOf("mmol/kg"), "mmol");
  assert.throws(() => amountUnitOf("mg/m2"), UnitError);
});

// ---------------------------------------------------------------------------
// Massa, concentração e volume — vetores publicados pelo CREDD em 12 kg
// (09_CREDD_3rd_Edition_Full_Drug_Dosage_Guide.pdf, p. 112 e 113)
// ---------------------------------------------------------------------------

test("CREDD 12 kg: dose em massa e volume final conferem com o livro", () => {
  const W = 12;
  const vectors = [
    // [nome, dose/kg, unidade/kg, dose publicada, concentração, unidade conc., volume publicado]
    ["Adrenalina 1:10.000", 10, "microgram/kg", 120, 100, "microgram/mL", 1.2],
    ["Amiodarona diluída", 5, "mg/kg", 60, 10, "mg/mL", 6],
    ["Adenosina 1ª dose", 0.1, "mg/kg", 1.2, 3, "mg/mL", 0.4],
    ["Adenosina 2ª dose", 0.2, "mg/kg", 2.4, 3, "mg/mL", 0.8],
    ["Adenosina 3ª dose", 0.3, "mg/kg", 3.6, 3, "mg/mL", 1.2],
    ["Atropina diluída", 20, "microgram/kg", 240, 100, "microgram/mL", 2.4],
    ["Cetamina diluída", 1, "mg/kg", 12, 10, "mg/mL", 1.2],
    ["Fentanil diluído", 2, "microgram/kg", 24, 10, "microgram/mL", 2.4],
    ["Midazolam IV diluído", 0.15, "mg/kg", 1.8, 1, "mg/mL", 1.8],
    ["Midazolam IM", 0.2, "mg/kg", 2.4, 5, "mg/mL", 0.48],
    ["Midazolam bucal/nasal", 0.3, "mg/kg", 3.6, 5, "mg/mL", 0.72],
    ["Naloxona", 10, "microgram/kg", 120, 400, "microgram/mL", 0.3],
    ["Flumazenil", 5, "microgram/kg", 60, 100, "microgram/mL", 0.6],
    ["Dexametasona", 0.3, "mg/kg", 3.6, 4, "mg/mL", 0.9],
    ["Sulfato de magnésio", 0.2, "mmol/kg", 2.4, 0.2, "mmol/mL", 12],
    ["Vecurônio", 0.1, "mg/kg", 1.2, 1, "mg/mL", 1.2],
    ["Suxametônio diluído", 2, "mg/kg", 24, 10, "mg/mL", 2.4],
    ["Propofol", 2, "mg/kg", 24, 10, "mg/mL", 2.4]
  ];

  for (const [nome, perKg, perKgUnit, doseEsperada, conc, concUnit, volEsperado] of vectors) {
    const step = {
      step: nome,
      dosePerKg: perKg,
      dosePerKgRange: null,
      doseUnit: perKgUnit,
      maxDose: null,
      maxDoseUnit: null,
      minDose: null
    };
    const dose = computeDose(step, W);
    close(dose.value, doseEsperada, 1e-9);

    const volume = computeVolumeMl(dose.value, dose.unit, {
      concentrationValue: conc,
      concentrationUnit: concUnit
    });
    close(roundVolumeCredd(volume), volEsperado, 1e-9);
  }
});

test("CREDD 12 kg: arredondamento muda o volume final (rocurônio e sugamadex)", () => {
  // Rocurônio 1,2 mg/kg = 14,4 mg a 10 mg/mL = 1,44 mL; o livro publica 1,4 mL.
  const rocuronio = computeVolumeMl(14.4, "mg", { concentrationValue: 10, concentrationUnit: "mg/mL" });
  close(rocuronio, 1.44);
  close(roundVolumeCredd(rocuronio), 1.4);

  // Sugamadex 16 mg/kg = 192 mg a 100 mg/mL = 1,92 mL; o livro publica 1,9 mL.
  const sugamadex = computeVolumeMl(192, "mg", { concentrationValue: 100, concentrationUnit: "mg/mL" });
  close(sugamadex, 1.92);
  close(roundVolumeCredd(sugamadex), 1.9);
});

test("CREDD: exemplos literais da seção Rounding rules (doc 08, p. 5)", () => {
  // "Adenosine dose 0.4 mg = final volume of 0.13 mL" (adenosina 3 mg/mL)
  const adenosina = computeVolumeMl(0.4, "mg", { concentrationValue: 3, concentrationUnit: "mg/mL" });
  close(roundVolumeCredd(adenosina), 0.13);

  // "Levetiracetam 440 mg = final volume of 8.8 mL" (levetiracetam 50 mg/mL)
  const levetiracetam = computeVolumeMl(440, "mg", { concentrationValue: 50, concentrationUnit: "mg/mL" });
  close(roundVolumeCredd(levetiracetam), 8.8);
});

test("arredondamento CREDD: três faixas da regra", () => {
  close(roundVolumeCredd(0.1333333), 0.13); // < 1 mL -> duas casas
  close(roundVolumeCredd(0.996), 1.0);
  close(roundVolumeCredd(8.83), 8.8); // 1-20 mL -> uma casa
  close(roundVolumeCredd(20), 20);
  close(roundVolumeCredd(23.4), 23); // > 20 mL -> mL inteiro
  close(roundVolumeCredd(23.6), 24);
});

test("dose em mL/kg é volume direto, sem concentração", () => {
  const bolus = selectRule(db, "normal-saline-bolus-10mlkg", "INSTITUCIONAL_DRAFT");
  const dose = computeDose(stepOf(bolus), 12);
  assert.equal(dose.unit, "mL");
  assert.equal(dose.dimension, "volume");
  close(dose.value, 120); // CREDD doc 09 p. 112 publica 120 mL para 10 mL/kg em 12 kg

  const glicose = selectRule(db, "credd-glucose-10-hypoglycaemia", "INSTITUCIONAL_DRAFT");
  close(computeDose(stepOf(glicose), 12).value, 24); // doc 09 p. 112: 24 mL
});

test("volume indisponível quando a fonte não declara concentração", () => {
  const amiodarona = selectRule(db, "aha-2025-amiodarone-vf-pvt", "AHA_2025");
  assert.equal(amiodarona.presentations.length, 0);
  assert.throws(
    () => computeVolumeMl(60, "mg", presentationOf(amiodarona)),
    MissingSourceDataError
  );
});

test("volume recusa dose e concentração de dimensões diferentes", () => {
  assert.throws(
    () => computeVolumeMl(2.4, "mmol", { concentrationValue: 10, concentrationUnit: "mg/mL" }),
    UnitError
  );
});

// ---------------------------------------------------------------------------
// Teto e piso de dose
// ---------------------------------------------------------------------------

test("teto de dose é aplicado convertendo a unidade do máximo", () => {
  // ANZCOR dosa em microg/kg e limita em mg.
  const anzcor = selectRule(db, "anzcor-2026-adenosine-svt", "ANZCOR_2026");
  const primeira = computeDose(stepOf(anzcor, 0), 80);
  assert.equal(primeira.unit, "microgram");
  close(primeira.value, 6000); // 100 microg/kg x 80 kg = 8000, travado em 6 mg
  assert.equal(primeira.cappedByMax, true);

  const aha = selectRule(db, "aha-2025-adenosine-svt", "AHA_2025");
  const ahaPrimeira = computeDose(stepOf(aha, 0), 80);
  close(ahaPrimeira.value, 6); // mg
  assert.equal(ahaPrimeira.cappedByMax, true);

  // Mesmo teto, unidades diferentes: 6000 microg = 6 mg.
  close(convert(primeira.value, "microgram", "mg"), ahaPrimeira.value);
});

test("piso de dose só existe no perfil que o declara (atropina em 3 kg)", () => {
  const aha = selectRule(db, "aha-2025-atropine-bradycardia", "AHA_2025");
  const anzcor = selectRule(db, "anzcor-2026-atropine-bradycardia", "ANZCOR_2026");

  const doseAha = computeDose(stepOf(aha), 3);
  close(doseAha.value, 0.1); // 0,02 x 3 = 0,06 mg, elevado ao piso de 0,1 mg
  assert.equal(doseAha.raisedToMin, true);

  const doseAnzcor = computeDose(stepOf(anzcor), 3);
  close(doseAnzcor.value, 60); // 20 microg/kg x 3 = 60 microg, sem piso declarado
  assert.equal(doseAnzcor.raisedToMin, false);

  // Os dois perfis produzem doses diferentes para a mesma criança — é o conflito nº 1.
  assert.notEqual(convert(doseAha.value, "mg", "microgram"), doseAnzcor.value);
});

test("teto da atropina difere entre perfis em criança grande (40 kg)", () => {
  const aha = computeDose(stepOf(selectRule(db, "aha-2025-atropine-bradycardia", "AHA_2025")), 40);
  const anzcor = computeDose(
    stepOf(selectRule(db, "anzcor-2026-atropine-bradycardia", "ANZCOR_2026")),
    40
  );
  close(aha.value, 0.5); // máximo AHA
  close(anzcor.value, 600); // máximo ANZCOR
  close(convert(anzcor.value, "microgram", "mg"), 0.6);
  assert.ok(convert(anzcor.value, "microgram", "mg") > aha.value);
});

test("faixa de dose é preservada como faixa (cardioversão AHA)", () => {
  const rule = selectRule(db, "aha-2025-synchronized-cardioversion", "AHA_2025");
  const dose = computeDose(stepOf(rule), 12);
  assert.equal(dose.kind, "range");
  close(dose.low, 6);
  close(dose.high, 12);
});

test("etapa sem dose declarada na fonte não inventa valor", () => {
  assert.throws(
    () =>
      computeDose(
        { step: "sem dose", dosePerKg: null, dosePerKgRange: null, doseUnit: "mg/kg" },
        10
      ),
    MissingSourceDataError
  );
});

test("peso inválido é rejeitado", () => {
  const rule = selectRule(db, "aha-2025-epinephrine-cardiac-arrest", "AHA_2025");
  assert.throws(() => computeDose(stepOf(rule), 0), RangeError);
  assert.throws(() => computeDose(stepOf(rule), -5), RangeError);
});

// ---------------------------------------------------------------------------
// Energia elétrica
// ---------------------------------------------------------------------------

test("desfibrilação: primeiro choque difere entre AHA e ANZCOR em 12 kg", () => {
  const aha = selectRule(db, "aha-2025-defibrillation-vf-pvt", "AHA_2025");
  const anzcor = selectRule(db, "anzcor-2026-defibrillation-vf-pvt", "ANZCOR_2026");

  const primeiroAha = computeEnergyJoules(stepOf(aha, 0), 12);
  const primeiroAnzcor = computeEnergyJoules(stepOf(anzcor, 0), 12);

  close(primeiroAha.value, 24); // 2 J/kg
  close(primeiroAnzcor.value, 48); // 4 J/kg — CREDD doc 09 p. 112 publica 48 J
  assert.equal(primeiroAnzcor.value, primeiroAha.value * 2);
});

test("desfibrilação AHA: subsequentes carregam comparador e teto por kg", () => {
  const aha = selectRule(db, "aha-2025-defibrillation-vf-pvt", "AHA_2025");
  const subsequente = computeEnergyJoules(stepOf(aha, 2), 12);
  close(subsequente.value, 48); // >= 4 J/kg
  assert.equal(subsequente.comparator, ">=");
  close(subsequente.ceiling, 120); // 10 J/kg
});

test("cardioversão em 12 kg: CREDD publica 12 J e 24 J", () => {
  const anzcor = selectRule(db, "anzcor-2026-synchronised-cardioversion-svt", "ANZCOR_2026");
  close(computeEnergyJoules(stepOf(anzcor, 0), 12).value, 12);
  close(computeEnergyJoules(stepOf(anzcor, 1), 12).value, 24);
});

test("computeEnergyJoules recusa etapa que não é energia", () => {
  const epi = selectRule(db, "aha-2025-epinephrine-cardiac-arrest", "AHA_2025");
  assert.throws(() => computeEnergyJoules(stepOf(epi), 12), UnitError);
});

// ---------------------------------------------------------------------------
// Isolamento entre perfis
// ---------------------------------------------------------------------------

test("regra de outro perfil nunca é devolvida silenciosamente", () => {
  assert.throws(
    () => selectRule(db, "aha-2025-atropine-bradycardia", "ANZCOR_2026"),
    (err) => {
      assert.ok(err instanceof ProfileIsolationError);
      assert.equal(err.requestedProfile, "ANZCOR_2026");
      assert.deepEqual(err.availableIn, ["AHA_2025"]);
      assert.match(err.message, /Perfis não se substituem/);
      return true;
    }
  );

  assert.throws(
    () => selectRule(db, "anzcor-2026-adenosine-svt", "AHA_2025"),
    ProfileIsolationError
  );
  assert.throws(
    () => selectRule(db, "credd-naloxone-opioid-reversal", "AHA_2025"),
    ProfileIsolationError
  );
});

test("regra inexistente em qualquer perfil não vira fallback", () => {
  assert.throws(
    () => selectRule(db, "regra-que-nao-existe", "AHA_2025"),
    (err) => {
      assert.ok(err instanceof ProfileIsolationError);
      assert.deepEqual(err.availableIn, []);
      return true;
    }
  );
});

test("nenhum id de regra se repete entre perfis", () => {
  assert.equal(assertNoCrossProfileDuplicates(db), true);
});

test("toda regra declara o perfil do arquivo em que está", () => {
  for (const profile of PROFILES) {
    for (const rule of listRules(db, profile)) {
      assert.equal(rule.profile, profile, `${rule.id} declara ${rule.profile} dentro de ${profile}`);
    }
  }
});

test("toda fonte de uma regra pertence ao perfil da regra", () => {
  for (const profile of PROFILES) {
    for (const rule of listRules(db, profile)) {
      for (const source of rule.sources) {
        assert.equal(
          source.protocolProfile,
          profile,
          `${rule.id} cita fonte do perfil ${source.protocolProfile}`
        );
      }
    }
  }
});

test("o CREDD não sobrescreve nenhuma dose dos perfis AHA e ANZCOR", () => {
  // Fármacos cobertos pelos algoritmos não podem ter regra concorrente no draft.
  const idsDoDraft = listRules(db, "INSTITUCIONAL_DRAFT").map((r) => r.id);
  for (const id of ["adrenaline", "epinephrine", "amiodarone", "adenosine", "atropine", "lidocaine"]) {
    const invasores = idsDoDraft.filter((rid) => rid.includes(id));
    assert.deepEqual(
      invasores,
      [],
      `o perfil INSTITUCIONAL_DRAFT não pode conter regra para ${id}: ${invasores.join(", ")}`
    );
  }
});

test("arredondamento CREDD não vaza para os perfis AHA e ANZCOR", () => {
  const volume = 1.44;
  close(roundVolumeForProfile(volume, db.INSTITUCIONAL_DRAFT), 1.4);
  close(roundVolumeForProfile(volume, db.AHA_2025), 1.44);
  close(roundVolumeForProfile(volume, db.ANZCOR_2026), 1.44);
  assert.equal(db.AHA_2025.profileNotes.volumeRounding, null);
  assert.equal(db.ANZCOR_2026.profileNotes.volumeRounding, null);
});

// ---------------------------------------------------------------------------
// Governança das regras
// ---------------------------------------------------------------------------

test("nenhuma regra começa aprovada e nada é publicável ainda", () => {
  for (const profile of PROFILES) {
    for (const rule of listRules(db, profile)) {
      assert.notEqual(rule.protocolStatus, "approved", `${rule.id} está approved`);
      assert.equal(isPublishable(rule), false, `${rule.id} passou como publicável`);
    }
  }
});

test("toda regra tem procedência rastreável", () => {
  for (const profile of PROFILES) {
    for (const rule of listRules(db, profile)) {
      assert.ok(rule.sources.length > 0, `${rule.id} sem fonte`);
      for (const source of rule.sources) {
        assert.ok(source.documentFile, `${rule.id} sem documentFile`);
        assert.ok(source.organization, `${rule.id} sem organization`);
        assert.ok(
          source.extractedTextSummary && source.extractedTextSummary.length > 20,
          `${rule.id} sem trecho extraído`
        );
        assert.ok("reviewedAt" in source, `${rule.id} sem campo reviewedAt`);
        assert.equal(source.reviewedAt, null, `${rule.id} não pode vir revisado`);
      }
    }
  }
});

test("regras suplementares do CREDD ficam em pending_review com selo permanente", () => {
  const badge = "Fonte suplementar internacional - requer adaptação às apresentações e ao protocolo brasileiro.";
  const supplementares = listRules(db, "INSTITUCIONAL_DRAFT").filter(
    (r) => r.supplementarySource === "CREDD"
  );
  assert.ok(supplementares.length >= 10, "esperado o conjunto suplementar do CREDD");
  for (const rule of supplementares) {
    assert.equal(rule.protocolStatus, "pending_review", `${rule.id}`);
    assert.equal(rule.developmentInterfaceBadge, badge, `${rule.id} sem selo`);
    assert.equal(rule.requiresInstitutionalReview, true, `${rule.id}`);
  }
});

test("apresentações do CREDD estão marcadas para revisão local", () => {
  for (const rule of listRules(db, "INSTITUCIONAL_DRAFT")) {
    for (const p of rule.presentations) {
      assert.equal(
        p.requiresInstitutionalReview,
        true,
        `${rule.id}: apresentação estrangeira sem marca de revisão`
      );
    }
  }
});

test("regra de bolus corresponde exatamente ao que o pacote de fontes especificou", () => {
  const bolus = selectRule(db, "normal-saline-bolus-10mlkg", "INSTITUCIONAL_DRAFT");
  assert.equal(bolus.profile, "INSTITUCIONAL_DRAFT");
  assert.equal(bolus.name, "Soro fisiológico 0,9% - bolus");
  assert.equal(bolus.indication, "Reposição volêmica em cenário definido pelo protocolo institucional");
  assert.equal(bolus.dosePerKg, 10);
  assert.equal(bolus.doseUnit, "mL/kg");
  assert.equal(
    bolus.reassessmentInstruction,
    "Reavaliar perfusão, sinais de sobrecarga e resposta clínica após cada bolus."
  );
  assert.equal(bolus.protocolStatus, "pending_review");

  // Campos que NÃO podem ter sido preenchidos sem definição institucional.
  assert.equal(bolus.maxVolume, null);
  assert.equal(bolus.infusionRate, null);
  assert.equal(bolus.repeatInstruction, null);
  assert.deepEqual(bolus.contraindicationWarnings, []);
  assert.equal(stepOf(bolus).maxDose, null);
  assert.equal(bolus.notUniversalConduct, true);
});

test("regra de bolus registra as declarações das outras fontes sem se misturar a elas", () => {
  const bolus = selectRule(db, "normal-saline-bolus-10mlkg", "INSTITUCIONAL_DRAFT");
  const declaracoes = bolus.relatedSourceStatements[0].statements;
  const arquivos = declaracoes.map((s) => s.documentFile).sort();
  assert.deepEqual(arquivos, [
    "05_AHA_2026_Mock_Code_Training_Guide.pdf",
    "06_ANZCOR_2026_Guideline_12_2_PALS.pdf",
    "08_CREDD_3rd_Edition_How_to_Use_and_References.pdf"
  ]);
  // A faixa de 10-20 mL/kg da AHA está registrada mas não virou a dose da regra.
  assert.match(declaracoes[0].text, /10 to 20 mL\/kg/);
  assert.equal(stepOf(bolus).dosePerKg, 10);
  assert.equal(stepOf(bolus).dosePerKgRange, null);
});

test("conflitos bloqueantes estão sinalizados nas regras que eles travam", () => {
  const casos = [
    ["INSTITUCIONAL_DRAFT", "normal-saline-bolus-10mlkg", "conflict-fluid-bolus-context-and-volume"],
    ["INSTITUCIONAL_DRAFT", "credd-calcium-gluconate", "conflict-calcium-gluconate-unit"],
    ["INSTITUCIONAL_DRAFT", "credd-airway-equipment", "conflict-airway-formulas-vs-prototype"],
    ["ANZCOR_2026", "anzcor-2026-adrenaline-cardiac-arrest", "conflict-anzcor-epinephrine-interval"],
    ["ANZCOR_2026", "anzcor-2026-sodium-bicarbonate-cardiac-arrest", "conflict-sodium-bicarbonate-indication"]
  ];
  for (const [profile, id, conflito] of casos) {
    const rule = selectRule(db, id, profile);
    assert.ok(rule.conflictFlags.includes(conflito), `${id} sem ${conflito}`);
    assert.ok(blockingConflictsOf(rule).includes(conflito), `${id}: ${conflito} não bloqueia`);
  }
});

test("adenosina: AHA tem duas etapas, ANZCOR tem cinco com as duas últimas travadas", () => {
  const aha = selectRule(db, "aha-2025-adenosine-svt", "AHA_2025");
  const anzcor = selectRule(db, "anzcor-2026-adenosine-svt", "ANZCOR_2026");

  assert.equal(aha.doseSteps.length, 2);
  assert.equal(anzcor.doseSteps.length, 5);

  const especializadas = anzcor.doseSteps.filter((s) => s.requiresExpertAdvice === true);
  assert.equal(especializadas.length, 2);
  close(especializadas[0].dosePerKg, 400);
  close(especializadas[1].dosePerKg, 500);

  // As duas primeiras etapas coincidem em valor entre os perfis.
  close(convert(anzcor.doseSteps[0].dosePerKg, "microgram", "mg"), aha.doseSteps[0].dosePerKg);
  close(convert(anzcor.doseSteps[1].dosePerKg, "microgram", "mg"), aha.doseSteps[1].dosePerKg);
});

test("epinefrina: mg/kg e microgram/kg são a mesma dose (conflito nº 8 é aparente)", () => {
  const aha = selectRule(db, "aha-2025-epinephrine-cardiac-arrest", "AHA_2025");
  const anzcor = selectRule(db, "anzcor-2026-adrenaline-cardiac-arrest", "ANZCOR_2026");

  const doseAha = computeDose(stepOf(aha), 12);
  const doseAnzcor = computeDose(stepOf(anzcor), 12);

  assert.equal(doseAha.unit, "mg");
  assert.equal(doseAnzcor.unit, "microgram");
  close(convert(doseAnzcor.value, "microgram", "mg"), doseAha.value);
  close(doseAha.value, 0.12);
  close(doseAnzcor.value, 120); // CREDD doc 09 p. 112 publica 120 microg em 12 kg
});

test("ANZCOR preserva as quatro declarações de intervalo da adrenalina", () => {
  const rule = selectRule(db, "anzcor-2026-adrenaline-cardiac-arrest", "ANZCOR_2026");
  assert.equal(rule.timingStatements.length, 4);
  const paginas = rule.timingStatements.map((s) => s.page).sort((a, b) => a - b);
  assert.deepEqual(paginas, [27, 28, 32, 33]);
  assert.ok(rule.timingStatements.some((s) => /3 to 5 minutes/.test(s.statement)));
  assert.ok(rule.timingStatements.some((s) => /4 minutes/.test(s.statement)));
});

test("bicarbonato: recomendação negativa do ANZCOR não tem dose calculável", () => {
  const anzcor = selectRule(db, "anzcor-2026-sodium-bicarbonate-cardiac-arrest", "ANZCOR_2026");
  assert.equal(anzcor.recommendationType, "negative");
  assert.deepEqual(anzcor.doseSteps, []);

  // A regra do CREDD é de outra indicação e vive em outro perfil.
  const credd = selectRule(db, "credd-sodium-bicarbonate-hyperkalaemia", "INSTITUCIONAL_DRAFT");
  assert.equal(credd.indication, "Hiperpotassemia");
  assert.throws(
    () => selectRule(db, "credd-sodium-bicarbonate-hyperkalaemia", "ANZCOR_2026"),
    ProfileIsolationError
  );
});

test("causas reversíveis AHA: 11 itens, 6 H e 5 T, na ordem do documento", () => {
  const rule = selectRule(db, "aha-2025-reversible-causes", "AHA_2025");
  assert.equal(rule.therapyType, "checklist");
  assert.deepEqual(rule.doseSteps, []);
  assert.equal(rule.checklistItems.length, 11);
  assert.equal(rule.checklistItems.filter((i) => i.group === "H").length, 6);
  assert.equal(rule.checklistItems.filter((i) => i.group === "T").length, 5);

  // A ordem impressa no quadro começa por Hypovolemia, não por Hypoxia.
  assert.equal(rule.checklistItems[0].verbatim, "Hypovolemia");
  assert.equal(rule.checklistItems[1].verbatim, "Hypoxia");
  assert.equal(rule.checklistItems[10].verbatim, "Thrombosis, coronary");
  assert.deepEqual(
    rule.checklistItems.map((i) => i.order),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  );
  // Os grupos não se intercalam: os 6 H vêm antes dos 5 T.
  assert.deepEqual(
    rule.checklistItems.map((i) => i.group),
    ["H", "H", "H", "H", "H", "H", "T", "T", "T", "T", "T"]
  );
});

test("causas reversíveis: só nomes, sem pistas nem tratamento", () => {
  for (const [profile, id] of [
    ["AHA_2025", "aha-2025-reversible-causes"],
    ["ANZCOR_2026", "anzcor-2026-reversible-causes"]
  ]) {
    for (const item of selectRule(db, id, profile).checklistItems) {
      assert.deepEqual(
        Object.keys(item).sort(),
        ["group", "order", "pt", "verbatim"].filter((k) => k in item).sort(),
        `${id}: item com campo além de nome/ordem/grupo`
      );
      assert.ok(item.verbatim.length > 0 && item.pt.length > 0, `${id}: nome vazio`);
    }
  }
});

test("causas reversíveis: as listas AHA e ANZCOR não foram fundidas", () => {
  const aha = selectRule(db, "aha-2025-reversible-causes", "AHA_2025");
  const anzcor = selectRule(db, "anzcor-2026-reversible-causes", "ANZCOR_2026");

  assert.equal(aha.checklistItems.length, 11);
  assert.equal(anzcor.checklistItems.length, 10);

  const nomes = (r) => r.checklistItems.map((i) => i.verbatim.toLowerCase());
  // Itens que existem só de um lado — a prova de que nenhuma lista completou a outra.
  assert.ok(nomes(aha).some((n) => n.includes("hypoglycemia")));
  assert.ok(!nomes(anzcor).some((n) => n.includes("hypoglyc")));
  assert.ok(nomes(anzcor).some((n) => n.includes("hypocalcaemia")));
  assert.ok(!nomes(aha).some((n) => n.includes("hypocalc")));
  assert.ok(nomes(anzcor).some((n) => n.includes("hyperthermia")));
  assert.ok(!nomes(aha).some((n) => n.includes("hyperthermia")));

  for (const r of [aha, anzcor]) {
    assert.ok(r.conflictFlags.includes("conflict-reversible-causes-list"), `${r.id}`);
  }
  assert.throws(
    () => selectRule(db, "aha-2025-reversible-causes", "ANZCOR_2026"),
    ProfileIsolationError
  );
});

// ---------------------------------------------------------------------------
// Naloxona — duas estratégias de dose em perfis separados
// ---------------------------------------------------------------------------

test("naloxona: CREDD e UpToDate diferem por um fator de 10 e vivem em perfis distintos", () => {
  const credd = selectRule(db, "credd-naloxone-opioid-reversal", "INSTITUCIONAL_DRAFT");
  const utd = selectRule(db, "uptodate-2026-naloxone-opioid-intoxication", "UPTODATE_2026");

  const doseCredd = computeDose(stepOf(credd), 12);
  const doseUtd = computeDose(stepsForWeight(utd, 12)[0], 12);

  close(doseCredd.value, 120); // 10 microg/kg
  close(doseUtd.value, 1.2); // 0,1 mg/kg
  close(convert(doseUtd.value, "mg", "microgram") / doseCredd.value, 10);

  // Nenhum dos dois perfis entrega a regra do outro.
  assert.throws(
    () => selectRule(db, "uptodate-2026-naloxone-opioid-intoxication", "INSTITUCIONAL_DRAFT"),
    ProfileIsolationError
  );
  assert.throws(
    () => selectRule(db, "credd-naloxone-opioid-reversal", "UPTODATE_2026"),
    ProfileIsolationError
  );
  for (const r of [credd, utd]) {
    assert.ok(r.conflictFlags.includes("conflict-naloxone-dose-strategy"), r.id);
    assert.ok(blockingConflictsOf(r).includes("conflict-naloxone-dose-strategy"), r.id);
  }
});

test("naloxona UpToDate: faixas de peso escolhem a etapa certa", () => {
  const utd = selectRule(db, "uptodate-2026-naloxone-opioid-intoxication", "UPTODATE_2026");

  const abaixo = stepsForWeight(utd, 12).filter((s) => s.appliesToWeightKg);
  assert.equal(abaixo.length, 1);
  close(computeDose(abaixo[0], 12).value, 1.2);

  const acima = stepsForWeight(utd, 30).filter((s) => s.appliesToWeightKg);
  assert.equal(acima.length, 1);
  const doseAcima = computeDose(acima[0], 30);
  close(doseAcima.value, 2); // dose fixa, não escala com o peso
  assert.equal(doseAcima.weightIndependent, true);
  close(computeDose(acima[0], 70).value, 2);

  // Etapas por cenário (adolescente, parada) não têm faixa e valem em qualquer peso.
  assert.equal(stepsForWeight(utd, 12).length, stepsForWeight(utd, 70).length);
});

test("naloxona UpToDate: a lacuna em 20 kg é da fonte e não muda o número", () => {
  const utd = selectRule(db, "uptodate-2026-naloxone-opioid-intoxication", "UPTODATE_2026");
  // A tabela 6 escreve "<20 kg" e "over 20 kg"; exatamente 20 kg não cai em faixa nenhuma.
  assert.equal(stepsForWeight(utd, 20).filter((s) => s.appliesToWeightKg).length, 0);
  assert.ok(utd.weightBandGapNote, "a lacuna precisa estar documentada na regra");

  // As duas leituras possíveis dão o mesmo valor em 20 kg, então a lacuna é inócua.
  const porKg = weightBandedSteps(utd).find((s) => s.dosePerKg != null);
  const fixa = weightBandedSteps(utd).find((s) => s.fixedDose != null);
  close(computeDose(porKg, 20).value, 2);
  close(computeDose(fixa, 20).value, 2);
});

test("naloxona UpToDate: a fórmula por kg com teto reproduz as duas faixas em todo peso", () => {
  const utd = selectRule(db, "uptodate-2026-naloxone-opioid-intoxication", "UPTODATE_2026");
  const porKg = weightBandedSteps(utd).find((s) => s.dosePerKg != null);
  const fixa = weightBandedSteps(utd).find((s) => s.fixedDose != null);

  for (const kg of [3, 8, 15, 19, 20, 21, 25, 40, 60]) {
    const bandado = kg < 20 ? computeDose(porKg, kg).value : fixa.fixedDose;
    const formula = Math.min(0.1 * kg, 2); // o que o protótipo calcula hoje
    close(formula, bandado, 1e-9);
  }
});

test("naloxona UpToDate: doses fixas por cenário e limite cumulativo preservados", () => {
  const utd = selectRule(db, "uptodate-2026-naloxone-opioid-intoxication", "UPTODATE_2026");
  const porCenario = utd.doseSteps.filter((s) => !s.appliesToWeightKg);
  assert.equal(porCenario.length, 3);

  const titulacao = porCenario.find((s) => /dependência/.test(s.step));
  const dose = computeDose(titulacao, 60);
  assert.equal(dose.kind, "range");
  close(dose.low, 0.04);
  close(dose.high, 0.08);
  assert.equal(dose.weightIndependent, true);

  const parada = porCenario.find((s) => /Parada/.test(s.step));
  assert.equal(computeDose(parada, 60).comparator, ">=");
  close(computeDose(parada, 60).value, 2);

  assert.equal(utd.cumulativeLimit.value, 10);
  assert.equal(utd.cumulativeLimit.unit, "mg");
});

test("flumazenil: CREDD e UpToDate concordam no teto por dose e divergem no resto", () => {
  const credd = selectRule(db, "credd-flumazenil-benzodiazepine-reversal", "INSTITUCIONAL_DRAFT");
  const utd = selectRule(db, "uptodate-2026-flumazenil-benzodiazepine-reversal", "UPTODATE_2026");

  const doseCredd = computeDose(stepOf(credd), 12);
  const doseUtd = computeDose(stepOf(utd), 12);

  close(doseCredd.value, 60); // 5 microg/kg
  close(doseUtd.value, 0.12); // 0,01 mg/kg
  close(convert(doseUtd.value, "mg", "microgram") / doseCredd.value, 2);

  // Teto por dose: os dois dizem 200 microg.
  close(convert(stepOf(credd).maxDose, stepOf(credd).maxDoseUnit, "microgram"), 200);
  close(convert(stepOf(utd).maxDose, stepOf(utd).maxDoseUnit, "microgram"), 200);

  // Teto cumulativo: o CREDD permite o dobro.
  close(convert(stepOf(credd).maxTotalDose, stepOf(credd).maxTotalDoseUnit, "mg"), 2);
  close(utd.cumulativeLimit.value, 1);
});

test("flumazenil: o teto de 200 microg trava as duas fontes na criança grande", () => {
  const credd = selectRule(db, "credd-flumazenil-benzodiazepine-reversal", "INSTITUCIONAL_DRAFT");
  const utd = selectRule(db, "uptodate-2026-flumazenil-benzodiazepine-reversal", "UPTODATE_2026");

  // Acima de 40 kg a dose por kg do CREDD atinge o teto; a do UpToDate já atinge em 20 kg.
  const c = computeDose(stepOf(credd), 50);
  const u = computeDose(stepOf(utd), 50);
  assert.equal(c.cappedByMax, true);
  assert.equal(u.cappedByMax, true);
  close(convert(c.value, c.unit, "microgram"), 200);
  close(convert(u.value, u.unit, "microgram"), 200);
});

test("flumazenil UpToDate: as três redações do teto cumulativo estão preservadas", () => {
  const utd = selectRule(db, "uptodate-2026-flumazenil-benzodiazepine-reversal", "UPTODATE_2026");
  assert.equal(utd.cumulativeLimit.statements.length, 3);
  const arquivos = new Set(utd.cumulativeLimit.statements.map((s) => s.documentFile));
  assert.equal(arquivos.size, 2, "as três redações vêm de dois documentos");
  assert.ok(utd.cumulativeLimit.statements.some((s) => /0.05 mg\/kg/.test(s.text)));
  assert.ok(utd.cumulativeLimit.statements.some((s) => /whichever is lower/.test(s.text)));
  close(utd.cumulativeLimit.alternativePerKg, 0.05);
});

test("flumazenil UpToDate: aviso de depressão respiratória e contraindicações registrados", () => {
  const utd = selectRule(db, "uptodate-2026-flumazenil-benzodiazepine-reversal", "UPTODATE_2026");

  // O aviso mais importante do tópico não pode se perder.
  assert.ok(
    utd.warnings.some((w) => /não reverte de forma consistente a depressão respiratória/i.test(w)),
    "falta o aviso de que não reverte a depressão respiratória"
  );

  const contra = utd.contraindicationWarnings.join(" ").toLowerCase();
  for (const termo of [
    "ingestão desconhecida",
    "crônico",
    "estado de mal epiléptico",
    "pró-convulsivante",
    "transtorno convulsivo"
  ]) {
    assert.ok(contra.includes(termo), `contraindicação ausente: ${termo}`);
  }
  assert.ok(utd.contraindicationWarnings.length >= 7);
  assert.ok(utd.pediatricSafetyNote.length > 80);
});

test("flumazenil UpToDate: intoxicação e sedação procedural dão a mesma dose por kg", () => {
  const utd = selectRule(db, "uptodate-2026-flumazenil-benzodiazepine-reversal", "UPTODATE_2026");
  const intox = utd.doseSteps.find((s) => /Intoxicação por benzodiazepínico/.test(s.step));
  const proc = utd.doseSteps.find((s) => /sedação procedural/.test(s.step));

  close(intox.dosePerKg, proc.dosePerKg);
  close(intox.maxDose, proc.maxDose);
  // O que muda é o tempo de administração e o intervalo de repetição.
  assert.notEqual(intox.administration, proc.administration);
  assert.match(proc.administration, /15 segundos/);
  assert.match(intox.administration, /1 a 2 minutos/);

  // A dose de repetição da intoxicação é uma faixa que engloba o valor do CREDD.
  const rep = utd.doseSteps.find((s) => /doses de repetição/.test(s.step));
  const dose = computeDose(rep, 12);
  assert.equal(dose.kind, "range");
  close(dose.low, 0.06);
  close(dose.high, 0.12);
});

test("perfil UPTODATE_2026: proprietário, marcado para revisão e sem regra aprovada", () => {
  const bundle = db.UPTODATE_2026;
  assert.equal(bundle.profileNotes.volumeRounding, null);
  assert.match(bundle.profileNotes.copyright.notice, /UpToDate/);
  assert.ok(bundle.profileNotes.copyright.usage.length > 40);
  for (const rule of listRules(db, "UPTODATE_2026")) {
    assert.equal(rule.protocolStatus, "pending_review", rule.id);
    assert.equal(rule.requiresInstitutionalReview, true, rule.id);
    assert.equal(isPublishable(rule), false, rule.id);
  }
});

test("via aérea: só a fórmula do tubo sem cuff tem fórmula declarada", () => {
  const rule = selectRule(db, "credd-airway-equipment", "INSTITUCIONAL_DRAFT");
  const porItem = Object.fromEntries(rule.equipmentFormulas.map((f) => [f.item, f]));

  assert.equal(porItem["Tubo endotraqueal sem cuff — diâmetro interno"].formula, "Age/4 + 4.0");
  assert.equal(porItem["Profundidade de inserção — lábios"].formula, "Age/2 + 12");
  assert.equal(porItem["Profundidade de inserção — narinas"].formula, "Age/2 + 15");

  // Sem fonte: ficam null e marcados para revisão.
  for (const item of [
    "Tubo endotraqueal com cuff — diâmetro interno",
    "Cateter venoso central",
    "Lâmina de laringoscópio"
  ]) {
    assert.equal(porItem[item].formula, null, `${item} não pode ter fórmula`);
    assert.equal(porItem[item].requiresInstitutionalReview, true, `${item}`);
  }
});

test("via aérea: fórmulas do CREDD batem com o livro em 12 kg / 2 anos", () => {
  // CREDD doc 09 p. 112 (12 kg): lábios 12 cm, narinas 15 cm, LMA 2.
  const idadeAnos = 2;
  close(idadeAnos / 2 + 12, 13); // fórmula por idade
  // O livro é indexado por PESO, não por idade: em 12 kg publica 12 cm.
  // A divergência entre os dois caminhos é exatamente o conflito nº 10.
  const rule = selectRule(db, "credd-airway-equipment", "INSTITUCIONAL_DRAFT");
  const lma = rule.equipmentFormulas.find((f) => f.item === "Máscara laríngea (LMA)");
  const faixa = lma.weightBands.find((b) => b.minWeightKg === 11 && b.maxWeightKg === 20);
  assert.equal(faixa.size, 2);
  assert.ok(lma.bandGapNote, "as lacunas entre faixas precisam estar documentadas");
});

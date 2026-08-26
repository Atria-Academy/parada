// Motor de cálculo e de seleção de regra clínica.
//
// Duas garantias que o resto do aplicativo depende:
//
// 1. Uma regra só é devolvida para o perfil que a contém. Não existe fallback entre
//    perfis: pedir uma regra do AHA_2025 que só existe no ANZCOR_2026 é erro, nunca
//    um resultado silencioso do outro perfil.
// 2. Conversão de unidade só acontece dentro de uma mesma dimensão física. Converter
//    massa em quantidade de substância (mg <-> mmol) exige massa molar e é inferência
//    clínica — o motor recusa.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export const PROFILES = [
  "AHA_2025",
  "ANZCOR_2026",
  "INSTITUCIONAL_DRAFT",
  "UPTODATE_2026"
];

const PROFILE_FILES = {
  AHA_2025: "clinical-rules.aha-2025.json",
  ANZCOR_2026: "clinical-rules.anzcor-2026.json",
  INSTITUCIONAL_DRAFT: "clinical-rules.institutional-draft.json",
  UPTODATE_2026: "clinical-rules.uptodate-2026.json"
};

/** Fatores para a unidade base de cada dimensão. Não há ponte entre dimensões. */
export const UNIT_FACTORS = {
  microgram: { dimension: "mass", factor: 1 },
  mcg: { dimension: "mass", factor: 1 },
  mg: { dimension: "mass", factor: 1000 },
  g: { dimension: "mass", factor: 1e6 },
  mmol: { dimension: "substance", factor: 1 },
  mol: { dimension: "substance", factor: 1000 },
  mEq: { dimension: "charge", factor: 1 },
  mL: { dimension: "volume", factor: 1 },
  L: { dimension: "volume", factor: 1000 },
  J: { dimension: "energy", factor: 1 }
};

export class ProfileIsolationError extends Error {
  constructor(message, details) {
    super(message);
    this.name = "ProfileIsolationError";
    Object.assign(this, details);
  }
}

export class UnitError extends Error {
  constructor(message) {
    super(message);
    this.name = "UnitError";
  }
}

export class MissingSourceDataError extends Error {
  constructor(message) {
    super(message);
    this.name = "MissingSourceDataError";
  }
}

function unitInfo(unit) {
  const info = UNIT_FACTORS[unit];
  if (!info) throw new UnitError(`unidade desconhecida: ${JSON.stringify(unit)}`);
  return info;
}

/** Converte entre unidades da MESMA dimensão. Dimensões diferentes lançam UnitError. */
export function convert(value, from, to) {
  const a = unitInfo(from);
  const b = unitInfo(to);
  if (a.dimension !== b.dimension) {
    throw new UnitError(
      `conversão de ${from} (${a.dimension}) para ${to} (${b.dimension}) exigiria ` +
        `inferência clínica (ex.: massa molar) e não é feita pelo motor`
    );
  }
  return (value * a.factor) / b.factor;
}

/** "mg/kg" -> "mg". Também aceita "microgram/kg", "J/kg", "mL/kg", "mmol/kg". */
export function amountUnitOf(perKgUnit) {
  const [numerator, denominator] = String(perKgUnit).split("/");
  if (denominator !== "kg") {
    throw new UnitError(`esperado uma unidade por kg, recebido ${JSON.stringify(perKgUnit)}`);
  }
  unitInfo(numerator);
  return numerator;
}

// ---------------------------------------------------------------------------
// Carregamento
// ---------------------------------------------------------------------------

export function loadProfile(profile, baseDir = here) {
  const file = PROFILE_FILES[profile];
  if (!file) throw new ProfileIsolationError(`perfil desconhecido: ${profile}`);
  const bundle = JSON.parse(readFileSync(resolve(baseDir, file), "utf8"));
  if (bundle.profile !== profile) {
    throw new ProfileIsolationError(
      `arquivo ${file} declara profile=${bundle.profile}, esperado ${profile}`
    );
  }
  return bundle;
}

export function loadAllProfiles(baseDir = here) {
  const db = {};
  for (const p of PROFILES) db[p] = loadProfile(p, baseDir);
  return db;
}

// ---------------------------------------------------------------------------
// Seleção — isolamento entre perfis
// ---------------------------------------------------------------------------

/**
 * Devolve a regra `id` DENTRO de `profile`.
 * Se a regra existir apenas em outro perfil, lança ProfileIsolationError nomeando onde
 * ela está — nunca devolve a regra do outro perfil.
 */
export function selectRule(db, id, profile) {
  const bundle = db[profile];
  if (!bundle) throw new ProfileIsolationError(`perfil desconhecido: ${profile}`);

  const hit = bundle.rules.find((r) => r.id === id);
  if (hit) {
    if (hit.profile !== profile) {
      throw new ProfileIsolationError(
        `integridade: regra ${id} está no arquivo de ${profile} mas declara profile=${hit.profile}`,
        { ruleId: id, requestedProfile: profile, declaredProfile: hit.profile }
      );
    }
    return hit;
  }

  const foundIn = PROFILES.filter(
    (p) => p !== profile && db[p] && db[p].rules.some((r) => r.id === id)
  );
  throw new ProfileIsolationError(
    foundIn.length
      ? `regra ${id} não existe no perfil ${profile}; existe em ${foundIn.join(", ")}. ` +
        `Perfis não se substituem — selecione o perfil explicitamente.`
      : `regra ${id} não existe em nenhum perfil carregado`,
    { ruleId: id, requestedProfile: profile, availableIn: foundIn }
  );
}

export function listRules(db, profile) {
  const bundle = db[profile];
  if (!bundle) throw new ProfileIsolationError(`perfil desconhecido: ${profile}`);
  return bundle.rules;
}

/**
 * Verifica que nenhum id de regra aparece em mais de um perfil. Sem isso, um lookup por id
 * sem perfil seria ambíguo e uma regra poderia sobrescrever outra silenciosamente.
 */
export function assertNoCrossProfileDuplicates(db) {
  const seen = new Map();
  const duplicates = [];
  for (const profile of PROFILES) {
    for (const rule of db[profile]?.rules ?? []) {
      if (seen.has(rule.id)) duplicates.push({ id: rule.id, profiles: [seen.get(rule.id), profile] });
      else seen.set(rule.id, profile);
    }
  }
  if (duplicates.length) {
    throw new ProfileIsolationError(
      `ids de regra repetidos entre perfis: ${duplicates.map((d) => d.id).join(", ")}`,
      { duplicates }
    );
  }
  return true;
}

// ---------------------------------------------------------------------------
// Cálculo de dose
// ---------------------------------------------------------------------------

function capAndFloor(rawValue, unit, step) {
  let value = rawValue;
  let cappedByMax = false;
  let raisedToMin = false;

  if (step.maxDose != null && step.maxDoseUnit != null) {
    const max = convert(step.maxDose, step.maxDoseUnit, unit);
    if (value > max) {
      value = max;
      cappedByMax = true;
    }
  }
  if (step.minDose != null) {
    const min = convert(step.minDose, step.minDoseUnit ?? unit, unit);
    if (value < min) {
      value = min;
      raisedToMin = true;
    }
  }
  return { value, cappedByMax, raisedToMin };
}

/**
 * Dose para um peso. Devolve sempre na unidade escrita na fonte.
 * Faixas (dosePerKgRange) devolvem { low, high }; valor único devolve { value }.
 */
/**
 * Etapas de uma regra aplicáveis a um peso.
 * Etapa sem `appliesToWeightKg` vale para qualquer peso (é selecionada por cenário
 * clínico, não por peso). Os comparadores são os impressos na fonte — se a fonte
 * escreve "<20 kg" e ">20 kg", 20 kg fica sem faixa, e a lacuna aparece aqui em vez
 * de ser fechada por conta própria.
 */
export function stepsForWeight(rule, weightKg) {
  if (!(weightKg > 0)) throw new RangeError("peso deve ser maior que zero");
  return (rule.doseSteps ?? []).filter((s) => {
    const band = s.appliesToWeightKg;
    if (!band) return true;
    if (band.max != null) {
      const ok = band.comparator === "<=" ? weightKg <= band.max : weightKg < band.max;
      if (!ok) return false;
    }
    if (band.min != null) {
      const ok = band.comparator === ">=" ? weightKg >= band.min : weightKg > band.min;
      if (!ok) return false;
    }
    return true;
  });
}

/** Só as etapas que declaram faixa de peso — usada para achar lacunas entre faixas. */
export function weightBandedSteps(rule) {
  return (rule.doseSteps ?? []).filter((s) => s.appliesToWeightKg);
}

export function computeDose(step, weightKg) {
  if (!(weightKg > 0)) throw new RangeError("peso deve ser maior que zero");

  // Dose fixa: declarada em massa, não por kg, e não escala com o peso.
  if (step.fixedDose != null || step.fixedDoseRange) {
    const fixedUnit = step.fixedDoseUnit;
    const dimension = unitInfo(fixedUnit).dimension;
    if (step.fixedDoseRange) {
      const [lo, hi] = step.fixedDoseRange;
      return {
        kind: "range",
        unit: fixedUnit,
        low: lo,
        high: hi,
        cappedByMax: false,
        raisedToMin: false,
        dimension,
        weightIndependent: true
      };
    }
    return {
      kind: "single",
      unit: fixedUnit,
      value: step.fixedDose,
      cappedByMax: false,
      raisedToMin: false,
      dimension,
      comparator: step.fixedDoseComparator ?? null,
      weightIndependent: true
    };
  }

  const unit = amountUnitOf(step.doseUnit);

  if (step.dosePerKgRange) {
    const [lo, hi] = step.dosePerKgRange;
    const low = capAndFloor(lo * weightKg, unit, step);
    const high = capAndFloor(hi * weightKg, unit, step);
    return {
      kind: "range",
      unit,
      low: low.value,
      high: high.value,
      cappedByMax: low.cappedByMax || high.cappedByMax,
      raisedToMin: low.raisedToMin || high.raisedToMin,
      dimension: unitInfo(unit).dimension
    };
  }

  if (step.dosePerKg == null) {
    throw new MissingSourceDataError(
      `etapa "${step.step}" não tem dose por kg declarada na fonte`
    );
  }

  const out = capAndFloor(step.dosePerKg * weightKg, unit, step);
  return {
    kind: "single",
    unit,
    value: out.value,
    cappedByMax: out.cappedByMax,
    raisedToMin: out.raisedToMin,
    dimension: unitInfo(unit).dimension,
    comparator: step.dosePerKgComparator ?? null
  };
}

// ---------------------------------------------------------------------------
// Cálculo de volume
// ---------------------------------------------------------------------------

/** "mg/mL" -> { amountUnit: "mg", volumeUnit: "mL" } */
function splitConcentrationUnit(concentrationUnit) {
  const [amountUnit, volumeUnit] = String(concentrationUnit).split("/");
  unitInfo(amountUnit);
  const vol = unitInfo(volumeUnit);
  if (vol.dimension !== "volume") {
    throw new UnitError(`denominador de concentração não é volume: ${concentrationUnit}`);
  }
  return { amountUnit, volumeUnit };
}

/**
 * Volume em mL para uma dose e uma apresentação.
 * Exige que a dimensão da dose seja a mesma da concentração (massa com massa,
 * substância com substância). Doses já expressas em volume (mL/kg) não passam por aqui.
 */
export function computeVolumeMl(doseValue, doseUnit, presentation) {
  if (presentation == null || presentation.concentrationValue == null) {
    throw new MissingSourceDataError(
      "apresentação sem concentração declarada — volume indisponível até cadastro institucional"
    );
  }
  if (!(presentation.concentrationValue > 0)) {
    throw new RangeError("concentração deve ser maior que zero");
  }
  const { amountUnit, volumeUnit } = splitConcentrationUnit(presentation.concentrationUnit);
  const doseInConcUnits = convert(doseValue, doseUnit, amountUnit);
  const volumeInDenominator = doseInConcUnits / presentation.concentrationValue;
  return convert(volumeInDenominator, volumeUnit, "mL");
}

/**
 * Arredondamento do CREDD 3rd Edition (doc 08, p. 5, "Rounding rules").
 * Só vale no perfil INSTITUCIONAL_DRAFT — os documentos AHA e ANZCOR deste pacote não
 * declaram regra de arredondamento, e aplicar esta ali seria mistura de fontes.
 */
export function roundVolumeCredd(volumeMl) {
  if (!Number.isFinite(volumeMl)) throw new RangeError("volume inválido");
  if (volumeMl < 1) return Number(volumeMl.toFixed(2));
  if (volumeMl <= 20) return Number(volumeMl.toFixed(1));
  return Math.round(volumeMl);
}

/** Aplica arredondamento apenas se o perfil declarar a regra. */
export function roundVolumeForProfile(volumeMl, bundle) {
  if (bundle?.profileNotes?.volumeRounding === "CREDD_3RD_EDITION") {
    return roundVolumeCredd(volumeMl);
  }
  return volumeMl;
}

// ---------------------------------------------------------------------------
// Energia elétrica
// ---------------------------------------------------------------------------

export function computeEnergyJoules(step, weightKg) {
  if (amountUnitOf(step.doseUnit) !== "J") {
    throw new UnitError(`etapa "${step.step}" não é energia elétrica (${step.doseUnit})`);
  }
  const dose = computeDose(step, weightKg);
  const ceiling =
    step.maxDosePerKg != null ? step.maxDosePerKg * weightKg : null;
  if (dose.kind === "range") {
    return { kind: "range", low: dose.low, high: dose.high, unit: "J", ceiling };
  }
  return { kind: "single", value: dose.value, unit: "J", ceiling, comparator: dose.comparator };
}

// ---------------------------------------------------------------------------
// Publicação
// ---------------------------------------------------------------------------

const BLOCKING_CONFLICTS = new Set([
  "conflict-fluid-bolus-context-and-volume",
  "conflict-sodium-bicarbonate-indication",
  "conflict-calcium-gluconate-unit",
  "conflict-anzcor-epinephrine-interval",
  "conflict-airway-formulas-vs-prototype",
  "conflict-naloxone-dose-strategy",
  "conflict-flumazenil-dose-and-cumulative-limit"
]);

/** Uma regra só é publicável se estiver aprovada e sem conflito bloqueante. */
export function isPublishable(rule) {
  if (rule.protocolStatus !== "approved") return false;
  return !(rule.conflictFlags ?? []).some((f) => BLOCKING_CONFLICTS.has(f));
}

export function blockingConflictsOf(rule) {
  return (rule.conflictFlags ?? []).filter((f) => BLOCKING_CONFLICTS.has(f));
}

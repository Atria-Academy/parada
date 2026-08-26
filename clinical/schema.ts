// Modelo clínico da base de regras.
//
// Estende as interfaces definidas em PROMPT_COMPLEMENTAR_PARA_CLAUDE_CODE.md com os
// campos que a extração exigiu: faixas de dose (a AHA declara 0,5-1 J/kg), unidades de
// máximo distintas da unidade de dose (ANZCOR dosa adenosina em microg/kg e limita em mg),
// terapias que não são medicamento (energia elétrica, equipamento) e etapas que só existem
// sob orientação especializada.
//
// Regra geral: campo sem valor declarado na fonte é `null` + `requiresInstitutionalReview`.

export type ProtocolProfile =
  | "AHA_2025"
  | "ANZCOR_2026"
  | "INSTITUCIONAL_DRAFT"
  /** Quarto perfil, criado quando uma quarta organização entrou nas fontes. */
  | "UPTODATE_2026";

export type ProtocolStatus = "draft" | "pending_review" | "approved" | "archived";

export type TherapyType = "medication" | "electrical" | "equipment" | "checklist";

/** Unidades aceitas pelo motor. Não há conversão entre dimensões diferentes. */
export type MassUnit = "microgram" | "mg" | "g";
export type SubstanceUnit = "mmol" | "mol";
export type ChargeUnit = "mEq";
export type VolumeUnit = "mL" | "L";
export type EnergyUnit = "J";
export type AmountUnit = MassUnit | SubstanceUnit | ChargeUnit | VolumeUnit | EnergyUnit;

export interface ClinicalRuleSource {
  organization: string;
  documentTitle: string;
  documentFile: string;
  publicationYear: number;
  protocolProfile: ProtocolProfile;
  page?: number | null;
  section?: string | null;
  /** Texto extraído literalmente do documento, sem paráfrase que altere valores. */
  extractedTextSummary: string;
  reviewedAt?: string | null;
  reviewedBy?: string[] | null;
}

export interface DoseStep {
  step: string;
  /** Valor único por kg. `null` quando a fonte declara uma faixa. */
  dosePerKg: number | null;
  /** Faixa [min, max] por kg. `null` quando a fonte declara um valor único. */
  dosePerKgRange: [number, number] | null;
  /** Unidade por kg como escrita na fonte, ex.: "mg/kg", "microgram/kg", "J/kg", "mL/kg", "mmol/kg". */
  doseUnit: string;
  /** Comparador quando a fonte escreve ">=" (ex.: "Subsequent shocks ≥4 J/kg"). */
  dosePerKgComparator?: ">=" | "<=" | null;
  /** Teto por kg, quando a fonte o declara nessa forma (ex.: "maximum 10 J/kg"). */
  maxDosePerKg?: number | null;
  maxDosePerKgUnit?: string | null;

  maxDose: number | null;
  maxDoseUnit: AmountUnit | null;
  /** Escopo do máximo quando a fonte o qualifica: "single-dose", "per-dose", "each-single-dose". */
  maxDoseScope?: string | null;
  maxDoseNote?: string | null;
  /** Teto acumulado, quando declarado (ex.: flumazenil "can go up to total dose 2 mg"). */
  maxTotalDose?: number | null;
  maxTotalDoseUnit?: AmountUnit | null;

  minDose: number | null;
  minDoseUnit?: AmountUnit | null;
  minDoseNote?: string | null;

  /** Dose fixa, em massa, que não escala com o peso (ex.: 2 mg acima de 20 kg). */
  fixedDose?: number | null;
  fixedDoseRange?: [number, number] | null;
  fixedDoseUnit?: AmountUnit | null;
  fixedDoseComparator?: ">=" | "<=" | null;
  /** Faixa de peso em que a etapa vale. Ausente = etapa escolhida por cenário clínico. */
  appliesToWeightKg?: {
    min?: number;
    max?: number;
    /** Comparador como impresso na fonte: "<" e ">" deixam lacuna na fronteira. */
    comparator?: "<" | "<=" | ">" | ">=";
  } | null;
  /** Populações explicitamente fora da etapa (ex.: neonatos). */
  excludes?: string[];

  route: string | null;
  interval: string | null;
  administration: string | null;
  note: string | null;
  /** Etapa que a diretriz condiciona a parecer especializado; não é progressão automática. */
  requiresExpertAdvice?: boolean;
  requiresInstitutionalReview?: boolean;
}

export interface Presentation {
  description: string | null;
  descriptionNote?: string | null;
  concentrationValue: number | null;
  /** Ex.: "mg/mL", "microgram/mL", "mmol/mL". */
  concentrationUnit: string | null;
  /** Trecho literal da fonte que sustenta a apresentação. */
  verbatim?: string | null;
  requiresInstitutionalReview: boolean;
}

export interface DilutionOption {
  instruction: string;
  finalConcentrationValue: number;
  finalConcentrationUnit: string;
  source: { documentFile: string; page: number };
}

export interface ConflictFlag {
  id: string;
  status: "BLOQUEIA_PUBLICACAO" | "SEPARAR_POR_PERFIL" | "NAO_E_DIVERGENCIA";
}

export interface EquipmentFormula {
  item: string;
  formula: string | null;
  unit: string | null;
  appliesTo?: string | null;
  verbatim: string | null;
  note?: string | null;
  fixedValues?: Array<{ age: string; value: number; unit: string }>;
  weightBands?: Array<{
    minWeightKg?: number;
    maxWeightKg?: number;
    comparator?: string;
    size: number;
  }>;
  bandGapNote?: string | null;
  belowOneYear?: string | null;
  belowOneYearNote?: string | null;
  requiresInstitutionalReview?: boolean;
}

export interface ClinicalRule {
  id: string;
  profile: ProtocolProfile;
  name: string;
  indication: string;
  clinicalContext: string[];
  therapyType?: TherapyType;
  /** "negative" para recomendações de NÃO usar (ex.: bicarbonato na parada, ANZCOR). */
  recommendationType?: "positive" | "negative";
  doseSteps: DoseStep[];
  presentations: Presentation[];
  dilutionOptions: DilutionOption[];
  equipmentFormulas?: EquipmentFormula[];
  warnings: string[];
  contraindicationWarnings: string[];
  reassessmentInstruction?: string | null;
  protocolStatus: ProtocolStatus;
  requiresInstitutionalReview: boolean;
  /** Marca regras que não podem ser exibidas como conduta universal. */
  notUniversalConduct?: boolean;
  /** Selo permanente exigido para regras de fonte suplementar internacional. */
  developmentInterfaceBadge?: string;
  supplementarySource?: string;
  sources: ClinicalRuleSource[];
  /** Itens de lista de memorização (causas reversíveis). Só nomes, sem conduta. */
  checklistItems?: Array<{
    order: number;
    group?: "H" | "T";
    verbatim: string;
    pt: string;
  }>;
  /** Ids dos conflitos em clinical-rule-conflicts.md. */
  conflictFlags: string[];
}

export interface RuleBundle {
  schemaVersion: string;
  profile: ProtocolProfile;
  generatedAt: string;
  profileNotes: Record<string, unknown>;
  rules: ClinicalRule[];
}

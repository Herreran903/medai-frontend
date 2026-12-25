/** The 23 clinical entities MedAI looks for. */

export type EntityInfo = { type: string; name: string; unit?: string; about: string };

export type EntityGroup = { id: GroupId; title: string; items: EntityInfo[] };

export type GroupId = "ventilador" | "gases" | "signos" | "paciente" | "diagnostico";

/** In the order of the monitor. */
export const GROUPS: EntityGroup[] = [
  {
    id: "paciente",
    title: "Paciente",
    items: [
      { type: "EDAD", name: "Edad", unit: "años", about: "Edad del paciente" },
      { type: "PESO", name: "Peso", unit: "kg", about: "Peso del paciente" },
      { type: "TALLA", name: "Talla", unit: "cm", about: "Talla del paciente" },
      { type: "POSTURA", name: "Postura", about: "Posición del paciente en la cama" },
    ],
  },
  {
    id: "diagnostico",
    title: "Diagnóstico",
    items: [{ type: "DX", name: "Diagnóstico", about: "Diagnósticos escritos en la nota" }],
  },
  {
    id: "signos",
    title: "Signos",
    items: [
      { type: "FC", name: "FC", unit: "lpm", about: "Frecuencia cardiaca" },
      { type: "SAO2", name: "SaO₂", unit: "%", about: "Saturación de oxígeno" },
      { type: "PA", name: "PA", unit: "mmHg", about: "Presión arterial sistólica y diastólica" },
      { type: "PAM", name: "PAM", unit: "mmHg", about: "Presión arterial media" },
      { type: "TEMP", name: "Temp", unit: "°C", about: "Temperatura corporal" },
      { type: "GLICEMIA", name: "Glicemia", unit: "mg/dL", about: "Glucosa en sangre" },
    ],
  },
  {
    id: "gases",
    title: "Gases",
    items: [
      { type: "PH", name: "pH", about: "pH arterial" },
      { type: "PAO2", name: "PaO₂", unit: "mmHg", about: "Presión parcial de oxígeno" },
      {
        type: "PACO2",
        name: "PaCO₂",
        unit: "mmHg",
        about: "Presión parcial de dióxido de carbono",
      },
      { type: "HCO3", name: "HCO₃", unit: "mEq/L", about: "Bicarbonato" },
      { type: "BE", name: "BE", unit: "mEq/L", about: "Exceso de base" },
      { type: "PAFI", name: "PaFi", about: "Relación entre PaO₂ y FiO₂" },
    ],
  },
  {
    id: "ventilador",
    title: "Ventilador",
    items: [
      { type: "FR", name: "FR", unit: "rpm", about: "Frecuencia respiratoria" },
      { type: "VT", name: "VT", unit: "mL", about: "Volumen de aire de cada respiración" },
      { type: "MODO", name: "Modo", about: "Modo de ventilación, como AC/VC, SIMV, PSV o CPAP" },
      { type: "FIO2", name: "FiO₂", unit: "%", about: "Fracción inspirada de oxígeno" },
      {
        type: "PEEP",
        name: "PEEP",
        unit: "cmH₂O",
        about: "Presión positiva al final de la espiración",
      },
      { type: "I_E", name: "I:E", about: "Relación entre inspiración y espiración" },
    ],
  },
];

export const ENTITIES = GROUPS.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.id }))
);

const byType = new Map(ENTITIES.map((entity) => [entity.type, entity]));

export const entityInfo = (type: string) => byType.get(type);

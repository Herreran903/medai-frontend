/** The 23 clinical entities MedAI looks for. */

export type EntityInfo = {
  type: string;
  /** As it is written in a note. */
  name: string;
  unit?: string;
  /** A few words that fit under the number. */
  short: string;
  full: string;
  /** What it measures, for someone who does not work in intensive care. */
  means: string;
};

export type EntityGroup = { id: GroupId; title: string; items: EntityInfo[] };

export type GroupId = "ventilador" | "gases" | "signos" | "paciente" | "diagnostico";

/** In the order of the monitor. */
export const GROUPS: EntityGroup[] = [
  {
    id: "paciente",
    title: "Paciente",
    items: [
      {
        type: "EDAD",
        name: "Edad",
        unit: "años",
        short: "Edad",
        full: "Edad",
        means: "Años cumplidos del paciente",
      },
      {
        type: "PESO",
        name: "Peso",
        unit: "kg",
        short: "Peso",
        full: "Peso",
        means: "Cuánto pesa el paciente. Sirve para calcular dosis",
      },
      {
        type: "TALLA",
        name: "Talla",
        unit: "cm",
        short: "Talla",
        full: "Estatura",
        means: "Cuánto mide el paciente. De ahí sale el volumen de aire adecuado",
      },
      {
        type: "POSTURA",
        name: "Postura",
        short: "Postura",
        full: "Posición en la cama",
        means: "Cómo está acostado, por ejemplo boca abajo o semisentado",
      },
    ],
  },
  {
    id: "diagnostico",
    title: "Diagnóstico",
    items: [
      {
        type: "DX",
        name: "Diagnóstico",
        short: "Diagnóstico",
        full: "Diagnóstico",
        means: "Enfermedades y problemas que anotó el equipo médico",
      },
    ],
  },
  {
    id: "signos",
    title: "Signos",
    items: [
      {
        type: "FC",
        name: "FC",
        unit: "lpm",
        short: "Frecuencia cardiaca",
        full: "Frecuencia cardiaca",
        means: "Latidos del corazón en un minuto",
      },
      {
        type: "SAO2",
        name: "SaO₂",
        unit: "%",
        short: "Saturación de oxígeno",
        full: "Saturación de oxígeno",
        means: "Parte de la hemoglobina que lleva oxígeno",
      },
      {
        type: "PA",
        name: "PA",
        unit: "mmHg",
        short: "Presión arterial",
        full: "Presión arterial",
        means: "Fuerza de la sangre cuando el corazón late y cuando descansa",
      },
      {
        type: "PAM",
        name: "PAM",
        unit: "mmHg",
        short: "Presión arterial media",
        full: "Presión arterial media",
        means: "Promedio de la presión durante un latido completo",
      },
      {
        type: "TEMP",
        name: "Temp",
        unit: "°C",
        short: "Temperatura",
        full: "Temperatura",
        means: "Temperatura del cuerpo",
      },
      {
        type: "GLICEMIA",
        name: "Glicemia",
        unit: "mg/dL",
        short: "Azúcar en la sangre",
        full: "Glucosa en sangre",
        means: "Azúcar que hay en la sangre",
      },
    ],
  },
  {
    id: "gases",
    title: "Gases",
    items: [
      {
        type: "PH",
        name: "pH",
        short: "Acidez de la sangre",
        full: "pH arterial",
        means: "Qué tan ácida está la sangre",
      },
      {
        type: "PAO2",
        name: "PaO₂",
        unit: "mmHg",
        short: "Oxígeno en la sangre",
        full: "Presión parcial de oxígeno",
        means: "Oxígeno disuelto en la sangre de las arterias",
      },
      {
        type: "PACO2",
        name: "PaCO₂",
        unit: "mmHg",
        short: "Dióxido de carbono",
        full: "Presión parcial de dióxido de carbono",
        means: "Dióxido de carbono en la sangre. Sube cuando se respira poco",
      },
      {
        type: "HCO3",
        name: "HCO₃",
        unit: "mEq/L",
        short: "Bicarbonato",
        full: "Bicarbonato",
        means: "Sustancia que compensa la acidez de la sangre",
      },
      {
        type: "BE",
        name: "BE",
        unit: "mEq/L",
        short: "Exceso de base",
        full: "Exceso de base",
        means: "Cuánto le sobra o le falta a la sangre para equilibrar su acidez",
      },
      {
        type: "PAFI",
        name: "PaFi",
        short: "PaO₂ entre FiO₂",
        full: "Relación PaO₂ y FiO₂",
        means: "Qué tan bien pasa el oxígeno del pulmón a la sangre",
      },
    ],
  },
  {
    id: "ventilador",
    title: "Ventilador",
    items: [
      {
        type: "FR",
        name: "FR",
        unit: "rpm",
        short: "Frecuencia respiratoria",
        full: "Frecuencia respiratoria",
        means: "Respiraciones en un minuto",
      },
      {
        type: "VT",
        name: "VT",
        unit: "mL",
        short: "Volumen corriente",
        full: "Volumen corriente",
        means: "Aire que entra en cada respiración",
      },
      {
        type: "MODO",
        name: "Modo",
        short: "Modo de ventilación",
        full: "Modo de ventilación",
        means: "Cómo se reparten el trabajo de respirar la máquina y el paciente",
      },
      {
        type: "FIO2",
        name: "FiO₂",
        unit: "%",
        short: "Oxígeno del aire",
        full: "Fracción inspirada de oxígeno",
        means: "Parte de oxígeno que tiene el aire que recibe",
      },
      {
        type: "PEEP",
        name: "PEEP",
        unit: "cmH₂O",
        short: "Presión al final",
        full: "Presión positiva al final de la espiración",
        means: "Presión que mantiene abierto el pulmón cuando sale el aire",
      },
      {
        type: "I_E",
        name: "I:E",
        short: "Inspiración y espiración",
        full: "Relación inspiración y espiración",
        means: "Lo que dura tomar el aire frente a lo que dura botarlo",
      },
    ],
  },
];

export const ENTITIES = GROUPS.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.id }))
);

const byType = new Map(ENTITIES.map((entity) => [entity.type, entity]));

export const entityInfo = (type: string) => byType.get(type);

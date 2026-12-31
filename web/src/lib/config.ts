export const TITULAR_ID = 'Jorge_Francisco_de_Benito_Montoya';
export const HUB_PLACE_ID = 'Valladolid_Capital';

export const VALID_RAMAS = [
  'titular',
  'paterna',
  'paterna-colateral',
  'paterna-politica',
  'paterna-colateral-politica',
  'materna',
  'materna-colateral',
  'materna-politica',
  'materna-colateral-politica',
  'politica',
  'politica-egarmin',
  'colateral',
  'colateral-politica',
  'candidato',
] as const;

export const VALID_ESTADOS_EVIDENCIA = [
  'documentado',
  'documentado-indice',
  'documentado-familiar',
  'confirmado',
  'testimonio-familiar',
  'secundario',
  'pendiente-partida',
  'hipotesis',
  'candidato',
  'en-investigacion',
  'discrepancia',
  'descartado',
] as const;

export type RamaValue = (typeof VALID_RAMAS)[number];
export type EstadoEvidenciaValue = (typeof VALID_ESTADOS_EVIDENCIA)[number];

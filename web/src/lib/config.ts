import taxonomy from './vault/taxonomy.json' with { type: 'json' };

export const TITULAR_ID = taxonomy.titularId;
export const HUB_PLACE_ID = taxonomy.hubPlaceId;

export const VALID_RAMAS = taxonomy.validRamas;
export const VALID_ESTADOS_EVIDENCIA = taxonomy.validEstadosEvidencia;
export const VALID_SEXOS = taxonomy.validSexos;

export type RamaValue = (typeof VALID_RAMAS)[number];
export type EstadoEvidenciaValue = (typeof VALID_ESTADOS_EVIDENCIA)[number];
export type SexoValue = (typeof VALID_SEXOS)[number];

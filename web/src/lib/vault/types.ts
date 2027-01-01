export type NoteKind = 'persona' | 'fuente' | 'lugar' | 'pista';

export interface LinkEntry {
  href: string;
  title: string;
  kind: NoteKind;
}

export interface RelationLink {
  targetId: string;
  confidence: number;
  isHypothesis: boolean;
  label?: string;
}

export interface ExternalLinkItem {
  label: string;
  url: string;
  host: string;
  sourceTitle?: string;
}

export interface AttachmentItem {
  title: string;
  href: string;
  fileName: string;
  kind: 'pdf' | 'image' | 'file';
  page?: number;
  sourceId?: string;
  sourceTitle?: string;
}

export interface PersonRecord {
  id: string;
  slug: string;
  kind: 'persona';
  title: string;
  shortName: string;
  nombre: string;
  apellidos: string;
  sexo: 'M' | 'F' | 'U';
  generacion: number | null;
  rama: string;
  fiabilidadDatos: number;
  fiabilidadVinculo: number;
  estadoEvidencia: string;
  fechaNacimiento: string;
  lugarNacimiento: string;
  lugarNacimientoId: string;
  fechaDefuncion: string;
  lugarDefuncion: string;
  lugarDefuncionId: string;
  lifespan: string;
  subtitle: string;
  isLiving: boolean;
  fotoUrl?: string;
  fotoFuente?: string;
  attachments: AttachmentItem[];
  externalLinks: ExternalLinkItem[];
  ultimaActualizacion: string;
  tags: string[];
  filePath: string;
  parents: RelationLink[];
  spouses: RelationLink[];
  children: RelationLink[];
  siblings: RelationLink[];
  linkedFuentes: string[];
  linkedLugares: string[];
  linkedPistas: string[];
  backlinks: { id: string; title: string; kind: NoteKind; href: string }[];
  bodyMarkdown: string;
  bodyHtml: string;
}

export interface VaultNote {
  id: string;
  slug: string;
  kind: Exclude<NoteKind, 'persona'>;
  title: string;
  subtipo?: string;
  rama?: string;
  provincia?: string;
  pais?: string;
  lat?: number;
  lng?: number;
  fiabilidad: number;
  fiabilidadVinculo?: number;
  estadoEvidencia: string;
  fecha?: string;
  ultimaActualizacion: string;
  tags: string[];
  filePath: string;
  archivo?: string;
  signatura?: string;
  attachments: AttachmentItem[];
  externalLinks: ExternalLinkItem[];
  linkedPersonas: string[];
  backlinks: { id: string; title: string; kind: NoteKind; href: string }[];
  bodyMarkdown: string;
  bodyHtml: string;
}

export interface TimelineEvent {
  id: string;
  dateText: string;
  year: number | null;
  eventHtml: string;
  peopleIds: string[];
  peopleHtml: string;
  placeHtml: string;
  sourceHtml: string;
  reliabilityText: string;
}

export interface SearchItem {
  id: string;
  title: string;
  kind: NoteKind;
  href: string;
  subtitle: string;
  rama?: string;
  generacion?: number | null;
  tags: string[];
}

export interface ResearchActiveItem {
  id: string;
  titulo: string;
  rama: string;
  prioridad: string;
  estado: string;
  resumenHtml: string;
  accionHtml: string;
  referenciasHtml: string[];
}

export interface ResearchResolvedItem {
  id: string;
  investigacion: string;
  rama: string;
  resultadoHtml: string;
  evidenciaHtml: string;
  corroboracionHtml: string;
}

export interface ResearchWaitingItem {
  id: string;
  investigacion: string;
  rama: string;
  condicionHtml: string;
  referenciaHtml: string;
}

export interface ResearchDiscardedItem {
  id: string;
  pista: string;
  tipo: string;
  fecha: string;
  motivoHtml: string;
  fuenteHtml: string;
}

export interface ResearchNegativeSearchItem {
  id: string;
  consulta: string;
  fecha: string;
  coberturaHtml: string;
  notaHtml: string;
  fuenteHtml: string;
}

export interface ResearchData {
  ultimaActualizacion: string;
  activas: ResearchActiveItem[];
  resueltas: ResearchResolvedItem[];
  enEspera: ResearchWaitingItem[];
  descartadas: ResearchDiscardedItem[];
  busquedasNegativas: ResearchNegativeSearchItem[];
}

export type ContributionKind =
  | 'nuevas_personas'
  | 'correccion'
  | 'dato_biografico'
  | 'documento'
  | 'foto'
  | 'historia'
  | 'pista';

export type ContributionStatus = 'pendiente' | 'incorporada' | 'verificada' | 'descartada';

export type ContributionChannel = 'correo' | 'whatsapp' | 'presencial' | 'documento' | 'investigacion' | 'otro';

export interface ContributionRecord {
  id: string;
  fecha: string;
  colaboradorId: string;
  colaboradorNombre: string;
  relacion: string;
  esTitular: boolean;
  canal: ContributionChannel;
  tipo: ContributionKind;
  estado: ContributionStatus;
  rama: string;
  titulo: string;
  resumenText: string;
  resumenHtml: string;
  personasNuevas: number;
  datosCorregidos: number;
  documentosAportados: number;
  fotosAportadas: number;
  referenciasHtml: string[];
}

export interface ContributionsData {
  ultimaActualizacion: string;
  aportaciones: ContributionRecord[];
}

export interface VaultData {
  persons: PersonRecord[];
  personsById: Record<string, PersonRecord>;
  fuentes: VaultNote[];
  lugares: VaultNote[];
  pistas: VaultNote[];
  notesById: Record<string, VaultNote>;
  timeline: TimelineEvent[];
  research: ResearchData;
  contributions: ContributionsData;
  researchBoardHtml: string;
  searchIndex: SearchItem[];
  stats: {
    totalPersons: number;
    totalFuentes: number;
    totalLugares: number;
    totalPistas: number;
    generations: number[];
  };
}

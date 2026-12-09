export const GENDERS = ['MALE', 'FEMALE', 'OTHER', 'UNKNOWN'] as const;
export type Gender = (typeof GENDERS)[number];

export const RELATIONSHIP_TYPES = ['PARENT_CHILD', 'PARTNERSHIP'] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export const PARENTAL_TYPES = ['BIOLOGICAL', 'ADOPTIVE', 'STEP', 'FOSTER'] as const;
export type ParentalType = (typeof PARENTAL_TYPES)[number];

export const PARTNER_STATUSES = ['MARRIED', 'PARTNERED', 'DIVORCED', 'SEPARATED'] as const;
export type PartnerStatus = (typeof PARTNER_STATUSES)[number];

/** Relationship kinds offered by the "+" button on a member card. */
export const ADD_RELATION_TYPES = ['parent', 'child', 'spouse', 'sibling'] as const;
export type AddRelationType = (typeof ADD_RELATION_TYPES)[number];

/** `pdf` is accepted so the API can answer with a helpful error: PDFs are rendered in the browser. */
export const EXPORT_FORMATS = ['json', 'gedcom', 'pdf'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** A child can have at most this many biological parents. */
export const MAX_BIOLOGICAL_PARENTS = 2;

/** First name given to the placeholder parent created when a sibling is added to someone without parents. */
export const PLACEHOLDER_FIRST_NAME = 'Unknown';

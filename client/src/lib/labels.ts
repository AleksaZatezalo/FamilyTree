import type { AddRelationType, Gender, ParentalType, PartnerStatus } from '@familytree/shared';

export const GENDER_LABELS: Record<Gender, string> = {
  MALE: 'Male',
  FEMALE: 'Female',
  OTHER: 'Other',
  UNKNOWN: 'Unknown',
};

export const PARENTAL_TYPE_LABELS: Record<ParentalType, string> = {
  BIOLOGICAL: 'Biological',
  ADOPTIVE: 'Adoptive',
  STEP: 'Step',
  FOSTER: 'Foster',
};

export const PARTNER_STATUS_LABELS: Record<PartnerStatus, string> = {
  MARRIED: 'Married',
  PARTNERED: 'Partnered',
  DIVORCED: 'Divorced',
  SEPARATED: 'Separated',
};

export const RELATION_LABELS: Record<AddRelationType, string> = {
  parent: 'Parent',
  spouse: 'Partner',
  child: 'Child',
  sibling: 'Sibling',
};

/** Order of the "+" menu on a member card. */
export const RELATION_MENU_ORDER: readonly AddRelationType[] = [
  'parent',
  'spouse',
  'child',
  'sibling',
];

export const ENDED_PARTNER_STATUSES: readonly PartnerStatus[] = ['DIVORCED', 'SEPARATED'];

import type { Brand } from '../../../shared/domain/brand.js';
import { parseIdentifier } from '../../../shared/domain/identifiers.js';

export type EventId = Brand<string, 'EventId'>;
export const EventId = {
  of: (value: string): EventId => parseIdentifier<'EventId'>(value),
};

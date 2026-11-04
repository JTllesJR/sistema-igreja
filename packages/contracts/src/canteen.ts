import { z } from 'zod';

/**
 * Contratos da Cantina (módulo `canteen`, ADR 0027). Dinheiro em centavos inteiros; quantidades em MILÉSIMOS da unidade
 * (1,5 kg = 1500), também inteiras. Aqui só o formato; as regras ficam no domínio, que responde 422 com a mensagem.
 */

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD.');
const text = (max: number) => z.string().max(max);

export const CANTEEN_UNITS = ['un', 'kg', 'g', 'l', 'ml', 'pct', 'cx'] as const;
export const canteenUnitSchema = z.enum(CANTEEN_UNITS);
export type CanteenUnit = z.infer<typeof canteenUnitSchema>;

export const MOVEMENT_REASONS = ['PURCHASE', 'CONSUMPTION', 'LOSS'] as const;
export const movementReasonSchema = z.enum(MOVEMENT_REASONS);
export type MovementReason = z.infer<typeof movementReasonSchema>;

export const canteenQuerySchema = z.object({ congregationId: z.uuid() });
export type CanteenQuery = z.infer<typeof canteenQuerySchema>;

export const canteenCreatedSchema = z.object({ id: z.uuid() });

/** As congregações em que a pessoa vê a Cantina, com o nome (quem só tem a Cantina não lê congregações). */
export const canteenCongregationListSchema = z.array(
  z.object({ id: z.uuid(), name: z.string(), isHeadquarters: z.boolean() }),
);
export type CanteenCongregation = z.infer<
  typeof canteenCongregationListSchema
>[number];

export const productSchema = z.object({
  id: z.uuid(),
  congregationId: z.uuid(),
  name: z.string(),
  priceCents: z.number().int(),
  active: z.boolean(),
});
export type ProductView = z.infer<typeof productSchema>;
export const productListSchema = z.array(productSchema);

export const createProductRequestSchema = z.object({
  congregationId: z.uuid(),
  name: text(100),
  priceCents: z.number().int(),
});
export type CreateProductRequest = z.infer<typeof createProductRequestSchema>;

export const updateProductRequestSchema = z.object({
  name: text(100),
  priceCents: z.number().int(),
  active: z.boolean(),
});
export type UpdateProductRequest = z.infer<typeof updateProductRequestSchema>;

export const supplySchema = z.object({
  id: z.uuid(),
  congregationId: z.uuid(),
  name: z.string(),
  unit: canteenUnitSchema,
  costCents: z.number().int(),
  minimumMilli: z.number().int(),
  active: z.boolean(),
  balanceMilli: z.number().int(),
  /** Alerta de estoque mínimo. */
  belowMinimum: z.boolean(),
});
export type SupplyView = z.infer<typeof supplySchema>;

export const stockSchema = z.object({
  supplies: z.array(supplySchema),
  movements: z.array(
    z.object({
      id: z.uuid(),
      supplyId: z.uuid(),
      reason: movementReasonSchema,
      quantityMilli: z.number().int(),
      note: z.string().nullable(),
      date: isoDate,
    }),
  ),
});
export type StockView = z.infer<typeof stockSchema>;

const supplyFields = {
  name: text(100),
  unit: canteenUnitSchema,
  costCents: z.number().int(),
  minimumMilli: z.number().int(),
};

export const createSupplyRequestSchema = z.object({
  congregationId: z.uuid(),
  ...supplyFields,
});
export type CreateSupplyRequest = z.infer<typeof createSupplyRequestSchema>;

export const updateSupplyRequestSchema = z.object({
  ...supplyFields,
  active: z.boolean(),
});
export type UpdateSupplyRequest = z.infer<typeof updateSupplyRequestSchema>;

export const recordMovementRequestSchema = z.object({
  supplyId: z.uuid(),
  reason: movementReasonSchema,
  quantityMilli: z.number().int(),
  note: text(300).nullable(),
  date: isoDate,
});
export type RecordMovementRequest = z.infer<typeof recordMovementRequestSchema>;

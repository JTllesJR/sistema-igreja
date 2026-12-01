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
  /** A aba do Vender (ADR 0033); `null` = sem categoria. */
  categoryId: z.uuid().nullable(),
  /** A foto (ADR 0033): `GET /canteen/products/:id/photo`; muda a cada troca (serve de chave de cache). */
  photoId: z.uuid().nullable(),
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
  /** Ausente, a categoria fica como está; `null` tira da categoria. */
  categoryId: z.uuid().nullable().optional(),
});
export type UpdateProductRequest = z.infer<typeof updateProductRequestSchema>;

/** Categoria do cardápio (ADR 0033): vira uma aba do Vender, na ordem de `position`. */
export const canteenCategorySchema = z.object({
  id: z.uuid(),
  congregationId: z.uuid(),
  name: z.string(),
  position: z.number().int(),
  /** Quantos produtos estão nela: apagar só com zero. */
  productCount: z.number().int(),
});
export type CanteenCategoryView = z.infer<typeof canteenCategorySchema>;
export const canteenCategoryListSchema = z.array(canteenCategorySchema);

export const createCanteenCategoryRequestSchema = z.object({
  congregationId: z.uuid(),
  name: text(100),
});
export type CreateCanteenCategoryRequest = z.infer<
  typeof createCanteenCategoryRequestSchema
>;

export const updateCanteenCategoryRequestSchema = z.object({
  name: text(100),
  position: z.number().int().min(0),
});
export type UpdateCanteenCategoryRequest = z.infer<
  typeof updateCanteenCategoryRequestSchema
>;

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

// --- Fatia 2: caixa rápido e fiado (ADR 0027, item 9) ----------------------------------------------------------------

export const PAYMENT_METHODS = ['CASH', 'PIX', 'CARD', 'CREDIT'] as const;
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;
export const RECEIPT_METHODS = ['CASH', 'PIX', 'CARD'] as const;
export const receiptMethodSchema = z.enum(RECEIPT_METHODS);
export type ReceiptMethod = z.infer<typeof receiptMethodSchema>;

/** O caixa de um dia: a data é a do celular (o servidor só confere se é hoje ou ontem em UTC). */
export const registerQuerySchema = z.object({
  congregationId: z.uuid(),
  date: isoDate,
});
export type RegisterQuery = z.infer<typeof registerQuerySchema>;

export const openRegisterRequestSchema = z.object({
  congregationId: z.uuid(),
  date: isoDate,
  openingCents: z.number().int(),
});
export type OpenRegisterRequest = z.infer<typeof openRegisterRequestSchema>;

const cancelledSchema = z
  .object({ reason: z.string(), at: z.string() })
  .nullable();

export const saleViewSchema = z.object({
  id: z.uuid(),
  soldAt: z.string(),
  method: paymentMethodSchema,
  totalCents: z.number().int(),
  memberId: z.uuid().nullable(),
  memberName: z.string().nullable(),
  items: z.array(
    z.object({
      productId: z.uuid(),
      quantity: z.number().int(),
      unitPriceCents: z.number().int(),
    }),
  ),
  cancelled: cancelledSchema,
});
export type SaleView = z.infer<typeof saleViewSchema>;

export const paymentViewSchema = z.object({
  id: z.uuid(),
  receivedAt: z.string(),
  memberId: z.uuid(),
  memberName: z.string().nullable(),
  amountCents: z.number().int(),
  method: receiptMethodSchema,
  cancelled: cancelledSchema,
});
export type PaymentView = z.infer<typeof paymentViewSchema>;

// --- Fatia 3: movimentos, fechamento e relatórios (ADR 0027, item 10) ------------------------------------------------

export const CASH_ENTRY_KINDS = ['SUPPLY', 'WITHDRAWAL', 'EXPENSE'] as const;
export const cashEntryKindSchema = z.enum(CASH_ENTRY_KINDS);
export type CashEntryKind = z.infer<typeof cashEntryKindSchema>;

export const cashEntryViewSchema = z.object({
  id: z.uuid(),
  kind: cashEntryKindSchema,
  method: receiptMethodSchema,
  amountCents: z.number().int(),
  description: z.string(),
  createdAt: z.string(),
  reversesId: z.uuid().nullable(),
  reversed: z.boolean(),
});
export type CashEntryView = z.infer<typeof cashEntryViewSchema>;

export const closingSchema = z.object({
  at: z.string(),
  expectedCents: z.number().int(),
  countedCents: z.number().int(),
  /** Contado − esperado: negativo é falta; positivo, sobra. */
  differenceCents: z.number().int(),
  note: z.string().nullable(),
});
export type ClosingView = z.infer<typeof closingSchema>;

const registerTotalsSchema = z.object({
  salesCents: z.record(paymentMethodSchema, z.number().int()),
  receivedCents: z.record(receiptMethodSchema, z.number().int()),
  entriesCents: z.record(cashEntryKindSchema, z.number().int()),
  /** O que deve haver na gaveta agora: troco + dinheiro que entrou − o que saiu em dinheiro. */
  cashInDrawerCents: z.number().int(),
});

export const registerSchema = z.object({
  session: z
    .object({
      id: z.uuid(),
      date: isoDate,
      openingCents: z.number().int(),
      closing: closingSchema.nullable(),
    })
    .nullable(),
  sales: z.array(saleViewSchema),
  payments: z.array(paymentViewSchema),
  entries: z.array(cashEntryViewSchema),
  totals: registerTotalsSchema,
});
export type RegisterView = z.infer<typeof registerSchema>;

export const cashEntryRequestSchema = z.object({
  sessionId: z.uuid(),
  kind: cashEntryKindSchema,
  method: receiptMethodSchema,
  amountCents: z.number().int(),
  description: text(200),
});
export type CashEntryRequest = z.infer<typeof cashEntryRequestSchema>;

export const closeRegisterRequestSchema = z.object({
  countedCents: z.number().int(),
  note: text(300),
});
export type CloseRegisterRequest = z.infer<typeof closeRegisterRequestSchema>;

/** Período do histórico e do relatório (até 3 meses, conferido no servidor). */
export const canteenPeriodSchema = z.object({
  congregationId: z.uuid(),
  from: isoDate,
  to: isoDate,
});
export type CanteenPeriod = z.infer<typeof canteenPeriodSchema>;

/** O histórico dos caixas: a consulta do Tesoureiro. Sem nomes de membros. */
export const registerHistorySchema = z.array(
  z.object({
    id: z.uuid(),
    date: isoDate,
    openingCents: z.number().int(),
    totals: registerTotalsSchema,
    closing: closingSchema.nullable(),
  }),
);
export type RegisterHistory = z.infer<typeof registerHistorySchema>;

const countAndTotal = z.object({
  count: z.number().int(),
  totalCents: z.number().int(),
});

export const salesReportSchema = z.object({
  byMethod: z.record(paymentMethodSchema, countAndTotal),
  byDay: z.array(countAndTotal.extend({ date: isoDate })),
  byProduct: z.array(
    z.object({
      productId: z.uuid(),
      name: z.string(),
      quantity: z.number().int(),
      totalCents: z.number().int(),
      /** A hora cheia (0 a 23, em Brasília) em que mais vendeu. */
      peakHour: z.number().int(),
    }),
  ),
  cancelled: countAndTotal,
});
export type SalesReport = z.infer<typeof salesReportSchema>;

/** A tela manda produto e quantidade; o preço vem do cardápio, no servidor. */
export const sellRequestSchema = z.object({
  sessionId: z.uuid(),
  items: z
    .array(z.object({ productId: z.uuid(), quantity: z.number().int() }))
    .max(50),
  method: paymentMethodSchema,
  memberId: z.uuid().nullable(),
});
export type SellRequest = z.infer<typeof sellRequestSchema>;

export const saleCreatedSchema = z.object({
  id: z.uuid(),
  totalCents: z.number().int(),
});

export const cancelRequestSchema = z.object({ reason: text(200) });
export type CancelRequest = z.infer<typeof cancelRequestSchema>;

/** Cliente da Cantina (ADR 0033): quem compra e não é membro. `phone` só com os dígitos (10 ou 11). */
export const canteenCustomerSchema = z.object({
  id: z.uuid(),
  congregationId: z.uuid(),
  name: z.string(),
  phone: z.string().nullable(),
});
export type CanteenCustomerView = z.infer<typeof canteenCustomerSchema>;
export const canteenCustomerListSchema = z.array(canteenCustomerSchema);

export const canteenCustomerQuerySchema = z.object({
  congregationId: z.uuid(),
  search: text(100).optional(),
});
export type CanteenCustomerQuery = z.infer<typeof canteenCustomerQuerySchema>;

export const saveCanteenCustomerRequestSchema = z.object({
  name: text(100),
  /** Do jeito que a pessoa digitou ("(27) 99999-1234"); o servidor guarda só os dígitos. Vazio ou null = sem telefone. */
  phone: text(30).nullable(),
});
export type SaveCanteenCustomerRequest = z.infer<
  typeof saveCanteenCustomerRequestSchema
>;
export const createCanteenCustomerRequestSchema =
  saveCanteenCustomerRequestSchema.extend({ congregationId: z.uuid() });
export type CreateCanteenCustomerRequest = z.infer<
  typeof createCanteenCustomerRequestSchema
>;

/** Quem compra, na busca única do pedido: um membro ou um cliente da Cantina. */
export const canteenBuyerSchema = z.object({
  kind: z.enum(['member', 'customer']),
  id: z.uuid(),
  name: z.string(),
  phone: z.string().nullable(),
});
export type CanteenBuyerView = z.infer<typeof canteenBuyerSchema>;
export const canteenBuyerListSchema = z.array(canteenBuyerSchema);
export const canteenBuyerSearchSchema = z.object({
  congregationId: z.uuid(),
  search: text(100),
});
export type CanteenBuyerSearch = z.infer<typeof canteenBuyerSearchSchema>;

export const canteenMemberSearchSchema = z.object({
  congregationId: z.uuid(),
  search: text(100),
});
export type CanteenMemberSearch = z.infer<typeof canteenMemberSearchSchema>;
export const canteenMemberListSchema = z.array(
  z.object({ id: z.uuid(), fullName: z.string() }),
);

export const debtorsSchema = z.object({
  limitCents: z.number().int().nullable(),
  debtors: z.array(
    z.object({
      memberId: z.uuid(),
      fullName: z.string(),
      debtCents: z.number().int(),
      oldestOpenDate: isoDate,
    }),
  ),
});
export type DebtorsView = z.infer<typeof debtorsSchema>;

export const memberCreditQuerySchema = z.object({
  congregationId: z.uuid(),
  memberId: z.uuid(),
});
export type MemberCreditQuery = z.infer<typeof memberCreditQuerySchema>;

export const memberCreditSchema = z.object({
  memberId: z.uuid(),
  fullName: z.string(),
  debtCents: z.number().int(),
  oldestOpenDate: isoDate.nullable(),
  limitCents: z.number().int().nullable(),
  entries: z.array(
    z.object({
      kind: z.enum(['SALE', 'PAYMENT']),
      id: z.uuid(),
      date: isoDate,
      at: z.string(),
      amountCents: z.number().int(),
      method: paymentMethodSchema,
      cancelled: cancelledSchema,
    }),
  ),
});
export type MemberCreditView = z.infer<typeof memberCreditSchema>;

export const receivePaymentRequestSchema = z.object({
  sessionId: z.uuid(),
  memberId: z.uuid(),
  amountCents: z.number().int(),
  method: receiptMethodSchema,
});
export type ReceivePaymentRequest = z.infer<typeof receivePaymentRequestSchema>;

/** `null` tira o limite; zero desliga o fiado na congregação. */
export const creditLimitRequestSchema = z.object({
  congregationId: z.uuid(),
  limitCents: z.number().int().nullable(),
});
export type CreditLimitRequest = z.infer<typeof creditLimitRequestSchema>;

// --- Pedidos (ADR 0033) -----------------------------------------------------------------------------------------------

/** Quem compra, na tela: membro, cliente da Cantina ou um nome digitado (que pode virar cliente com `save`). */
export const canteenBuyerInputSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('member'), id: z.uuid() }),
  z.object({ kind: z.literal('customer'), id: z.uuid() }),
  z.object({
    kind: z.literal('name'),
    name: text(100),
    save: z.boolean().optional(),
    phone: text(30).nullable().optional(),
  }),
]);
export type CanteenBuyerInput = z.infer<typeof canteenBuyerInputSchema>;

const orderItemsSchema = z
  .array(z.object({ productId: z.uuid(), quantity: z.number().int() }))
  .max(50);

export const createCanteenOrderRequestSchema = z.object({
  /** O caixa aberto de hoje: sem caixa aberto não se faz pedido. */
  sessionId: z.uuid(),
  buyer: canteenBuyerInputSchema,
  items: orderItemsSchema,
});
export type CreateCanteenOrderRequest = z.infer<
  typeof createCanteenOrderRequestSchema
>;

export const updateCanteenOrderRequestSchema = z.object({
  buyer: canteenBuyerInputSchema.optional(),
  items: orderItemsSchema.optional(),
});
export type UpdateCanteenOrderRequest = z.infer<
  typeof updateCanteenOrderRequestSchema
>;

export const receiveCanteenOrderRequestSchema = z.object({
  /** O caixa aberto de HOJE: é nele que o dinheiro entra. */
  sessionId: z.uuid(),
  method: paymentMethodSchema,
});
export type ReceiveCanteenOrderRequest = z.infer<
  typeof receiveCanteenOrderRequestSchema
>;
export const canteenOrderReceivedSchema = z.object({
  saleId: z.uuid(),
  totalCents: z.number().int(),
});

export const canteenOrderSchema = z.object({
  id: z.uuid(),
  congregationId: z.uuid(),
  number: z.number().int(),
  buyer: z.object({
    kind: z.enum(['member', 'customer', 'name']),
    id: z.uuid().nullable(),
    name: z.string(),
    phone: z.string().nullable(),
  }),
  items: z.array(
    z.object({
      productId: z.uuid(),
      name: z.string(),
      quantity: z.number().int(),
      unitPriceCents: z.number().int(),
      /** O produto ainda está à venda; fora do cardápio, o pedido se recebe com o preço guardado. */
      available: z.boolean(),
    }),
  ),
  totalCents: z.number().int(),
  createdAt: z.string(),
  status: z.enum(['OPEN', 'RECEIVED', 'CANCELLED']),
  saleId: z.uuid().nullable(),
});
export type CanteenOrderView = z.infer<typeof canteenOrderSchema>;
export const canteenOrderListSchema = z.array(canteenOrderSchema);

export const canteenOrdersQuerySchema = z.discriminatedUnion('view', [
  z.object({ congregationId: z.uuid(), view: z.literal('open') }),
  z.object({
    congregationId: z.uuid(),
    view: z.literal('received'),
    date: isoDate,
  }),
]);
export type CanteenOrdersQuery = z.infer<typeof canteenOrdersQuerySchema>;
export const canteenOpenOrdersCountSchema = z.object({
  count: z.number().int(),
  totalCents: z.number().int(),
  /** Quando foi feito o pedido aberto mais antigo (o aviso dos dias anteriores); sem pedidos, nulo. */
  oldestCreatedAt: z.string().nullable(),
});
export type CanteenOpenOrders = z.infer<typeof canteenOpenOrdersCountSchema>;

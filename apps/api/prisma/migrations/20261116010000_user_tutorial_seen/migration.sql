-- Tutorial de primeiro acesso (ADR 0030): quando a pessoa o concluiu ou pulou. Nulo = ainda vai vê-lo.
ALTER TABLE "user_account" ADD COLUMN "tutorial_seen_at" TIMESTAMPTZ(3);

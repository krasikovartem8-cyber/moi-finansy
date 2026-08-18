-- Таблица платежей ЮKassa для подписок
CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
    plan_id VARCHAR(20) NOT NULL CHECK (plan_id IN ('standard', 'premium')),
    yookassa_payment_id VARCHAR(100),
    amount_rub DECIMAL(10,2) NOT NULL,
    status VARCHAR(30) DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'canceled', 'failed')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payments_user_plan ON payments(user_id, plan_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

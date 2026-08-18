-- Миграция для добавления subscription_plan и таблицы отслеживания ИИ запросов

-- Добавляем колонку subscription_plan в users
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS subscription_plan VARCHAR(20) DEFAULT 'basic' 
CHECK (subscription_plan IN ('basic', 'standard', 'premium'));

-- Обновляем существующих пользователей с role='premium' на subscription_plan='premium'
UPDATE users 
SET subscription_plan = 'premium' 
WHERE role = 'premium' AND subscription_plan = 'basic';

-- Создаем таблицу для отслеживания ИИ запросов по дням
CREATE TABLE IF NOT EXISTS ai_requests_daily (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
    request_date DATE NOT NULL DEFAULT CURRENT_DATE,
    request_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, request_date)
);

-- Создаем индекс для оптимизации
CREATE INDEX IF NOT EXISTS idx_ai_requests_daily_user_date ON ai_requests_daily(user_id, request_date);

-- Триггер для обновления updated_at
CREATE TRIGGER update_ai_requests_daily_updated_at 
    BEFORE UPDATE ON ai_requests_daily
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

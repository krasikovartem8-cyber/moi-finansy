-- ============================================
-- Миграция существующей БД к 3NF (третья нормальная форма)
-- ВНИМАНИЕ: Этот скрипт изменяет структуру существующей БД
-- ============================================

-- Шаг 1: Создание справочника банков
CREATE TABLE IF NOT EXISTS banks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) UNIQUE NOT NULL,
    display_name_ru VARCHAR(255) NOT NULL,
    display_name_en VARCHAR(255) NOT NULL,
    logo_emoji VARCHAR(10) DEFAULT '🏦',
    api_supported BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Шаг 2: Вставка данных в справочник банков
INSERT INTO banks (name, display_name_ru, display_name_en, logo_emoji, api_supported) VALUES
    ('tinkoff', 'Тинькофф', 'Tinkoff', '💳', TRUE),
    ('sberbank', 'Сбербанк', 'Sberbank', '🏦', TRUE)
ON CONFLICT (name) DO NOTHING;

-- Шаг 3: Добавление колонки bank_id в bank_accounts
ALTER TABLE bank_accounts 
ADD COLUMN IF NOT EXISTS bank_id UUID REFERENCES banks(id) ON DELETE RESTRICT;

-- Шаг 4: Заполнение bank_id на основе bank_name
UPDATE bank_accounts ba
SET bank_id = (
    SELECT id FROM banks b 
    WHERE LOWER(b.name) = LOWER(ba.bank_name)
       OR LOWER(b.display_name_ru) = LOWER(ba.bank_name)
       OR LOWER(b.display_name_en) = LOWER(ba.bank_name)
    LIMIT 1
)
WHERE bank_id IS NULL;

-- Если bank_name не найден, создаем запись в справочнике
INSERT INTO banks (name, display_name_ru, display_name_en, logo_emoji, api_supported)
SELECT DISTINCT 
    LOWER(REPLACE(REPLACE(REPLACE(ba.bank_name, ' ', '_'), '-', '_'), '.', '')),
    ba.bank_name,
    ba.bank_name,
    '🏦',
    FALSE
FROM bank_accounts ba
WHERE ba.bank_id IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM banks b 
      WHERE LOWER(b.name) = LOWER(REPLACE(REPLACE(REPLACE(ba.bank_name, ' ', '_'), '-', '_'), '.', ''))
         OR LOWER(b.display_name_ru) = LOWER(ba.bank_name)
         OR LOWER(b.display_name_en) = LOWER(ba.bank_name)
  );

-- Обновляем bank_id для оставшихся записей
UPDATE bank_accounts ba
SET bank_id = (
    SELECT id FROM banks b 
    WHERE LOWER(b.name) = LOWER(REPLACE(REPLACE(REPLACE(ba.bank_name, ' ', '_'), '-', '_'), '.', ''))
       OR LOWER(b.display_name_ru) = LOWER(ba.bank_name)
       OR LOWER(b.display_name_en) = LOWER(ba.bank_name)
    LIMIT 1
)
WHERE bank_id IS NULL;

-- Шаг 5: Добавление колонки bank_id в bank_connections
ALTER TABLE bank_connections 
ADD COLUMN IF NOT EXISTS bank_id UUID REFERENCES banks(id) ON DELETE RESTRICT;

-- Шаг 6: Заполнение bank_id в bank_connections на основе bank_name
UPDATE bank_connections bc
SET bank_id = (
    SELECT id FROM banks b 
    WHERE LOWER(b.name) = LOWER(bc.bank_name)
       OR LOWER(b.display_name_ru) = LOWER(bc.bank_name)
       OR LOWER(b.display_name_en) = LOWER(bc.bank_name)
    LIMIT 1
)
WHERE bank_id IS NULL;

-- Если bank_name не найден, создаем запись в справочнике
INSERT INTO banks (name, display_name_ru, display_name_en, logo_emoji, api_supported)
SELECT DISTINCT 
    LOWER(REPLACE(REPLACE(REPLACE(bc.bank_name, ' ', '_'), '-', '_'), '.', '')),
    bc.bank_name,
    bc.bank_name,
    '🏦',
    FALSE
FROM bank_connections bc
WHERE bc.bank_id IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM banks b 
      WHERE LOWER(b.name) = LOWER(REPLACE(REPLACE(REPLACE(bc.bank_name, ' ', '_'), '-', '_'), '.', ''))
         OR LOWER(b.display_name_ru) = LOWER(bc.bank_name)
         OR LOWER(b.display_name_en) = LOWER(bc.bank_name)
  );

-- Обновляем bank_id для оставшихся записей
UPDATE bank_connections bc
SET bank_id = (
    SELECT id FROM banks b 
    WHERE LOWER(b.name) = LOWER(REPLACE(REPLACE(REPLACE(bc.bank_name, ' ', '_'), '-', '_'), '.', ''))
       OR LOWER(b.display_name_ru) = LOWER(bc.bank_name)
       OR LOWER(b.display_name_en) = LOWER(bc.bank_name)
    LIMIT 1
)
WHERE bank_id IS NULL;

-- Шаг 7: Сделать bank_id обязательным в bank_accounts
ALTER TABLE bank_accounts 
ALTER COLUMN bank_id SET NOT NULL;

-- Шаг 8: Сделать bank_id обязательным в bank_connections
ALTER TABLE bank_connections 
ALTER COLUMN bank_id SET NOT NULL;

-- Шаг 9: Создание индексов для новых колонок
CREATE INDEX IF NOT EXISTS idx_bank_accounts_bank_id ON bank_accounts(bank_id);
CREATE INDEX IF NOT EXISTS idx_bank_connections_bank_id ON bank_connections(bank_id);

-- Шаг 10: Удаление старых колонок bank_name (ОСТОРОЖНО: раскомментируйте только после проверки!)
-- ALTER TABLE bank_accounts DROP COLUMN IF EXISTS bank_name;
-- ALTER TABLE bank_connections DROP COLUMN IF EXISTS bank_name;

-- ============================================
-- ПРОВЕРКА МИГРАЦИИ
-- ============================================

-- Проверка, что все записи имеют bank_id
DO $$
DECLARE
    accounts_without_bank INTEGER;
    connections_without_bank INTEGER;
BEGIN
    SELECT COUNT(*) INTO accounts_without_bank 
    FROM bank_accounts 
    WHERE bank_id IS NULL;
    
    SELECT COUNT(*) INTO connections_without_bank 
    FROM bank_connections 
    WHERE bank_id IS NULL;
    
    IF accounts_without_bank > 0 THEN
        RAISE WARNING 'Найдено % записей в bank_accounts без bank_id', accounts_without_bank;
    END IF;
    
    IF connections_without_bank > 0 THEN
        RAISE WARNING 'Найдено % записей в bank_connections без bank_id', connections_without_bank;
    END IF;
    
    IF accounts_without_bank = 0 AND connections_without_bank = 0 THEN
        RAISE NOTICE '✅ Миграция успешно завершена! Все записи имеют bank_id';
    END IF;
END $$;

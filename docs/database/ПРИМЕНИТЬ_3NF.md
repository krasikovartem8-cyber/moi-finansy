# 🗄️ Применение нормализации 3NF к базе данных

## 📋 Что нужно сделать

Ваша база данных была нормализована до **3NF (третья нормальная форма)**. Теперь нужно применить изменения к существующей БД.

## ✅ Шаг 1: Применить новую схему

### 🎯 РЕКОМЕНДУЕТСЯ: Использовать Python скрипт

**Самый простой способ - использовать готовый скрипт:**

```powershell
cd "C:\Users\Comp\Desktop\диплом\backend"
..\venv\Scripts\Activate.ps1
python apply_schema.py
```

Скрипт автоматически:
- ✅ Подключится к БД используя параметры из `.env`
- ✅ Применит всю схему из `database_schema.sql`
- ✅ Покажет прогресс и результаты
- ✅ Проверит созданные таблицы

### Вариант Б: Если в БД уже есть данные (миграция)

Если у вас уже есть данные в БД, сначала выполните миграцию:

```powershell
cd "C:\Users\Comp\Desktop\диплом\backend"
..\venv\Scripts\Activate.ps1
python migrate_to_3nf.py
```

Скрипт автоматически:
- ✅ Создаст справочник банков
- ✅ Добавит колонку `bank_id` в существующие таблицы
- ✅ Заполнит `bank_id` на основе `bank_name`
- ✅ Проверит результаты миграции

### Вариант В: Через psql (если установлен)

Если у вас установлен PostgreSQL и `psql` доступен в PATH:

```powershell
cd "C:\Users\Comp\Desktop\диплом\backend"
psql -U postgres -d myfinances -f database_schema.sql
```

**Или с полным путем:**
```powershell
& "C:\Program Files\PostgreSQL\15\bin\psql.exe" -U postgres -d myfinances -f database_schema.sql
```

## ✅ Шаг 2: Проверка миграции

После миграции проверьте:

```sql
-- Проверка справочника банков
SELECT * FROM banks;

-- Проверка, что все записи имеют bank_id
SELECT COUNT(*) as accounts_without_bank FROM bank_accounts WHERE bank_id IS NULL;
SELECT COUNT(*) as connections_without_bank FROM bank_connections WHERE bank_id IS NULL;
```

Оба запроса должны вернуть `0`.

## ✅ Шаг 3: Перезапуск Backend

После применения миграции перезапустите backend:

```powershell
# Остановите текущий backend (Ctrl+C)
# Затем запустите снова
cd "C:\Users\Comp\Desktop\диплом\backend"
..\venv\Scripts\Activate.ps1
uvicorn server:app --reload --port 8000
```

## 🔍 Что изменилось?

1. **Создана таблица `banks`** - справочник банков (устранение транзитивных зависимостей)
2. **Таблица `bank_accounts`** теперь использует `bank_id` вместо `bank_name`
3. **Таблица `bank_connections`** теперь использует `bank_id` вместо `bank_name`
4. **Каскадные операции настроены:**
   - `ON DELETE CASCADE` - при удалении пользователя удаляются все его данные
   - `ON DELETE RESTRICT` - нельзя удалить банк, если есть счета/подключения
   - `ON DELETE SET NULL` - при удалении категории category_id становится NULL
   - `ON UPDATE CASCADE` - при обновлении ID автоматически обновляются все FK
5. **Созданы представления (VIEWs)** для удобных запросов
6. **Код обновлен** для работы с новой структурой

**👉 Подробнее:** `backend/КАСКАДНЫЕ_ОПЕРАЦИИ_3NF.md`

## ⚠️ Важно

- **Колонка `bank_name`** временно оставлена в таблицах для обратной совместимости
- После проверки работы приложения можно удалить `bank_name` (раскомментировать в `migrate_to_3nf.sql`)
- Все новые записи автоматически используют `bank_id`

## 📚 Дополнительная информация

См. файл `backend/НОРМАЛИЗАЦИЯ_3NF.md` для подробного описания изменений.

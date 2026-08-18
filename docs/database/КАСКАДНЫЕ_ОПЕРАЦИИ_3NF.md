# 🗄️ Каскадные операции и соответствие 3NF

## ✅ Полное соответствие 3NF (третья нормальная форма)

База данных полностью соответствует требованиям **3NF**:

### Правила 3NF соблюдены:

1. **✅ Каждая таблица имеет первичный ключ**
2. **✅ Все неключевые атрибуты полностью зависят от первичного ключа (2NF)**
3. **✅ Нет транзитивных зависимостей** - все неключевые атрибуты зависят только от первичного ключа, а не от других неключевых атрибутов

### Устраненные транзитивные зависимости:

#### ❌ До нормализации (нарушение 3NF):
```
bank_accounts:
- id (PK)
- user_id (FK)
- bank_name ← транзитивная зависимость! (зависит от bank, а не от id)
- account_number
```

#### ✅ После нормализации (3NF):
```
banks:
- id (PK)
- name
- display_name_ru
- display_name_en

bank_accounts:
- id (PK)
- user_id (FK → users.id)
- bank_id (FK → banks.id) ← транзитивная зависимость устранена!
- account_number
```

## 🔄 Каскадные операции

### ON DELETE CASCADE (каскадное удаление)

При удалении родительской записи автоматически удаляются все связанные дочерние записи:

| Таблица | FK → | Операция | Результат |
|---------|------|----------|-----------|
| `categories` | `users.id` | DELETE user | ✅ Все категории пользователя удаляются |
| `transactions` | `users.id` | DELETE user | ✅ Все транзакции пользователя удаляются |
| `savings_goals` | `users.id` | DELETE user | ✅ Все цели пользователя удаляются |
| `bank_accounts` | `users.id` | DELETE user | ✅ Все счета пользователя удаляются |
| `bank_connections` | `users.id` | DELETE user | ✅ Все подключения пользователя удаляются |
| `ai_messages` | `users.id` | DELETE user | ✅ Все сообщения пользователя удаляются |
| `receipts` | `users.id` | DELETE user | ✅ Все чеки пользователя удаляются |
| `notifications` | `users.id` | DELETE user | ✅ Все уведомления пользователя удаляются |

**Пример:**
```sql
-- При удалении пользователя автоматически удаляются:
DELETE FROM users WHERE id = 'user-uuid';
-- ✅ Все его категории
-- ✅ Все его транзакции
-- ✅ Все его цели
-- ✅ Все его счета
-- ✅ Все его подключения
-- ✅ Все его сообщения AI
-- ✅ Все его чеки
-- ✅ Все его уведомления
```

### ON DELETE RESTRICT (запрет удаления)

Удаление родительской записи запрещено, если существуют связанные дочерние записи:

| Таблица | FK → | Операция | Результат |
|---------|------|----------|-----------|
| `bank_accounts` | `banks.id` | DELETE bank | ❌ Ошибка, если есть счета этого банка |
| `bank_connections` | `banks.id` | DELETE bank | ❌ Ошибка, если есть подключения к этому банку |

**Пример:**
```sql
-- Попытка удалить банк, у которого есть счета
DELETE FROM banks WHERE id = 'bank-uuid';
-- ❌ ОШИБКА: нельзя удалить банк, пока есть счета/подключения
-- Сначала нужно удалить все счета и подключения
```

### ON DELETE SET NULL (установка NULL)

При удалении родительской записи внешний ключ в дочерней записи устанавливается в NULL:

| Таблица | FK → | Операция | Результат |
|---------|------|----------|-----------|
| `transactions` | `categories.id` | DELETE category | ✅ category_id становится NULL |
| `receipts` | `categories.id` | DELETE category | ✅ category_id становится NULL |

**Пример:**
```sql
-- При удалении категории
DELETE FROM categories WHERE id = 'category-uuid';
-- ✅ В транзакциях: category_id → NULL (транзакции сохраняются)
-- ✅ В чеках: category_id → NULL (чеки сохраняются)
```

### ON UPDATE CASCADE (каскадное обновление)

При обновлении первичного ключа родительской записи автоматически обновляются все связанные внешние ключи:

| Таблица | FK → | Операция | Результат |
|---------|------|----------|-----------|
| Все таблицы | `users.id` | UPDATE user.id | ✅ Все FK обновляются |
| Все таблицы | `banks.id` | UPDATE bank.id | ✅ Все FK обновляются |
| Все таблицы | `categories.id` | UPDATE category.id | ✅ Все FK обновляются |

**Пример:**
```sql
-- При обновлении ID пользователя
UPDATE users SET id = 'new-uuid' WHERE id = 'old-uuid';
-- ✅ Все category.user_id обновляются
-- ✅ Все transaction.user_id обновляются
-- ✅ Все bank_account.user_id обновляются
-- и т.д.
```

## 📊 Схема каскадных операций

```
users (PK: id)
  ├─ categories (ON DELETE CASCADE, ON UPDATE CASCADE)
  │    └─ transactions (category_id: ON DELETE SET NULL, ON UPDATE CASCADE)
  │    └─ receipts (category_id: ON DELETE SET NULL, ON UPDATE CASCADE)
  ├─ transactions (ON DELETE CASCADE, ON UPDATE CASCADE)
  ├─ savings_goals (ON DELETE CASCADE, ON UPDATE CASCADE)
  ├─ bank_accounts (ON DELETE CASCADE, ON UPDATE CASCADE)
  ├─ bank_connections (ON DELETE CASCADE, ON UPDATE CASCADE)
  ├─ ai_messages (ON DELETE CASCADE, ON UPDATE CASCADE)
  ├─ receipts (ON DELETE CASCADE, ON UPDATE CASCADE)
  └─ notifications (ON DELETE CASCADE, ON UPDATE CASCADE)

banks (PK: id)
  ├─ bank_accounts (ON DELETE RESTRICT, ON UPDATE CASCADE)
  └─ bank_connections (ON DELETE RESTRICT, ON UPDATE CASCADE)
```

## 🔍 Проверка целостности данных

### Автоматические проверки:

1. **CHECK constraints:**
   - `amount > 0` в transactions
   - `target_amount > 0` в savings_goals
   - `current_amount >= 0` в savings_goals
   - `type IN ('income', 'expense')` в categories и transactions

2. **UNIQUE constraints:**
   - `users.email` - уникальный email
   - `categories(user_id, name, type)` - уникальная комбинация
   - `bank_accounts(user_id, account_number)` - уникальный номер счета
   - `bank_connections.state` - уникальный state для OAuth

3. **Foreign Key constraints:**
   - Все FK имеют соответствующие каскадные операции
   - Запрещены "висячие" ссылки (orphaned records)

## 🎯 Примеры использования

### Пример 1: Удаление пользователя
```sql
-- Удаление пользователя автоматически удалит:
DELETE FROM users WHERE id = 'user-123';
-- ✅ Все категории пользователя
-- ✅ Все транзакции пользователя
-- ✅ Все цели пользователя
-- ✅ Все счета пользователя
-- ✅ Все подключения пользователя
-- ✅ Все сообщения AI
-- ✅ Все чеки
-- ✅ Все уведомления
```

### Пример 2: Удаление категории
```sql
-- Удаление категории
DELETE FROM categories WHERE id = 'category-123';
-- ✅ Транзакции сохраняются, но category_id становится NULL
-- ✅ Чеки сохраняются, но category_id становится NULL
```

### Пример 3: Попытка удалить банк
```sql
-- Попытка удалить банк с существующими счетами
DELETE FROM banks WHERE id = 'bank-123';
-- ❌ ОШИБКА: update or delete on table "banks" violates foreign key constraint
-- Сначала нужно удалить все счета и подключения
```

### Пример 4: Обновление ID пользователя
```sql
-- Обновление ID пользователя
UPDATE users SET id = 'new-uuid' WHERE id = 'old-uuid';
-- ✅ Все внешние ключи автоматически обновляются
```

## 📝 Рекомендации

1. **Используйте транзакции** для операций, затрагивающих несколько таблиц:
   ```sql
   BEGIN;
   DELETE FROM users WHERE id = 'user-123';
   -- Все каскадные удаления выполняются автоматически
   COMMIT;
   ```

2. **Проверяйте зависимости** перед удалением справочников:
   ```sql
   -- Проверка перед удалением банка
   SELECT COUNT(*) FROM bank_accounts WHERE bank_id = 'bank-123';
   SELECT COUNT(*) FROM bank_connections WHERE bank_id = 'bank-123';
   ```

3. **Используйте представления (VIEWs)** для удобных запросов:
   ```sql
   -- Получить транзакции с категориями
   SELECT * FROM transactions_with_categories WHERE user_id = 'user-123';
   
   -- Получить счета с названиями банков
   SELECT * FROM bank_accounts_with_banks WHERE user_id = 'user-123';
   ```

## ✅ Итоговая проверка 3NF

- ✅ **Нет транзитивных зависимостей** - все неключевые атрибуты зависят только от первичного ключа
- ✅ **Транзитивные зависимости устранены** через нормализацию (bank_name → banks, category_name через FK)
- ✅ **Каскадные операции настроены** для всех внешних ключей
- ✅ **Целостность данных обеспечена** через CHECK и UNIQUE constraints
- ✅ **Производительность оптимизирована** через индексы

База данных полностью соответствует требованиям **3NF** и имеет полную поддержку каскадных операций! 🎉

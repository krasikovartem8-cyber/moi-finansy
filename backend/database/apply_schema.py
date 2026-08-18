"""
Скрипт для применения схемы базы данных PostgreSQL
Использует asyncpg для выполнения SQL из файла database/schema.sql
"""
import asyncio
import asyncpg
import os
from pathlib import Path
from dotenv import load_dotenv

# Загружаем переменные окружения
ROOT_DIR = Path(__file__).parent.parent  # Переходим в backend/
load_dotenv(ROOT_DIR / '.env', encoding='utf-8')

async def apply_subscription_migration():
    """Применяет миграцию subscription_plan"""
    pool = await get_db_pool()
    async with pool.acquire() as conn:
        # Проверяем, существует ли колонка
        column_exists = await conn.fetchval("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_name = 'users' AND column_name = 'subscription_plan'
            )
        """)
        
        if not column_exists:
            await conn.execute("""
                ALTER TABLE users 
                ADD COLUMN subscription_plan VARCHAR(20) DEFAULT 'basic' 
                CHECK (subscription_plan IN ('basic', 'standard', 'premium'))
            """)
            print("✅ Колонка subscription_plan добавлена")
        
        # Обновляем premium пользователей
        await conn.execute("""
            UPDATE users SET subscription_plan = 'premium' 
            WHERE role = 'premium' AND (subscription_plan IS NULL OR subscription_plan = 'basic')
        """)
        
        # Создаем таблицу ai_requests_daily если не существует
        table_exists = await conn.fetchval("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_name = 'ai_requests_daily'
            )
        """)
        
        if not table_exists:
            await conn.execute("""
                CREATE TABLE ai_requests_daily (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
                    request_date DATE NOT NULL DEFAULT CURRENT_DATE,
                    request_count INTEGER DEFAULT 0,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(user_id, request_date)
                )
            """)
            await conn.execute("""
                CREATE INDEX IF NOT EXISTS idx_ai_requests_daily_user_date 
                ON ai_requests_daily(user_id, request_date)
            """)
            await conn.execute("""
                CREATE TRIGGER update_ai_requests_daily_updated_at 
                BEFORE UPDATE ON ai_requests_daily
                FOR EACH ROW 
                EXECUTE FUNCTION update_updated_at_column()
            """)
            print("✅ Таблица ai_requests_daily создана")

async def get_db_pool():
    """Создает пул подключений к БД"""
    return await asyncpg.create_pool(
        host=os.environ.get('POSTGRES_HOST', 'localhost'),
        port=int(os.environ.get('POSTGRES_PORT', 5432)),
        user=os.environ.get('POSTGRES_USER', 'postgres'),
        password=os.environ.get('POSTGRES_PASSWORD', ''),
        database=os.environ.get('POSTGRES_DB', 'myfinances'),
    )

async def apply_schema():
    """Применяет схему базы данных из файла database/schema.sql"""
    
    # Параметры подключения из .env
    host = os.environ.get('POSTGRES_HOST', 'localhost')
    port = int(os.environ.get('POSTGRES_PORT', 5432))
    user = os.environ.get('POSTGRES_USER', 'postgres')
    password = os.environ.get('POSTGRES_PASSWORD', '')
    database = os.environ.get('POSTGRES_DB', 'myfinances')
    
    print("=" * 60)
    print("Применение схемы базы данных PostgreSQL")
    print("=" * 60)
    print(f"Хост: {host}")
    print(f"Порт: {port}")
    print(f"Пользователь: {user}")
    print(f"База данных: {database}")
    print("=" * 60)
    print()
    
    try:
        # Подключаемся к базе данных
        print("🔌 Подключение к базе данных...")
        conn = await asyncpg.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            database=database
        )
        print("✅ Подключение успешно!")
        print()
        
        # Читаем SQL файл
        schema_file = ROOT_DIR / 'database' / 'schema.sql'
        if not schema_file.exists():
            print(f"❌ Ошибка: файл {schema_file} не найден!")
            await conn.close()
            return False
        
        print(f"📄 Чтение файла схемы: {schema_file}")
        with open(schema_file, 'r', encoding='utf-8') as f:
            sql_content = f.read()
        
        print("🚀 Применение схемы...")
        print()
        
        # Разбиваем SQL на отдельные команды (разделитель: ;)
        # Удаляем комментарии и пустые строки для более чистого выполнения
        sql_statements = []
        current_statement = []
        
        for line in sql_content.split('\n'):
            line = line.strip()
            # Пропускаем пустые строки и комментарии
            if not line or line.startswith('--'):
                continue
            
            current_statement.append(line)
            
            # Если строка заканчивается на ;, это конец команды
            if line.endswith(';'):
                statement = ' '.join(current_statement)
                if statement.strip():
                    sql_statements.append(statement)
                current_statement = []
        
        # Выполняем каждую команду
        executed = 0
        errors = 0
        
        for i, statement in enumerate(sql_statements, 1):
            try:
                await conn.execute(statement)
                executed += 1
                if i % 10 == 0:
                    print(f"   Выполнено команд: {executed}...")
            except Exception as e:
                errors += 1
                print(f"⚠️  Ошибка в команде {i}: {str(e)[:100]}")
                # Продолжаем выполнение остальных команд
        
        print()
        print("=" * 60)
        print(f"✅ Выполнено команд: {executed}")
        if errors > 0:
            print(f"⚠️  Ошибок: {errors}")
        else:
            print("✅ Ошибок нет!")
        print("=" * 60)
        print()
        
        # Проверяем созданные таблицы
        print("📊 Проверка созданных таблиц...")
        tables = await conn.fetch("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public'
            ORDER BY table_name
        """)
        
        if tables:
            print(f"✅ Найдено таблиц: {len(tables)}")
            for table in tables:
                print(f"   - {table['table_name']}")
        else:
            print("⚠️  Таблицы не найдены")
        
        print()
        
        # Проверяем справочник банков
        banks = await conn.fetch("SELECT name, display_name_ru FROM banks")
        if banks:
            print(f"✅ Справочник банков: найдено {len(banks)} записей")
            for bank in banks:
                print(f"   - {bank['display_name_ru']} ({bank['name']})")
        else:
            print("⚠️  Справочник банков пуст")
        
        print()
        print("=" * 60)
        print("✅ Схема базы данных успешно применена!")
        print("=" * 60)
        
        await conn.close()
        return True
        
    except asyncpg.InvalidPasswordError:
        print("❌ ОШИБКА: Неверный пароль PostgreSQL")
        print("   Проверьте файл backend/.env - правильный ли пароль?")
        return False
    except asyncpg.InvalidCatalogNameError:
        print("❌ ОШИБКА: База данных не существует")
        print(f"   Создайте базу данных: CREATE DATABASE {database};")
        return False
    except asyncpg.ConnectionRefusedError:
        print("❌ ОШИБКА: Не удалось подключиться к PostgreSQL")
        print("   Убедитесь, что PostgreSQL запущен")
        return False
    except Exception as e:
        print(f"❌ ОШИБКА: {type(e).__name__}: {e}")
        return False

if __name__ == "__main__":
    import sys
    
    if len(sys.argv) > 1 and sys.argv[1] == "migrate":
        # Применяем только миграцию subscription_plan
        print("Применение миграции subscription_plan...")
        success = asyncio.run(apply_subscription_migration())
    else:
        # Применяем полную схему
        success = asyncio.run(apply_schema())
        if success:
            # После применения схемы применяем миграцию
            print("\n" + "=" * 60)
            print("Применение миграции subscription_plan...")
            print("=" * 60)
            asyncio.run(apply_subscription_migration())
    
    if not success:
        print("\n💡 Подсказки:")
        print("   1. Проверьте, что PostgreSQL запущен")
        print("   2. Проверьте файл backend/.env - правильные ли параметры подключения?")
        print("   3. Убедитесь, что база данных 'myfinances' создана")
        exit(1)

"""
Скрипт для применения миграции subscription_plan
Добавляет колонку subscription_plan в users и создает таблицу ai_requests_daily
"""
import asyncio
import asyncpg
import os
from pathlib import Path
from dotenv import load_dotenv

# Загружаем переменные окружения
ROOT_DIR = Path(__file__).parent.parent  # Переходим в backend/
load_dotenv(ROOT_DIR / '.env', encoding='utf-8')

async def apply_migration():
    """Применяет миграцию subscription_plan"""
    
    # Параметры подключения из .env
    host = os.environ.get('POSTGRES_HOST', 'localhost')
    port = int(os.environ.get('POSTGRES_PORT', 5432))
    user = os.environ.get('POSTGRES_USER', 'postgres')
    password = os.environ.get('POSTGRES_PASSWORD', '')
    database = os.environ.get('POSTGRES_DB', 'myfinances')
    
    print("=" * 60)
    print("Применение миграции subscription_plan")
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
        
        # Проверяем, существует ли колонка subscription_plan
        print("📊 Проверка существующей структуры...")
        column_exists = await conn.fetchval("""
            SELECT EXISTS (
                SELECT 1 
                FROM information_schema.columns 
                WHERE table_name = 'users' 
                AND column_name = 'subscription_plan'
            )
        """)
        
        if column_exists:
            print("✅ Колонка subscription_plan уже существует")
        else:
            print("📝 Добавление колонки subscription_plan...")
            await conn.execute("""
                ALTER TABLE users 
                ADD COLUMN subscription_plan VARCHAR(20) DEFAULT 'basic' 
                CHECK (subscription_plan IN ('basic', 'standard', 'premium'))
            """)
            print("✅ Колонка subscription_plan добавлена")
        
        # Обновляем существующих пользователей с role='premium'
        print()
        print("🔄 Обновление существующих premium пользователей...")
        result = await conn.execute("""
            UPDATE users 
            SET subscription_plan = 'premium' 
            WHERE role = 'premium' AND (subscription_plan IS NULL OR subscription_plan = 'basic')
        """)
        print(f"✅ Обновлено записей: {result.split()[-1]}")
        
        # Проверяем, существует ли таблица ai_requests_daily
        print()
        print("📊 Проверка таблицы ai_requests_daily...")
        table_exists = await conn.fetchval("""
            SELECT EXISTS (
                SELECT 1 
                FROM information_schema.tables 
                WHERE table_name = 'ai_requests_daily'
            )
        """)
        
        if table_exists:
            print("✅ Таблица ai_requests_daily уже существует")
        else:
            print("📝 Создание таблицы ai_requests_daily...")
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
            print("✅ Таблица ai_requests_daily создана")
            
            # Создаем индекс
            await conn.execute("""
                CREATE INDEX IF NOT EXISTS idx_ai_requests_daily_user_date 
                ON ai_requests_daily(user_id, request_date)
            """)
            print("✅ Индекс создан")
            
            # Создаем триггер для updated_at
            await conn.execute("""
                CREATE TRIGGER update_ai_requests_daily_updated_at 
                BEFORE UPDATE ON ai_requests_daily
                FOR EACH ROW 
                EXECUTE FUNCTION update_updated_at_column()
            """)
            print("✅ Триггер создан")
        
        print()
        print("=" * 60)
        print("✅ Миграция успешно применена!")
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
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    success = asyncio.run(apply_migration())
    if not success:
        print("\n💡 Подсказки:")
        print("   1. Проверьте, что PostgreSQL запущен")
        print("   2. Проверьте файл backend/.env - правильные ли параметры подключения?")
        print("   3. Убедитесь, что база данных 'myfinances' создана")
        exit(1)

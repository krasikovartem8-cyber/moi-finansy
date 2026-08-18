"""
Скрипт для проверки подключения к базе данных PostgreSQL
Запустите этот скрипт, чтобы проверить, может ли backend подключиться к БД
"""
import asyncio
import asyncpg
import os
from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

async def test_connection():
    """Тестирует подключение к PostgreSQL"""
    print("=" * 60)
    print("Проверка подключения к PostgreSQL")
    print("=" * 60)
    
    host = os.environ.get('POSTGRES_HOST', 'localhost')
    port = int(os.environ.get('POSTGRES_PORT', 5432))
    user = os.environ.get('POSTGRES_USER', 'postgres')
    password = os.environ.get('POSTGRES_PASSWORD', '')
    database = os.environ.get('POSTGRES_DB', 'myfinances')
    
    print(f"\nПараметры подключения:")
    print(f"  Host: {host}")
    print(f"  Port: {port}")
    print(f"  User: {user}")
    print(f"  Password: {'*' * len(password) if password else '(пусто)'}")
    print(f"  Database: {database}")
    print()
    
    try:
        # Попытка подключиться к серверу PostgreSQL (без указания БД)
        print("1. Проверка подключения к серверу PostgreSQL...")
        conn = await asyncpg.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            database='postgres'  # Подключаемся к стандартной БД
        )
        print("   ✅ Подключение к серверу PostgreSQL успешно!")
        await conn.close()
        
        # Проверка существования базы данных
        print("\n2. Проверка существования базы данных 'myfinances'...")
        conn = await asyncpg.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            database='postgres'
        )
        
        db_exists = await conn.fetchval(
            "SELECT 1 FROM pg_database WHERE datname = $1",
            database
        )
        
        if db_exists:
            print(f"   ✅ База данных '{database}' существует!")
        else:
            print(f"   ❌ База данных '{database}' НЕ существует!")
            print(f"\n   Создайте базу данных командой:")
            print(f"   CREATE DATABASE {database};")
            await conn.close()
            return False
        
        await conn.close()
        
        # Попытка подключиться к нужной БД
        print(f"\n3. Подключение к базе данных '{database}'...")
        conn = await asyncpg.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            database=database
        )
        print(f"   ✅ Подключение к '{database}' успешно!")
        
        # Проверка существования таблиц
        print("\n4. Проверка таблиц в базе данных...")
        tables = await conn.fetch("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public'
            ORDER BY table_name
        """)
        
        if tables:
            print(f"   ✅ Найдено таблиц: {len(tables)}")
            for table in tables:
                print(f"      - {table['table_name']}")
        else:
            print("   ❌ Таблицы не найдены!")
            print("\n   Примените схему базы данных:")
            print("   psql -U postgres -d myfinances -f database_schema.sql")
            await conn.close()
            return False
        
        # Проверка таблицы users
        print("\n5. Проверка структуры таблицы 'users'...")
        columns = await conn.fetch("""
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'users'
            ORDER BY ordinal_position
        """)
        
        if columns:
            print("   ✅ Таблица 'users' существует со следующими колонками:")
            for col in columns:
                print(f"      - {col['column_name']} ({col['data_type']})")
        else:
            print("   ❌ Таблица 'users' не найдена!")
            await conn.close()
            return False
        
        await conn.close()
        
        print("\n" + "=" * 60)
        print("✅ ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ УСПЕШНО!")
        print("=" * 60)
        print("\nБаза данных готова к работе. Backend должен работать корректно.")
        return True
        
    except asyncpg.InvalidPasswordError:
        print("\n❌ ОШИБКА: Неверный пароль PostgreSQL")
        print(f"   Проверьте пароль в файле backend/.env")
        print(f"   Текущий пароль: {'*' * len(password) if password else '(пусто)'}")
        return False
        
    except asyncpg.InvalidCatalogNameError as e:
        if 'database' in str(e).lower():
            print(f"\n❌ ОШИБКА: База данных '{database}' не существует")
            print(f"\nСоздайте базу данных:")
            print(f"   psql -U postgres -c \"CREATE DATABASE {database};\"")
            print(f"\nИли через pgAdmin:")
            print(f"   1. Откройте pgAdmin")
            print(f"   2. Создайте базу данных '{database}'")
            print(f"   3. Примените схему: psql -U postgres -d {database} -f database_schema.sql")
        else:
            print(f"\n❌ ОШИБКА: {e}")
        return False
        
    except asyncpg.ConnectionRefusedError:
        print("\n❌ ОШИБКА: Не удалось подключиться к PostgreSQL")
        print("   Возможные причины:")
        print("   1. PostgreSQL не запущен")
        print("   2. Неверный host или port")
        print("   3. PostgreSQL не слушает на указанном порту")
        print(f"\n   Проверьте:")
        print(f"   - Запущен ли PostgreSQL (через 'Службы' Windows)")
        print(f"   - Правильный ли host: {host}")
        print(f"   - Правильный ли port: {port}")
        return False
        
    except Exception as e:
        print(f"\n❌ ОШИБКА: {type(e).__name__}: {e}")
        print("\nПроверьте:")
        print("  1. PostgreSQL установлен и запущен")
        print("  2. Параметры в backend/.env правильные")
        print("  3. База данных 'myfinances' создана")
        print("  4. Схема базы данных применена")
        return False

if __name__ == "__main__":
    result = asyncio.run(test_connection())
    if not result:
        print("\n" + "=" * 60)
        print("ИСПРАВЬТЕ ОШИБКИ ПЕРЕД ЗАПУСКОМ BACKEND")
        print("=" * 60)
        exit(1)

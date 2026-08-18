"""
Скрипт для миграции существующей БД к 3NF (третья нормальная форма)
Использует asyncpg для выполнения SQL из файла migrate_to_3nf.sql
"""
import asyncio
import asyncpg
import os
from pathlib import Path
from dotenv import load_dotenv

# Загружаем переменные окружения
ROOT_DIR = Path(__file__).parent.parent.parent  # Переходим в backend/
load_dotenv(ROOT_DIR / '.env', encoding='utf-8')

async def migrate_to_3nf():
    """Мигрирует существующую БД к 3NF"""
    
    # Параметры подключения из .env
    host = os.environ.get('POSTGRES_HOST', 'localhost')
    port = int(os.environ.get('POSTGRES_PORT', 5432))
    user = os.environ.get('POSTGRES_USER', 'postgres')
    password = os.environ.get('POSTGRES_PASSWORD', '')
    database = os.environ.get('POSTGRES_DB', 'myfinances')
    
    print("=" * 60)
    print("Миграция базы данных к 3NF (третья нормальная форма)")
    print("=" * 60)
    print(f"Хост: {host}")
    print(f"Порт: {port}")
    print(f"Пользователь: {user}")
    print(f"База данных: {database}")
    print("=" * 60)
    print()
    print("⚠️  ВНИМАНИЕ: Этот скрипт изменит структуру существующей БД!")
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
        
        # Читаем SQL файл миграции
        migration_file = ROOT_DIR / 'database' / 'migrations' / 'migrate_to_3nf.sql'
        if not migration_file.exists():
            print(f"❌ Ошибка: файл {migration_file} не найден!")
            await conn.close()
            return False
        
        print(f"📄 Чтение файла миграции: {migration_file}")
        with open(migration_file, 'r', encoding='utf-8') as f:
            sql_content = f.read()
        
        print("🚀 Выполнение миграции...")
        print()
        
        # Выполняем SQL построчно, чтобы видеть прогресс
        # Разбиваем на блоки по шагам миграции
        lines = sql_content.split('\n')
        current_statement = []
        executed = 0
        errors = 0
        
        for line in lines:
            line = line.strip()
            
            # Пропускаем пустые строки
            if not line:
                continue
            
            # Пропускаем комментарии, но выводим их для информации
            if line.startswith('--'):
                if 'Шаг' in line or 'Проверка' in line:
                    print(f"\n{line}")
                continue
            
            current_statement.append(line)
            
            # Если строка заканчивается на ;, это конец команды
            if line.endswith(';'):
                statement = ' '.join(current_statement)
                if statement.strip():
                    try:
                        await conn.execute(statement)
                        executed += 1
                        if executed % 5 == 0:
                            print(f"   ✅ Выполнено команд: {executed}...")
                    except Exception as e:
                        errors += 1
                        error_msg = str(e)
                        # Некоторые ошибки ожидаемы (например, IF NOT EXISTS)
                        if 'already exists' not in error_msg.lower() and 'duplicate' not in error_msg.lower():
                            print(f"⚠️  Ошибка в команде {executed + 1}: {error_msg[:150]}")
                current_statement = []
        
        print()
        print("=" * 60)
        print(f"✅ Выполнено команд: {executed}")
        if errors > 0:
            print(f"⚠️  Предупреждений: {errors} (некоторые могут быть ожидаемыми)")
        else:
            print("✅ Ошибок нет!")
        print("=" * 60)
        print()
        
        # Проверяем результаты миграции
        print("📊 Проверка результатов миграции...")
        print()
        
        # Проверка справочника банков
        banks = await conn.fetch("SELECT name, display_name_ru FROM banks")
        if banks:
            print(f"✅ Справочник банков: найдено {len(banks)} записей")
            for bank in banks:
                print(f"   - {bank['display_name_ru']} ({bank['name']})")
        else:
            print("⚠️  Справочник банков пуст")
        
        print()
        
        # Проверка bank_accounts
        try:
            accounts_without_bank = await conn.fetchval(
                "SELECT COUNT(*) FROM bank_accounts WHERE bank_id IS NULL"
            )
            if accounts_without_bank == 0:
                print("✅ Все счета имеют bank_id")
            else:
                print(f"⚠️  Найдено {accounts_without_bank} счетов без bank_id")
        except Exception as e:
            print(f"⚠️  Не удалось проверить bank_accounts: {e}")
        
        # Проверка bank_connections
        try:
            connections_without_bank = await conn.fetchval(
                "SELECT COUNT(*) FROM bank_connections WHERE bank_id IS NULL"
            )
            if connections_without_bank == 0:
                print("✅ Все подключения имеют bank_id")
            else:
                print(f"⚠️  Найдено {connections_without_bank} подключений без bank_id")
        except Exception as e:
            print(f"⚠️  Не удалось проверить bank_connections: {e}")
        
        print()
        print("=" * 60)
        print("✅ Миграция к 3NF завершена!")
        print("=" * 60)
        print()
        print("💡 Следующие шаги:")
        print("   1. Перезапустите backend сервер")
        print("   2. Проверьте работу приложения")
        print("   3. После проверки можно удалить колонку bank_name")
        print("      (раскомментировать в migrate_to_3nf.sql)")
        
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
    success = asyncio.run(migrate_to_3nf())
    if not success:
        print("\n💡 Подсказки:")
        print("   1. Проверьте, что PostgreSQL запущен")
        print("   2. Проверьте файл backend/.env - правильные ли параметры подключения?")
        print("   3. Убедитесь, что база данных 'myfinances' создана")
        print("   4. Убедитесь, что в БД уже есть данные (таблицы созданы)")
        exit(1)

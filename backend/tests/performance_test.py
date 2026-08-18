"""
Скрипт для тестирования производительности API
Проверяет скорость ответа, использование памяти и нагрузку на БД
"""
import asyncio
import time
import asyncpg
import os
from pathlib import Path
from dotenv import load_dotenv
import psutil
import sys

ROOT_DIR = Path(__file__).parent.parent
load_dotenv(ROOT_DIR / '.env', encoding='utf-8')

async def test_database_queries():
    """Тестирует производительность SQL запросов"""
    print("=" * 60)
    print("ТЕСТИРОВАНИЕ ПРОИЗВОДИТЕЛЬНОСТИ БД")
    print("=" * 60)
    
    pool = await asyncpg.create_pool(
        host=os.environ.get('POSTGRES_HOST', 'localhost'),
        port=int(os.environ.get('POSTGRES_PORT', 5432)),
        user=os.environ.get('POSTGRES_USER', 'postgres'),
        password=os.environ.get('POSTGRES_PASSWORD', ''),
        database=os.environ.get('POSTGRES_DB', 'myfinances'),
        min_size=2,
        max_size=20
    )
    
    try:
        # Получаем первого пользователя для тестов
        async with pool.acquire() as conn:
            user = await conn.fetchrow("SELECT id FROM users LIMIT 1")
            if not user:
                print("❌ Нет пользователей в БД. Создайте пользователя для тестирования.")
                return
            user_id = user["id"]
        
        tests = [
            ("SELECT транзакций (LIMIT 30)", 
             "SELECT id, type, amount, description, date FROM transactions WHERE user_id = $1 ORDER BY date DESC LIMIT 30",
             [user_id]),
            ("SELECT транзакций с JOIN категорий",
             """SELECT t.id, t.type, t.amount, t.description, t.date, c.name as category_name
                FROM transactions t
                LEFT JOIN categories c ON t.category_id = c.id
                WHERE t.user_id = $1 ORDER BY t.date DESC LIMIT 30""",
             [user_id]),
            ("SELECT целей накоплений",
             "SELECT id, name, target_amount, current_amount, deadline FROM savings_goals WHERE user_id = $1",
             [user_id]),
            ("SELECT категорий",
             "SELECT id, name, type, icon FROM categories WHERE user_id = $1",
             [user_id]),
            ("SELECT чеков (LIMIT 30)",
             "SELECT id, user_id, image_url, parsed_data, amount, merchant, date FROM receipts WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30",
             [user_id]),
            ("Аналитика (транзакции за месяц)",
             "SELECT type, amount, category_id, date FROM transactions WHERE user_id = $1 AND date >= $2 ORDER BY date",
             [user_id, time.time() - 30*24*3600]),
        ]
        
        results = []
        for test_name, query, params in tests:
            times = []
            for _ in range(5):  # 5 итераций для усреднения
                start = time.time()
                async with pool.acquire() as conn:
                    await conn.fetch(query, *params)
                elapsed = (time.time() - start) * 1000  # в миллисекундах
                times.append(elapsed)
            
            avg_time = sum(times) / len(times)
            min_time = min(times)
            max_time = max(times)
            results.append((test_name, avg_time, min_time, max_time))
            print(f"✅ {test_name}: {avg_time:.2f}ms (мин: {min_time:.2f}ms, макс: {max_time:.2f}ms)")
        
        print("\n" + "=" * 60)
        print("РЕЗУЛЬТАТЫ:")
        print("=" * 60)
        for test_name, avg, min_t, max_t in results:
            status = "🟢" if avg < 50 else "🟡" if avg < 100 else "🔴"
            print(f"{status} {test_name}: {avg:.2f}ms")
        
    finally:
        await pool.close()

async def test_connection_pool():
    """Тестирует производительность connection pool"""
    print("\n" + "=" * 60)
    print("ТЕСТИРОВАНИЕ CONNECTION POOL")
    print("=" * 60)
    
    pool = await asyncpg.create_pool(
        host=os.environ.get('POSTGRES_HOST', 'localhost'),
        port=int(os.environ.get('POSTGRES_PORT', 5432)),
        user=os.environ.get('POSTGRES_USER', 'postgres'),
        password=os.environ.get('POSTGRES_PASSWORD', ''),
        database=os.environ.get('POSTGRES_DB', 'myfinances'),
        min_size=2,
        max_size=20
    )
    
    try:
        # Тест параллельных запросов
        async def run_query(i):
            async with pool.acquire() as conn:
                await conn.fetchval("SELECT 1")
            return i
        
        print("Тестирование параллельных запросов (20 одновременных)...")
        start = time.time()
        tasks = [run_query(i) for i in range(20)]
        await asyncio.gather(*tasks)
        elapsed = time.time() - start
        
        print(f"✅ 20 параллельных запросов выполнено за {elapsed:.3f}с")
        print(f"   Средняя скорость: {elapsed/20*1000:.2f}ms на запрос")
        
    finally:
        await pool.close()

def test_memory_usage():
    """Проверяет использование памяти процессом"""
    print("\n" + "=" * 60)
    print("ИСПОЛЬЗОВАНИЕ ПАМЯТИ")
    print("=" * 60)
    
    process = psutil.Process(os.getpid())
    mem_info = process.memory_info()
    
    print(f"RSS (Resident Set Size): {mem_info.rss / 1024 / 1024:.2f} MB")
    print(f"VMS (Virtual Memory Size): {mem_info.vms / 1024 / 1024:.2f} MB")
    
    # Рекомендации
    if mem_info.rss / 1024 / 1024 < 100:
        print("🟢 Использование памяти в норме")
    elif mem_info.rss / 1024 / 1024 < 200:
        print("🟡 Использование памяти умеренное")
    else:
        print("🔴 Высокое использование памяти - требуется оптимизация")

async def check_indexes():
    """Проверяет наличие индексов в БД"""
    print("\n" + "=" * 60)
    print("ПРОВЕРКА ИНДЕКСОВ")
    print("=" * 60)
    
    pool = await asyncpg.create_pool(
        host=os.environ.get('POSTGRES_HOST', 'localhost'),
        port=int(os.environ.get('POSTGRES_PORT', 5432)),
        user=os.environ.get('POSTGRES_USER', 'postgres'),
        password=os.environ.get('POSTGRES_PASSWORD', ''),
        database=os.environ.get('POSTGRES_DB', 'myfinances'),
    )
    
    try:
        async with pool.acquire() as conn:
            indexes = await conn.fetch("""
                SELECT 
                    tablename,
                    indexname,
                    indexdef
                FROM pg_indexes
                WHERE schemaname = 'public'
                ORDER BY tablename, indexname
            """)
            
            tables = {}
            for idx in indexes:
                table = idx['tablename']
                if table not in tables:
                    tables[table] = []
                tables[table].append(idx['indexname'])
            
            print(f"Найдено индексов: {len(indexes)}")
            print("\nИндексы по таблицам:")
            for table, idx_list in sorted(tables.items()):
                print(f"  📊 {table}: {len(idx_list)} индексов")
                for idx_name in idx_list[:3]:  # Показываем первые 3
                    print(f"     - {idx_name}")
                if len(idx_list) > 3:
                    print(f"     ... и еще {len(idx_list) - 3}")
            
            # Проверяем критические индексы
            critical_indexes = [
                'idx_users_email',
                'idx_transactions_user_id',
                'idx_transactions_user_date',
                'idx_receipts_user_id',
                'idx_categories_user_id'
            ]
            
            existing_indexes = {idx['indexname'] for idx in indexes}
            missing = [idx for idx in critical_indexes if idx not in existing_indexes]
            
            if missing:
                print(f"\n⚠️  Отсутствуют критические индексы: {', '.join(missing)}")
            else:
                print("\n✅ Все критические индексы присутствуют")
                
    finally:
        await pool.close()

async def main():
    """Запускает все тесты"""
    print("\n" + "🚀" * 30)
    print("НАЧАЛО ТЕСТИРОВАНИЯ ПРОИЗВОДИТЕЛЬНОСТИ")
    print("🚀" * 30 + "\n")
    
    try:
        await test_database_queries()
        await test_connection_pool()
        await check_indexes()
        test_memory_usage()
        
        print("\n" + "=" * 60)
        print("✅ ТЕСТИРОВАНИЕ ЗАВЕРШЕНО")
        print("=" * 60)
        
    except Exception as e:
        print(f"\n❌ ОШИБКА: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())

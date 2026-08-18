"""
Скрипт для проверки данных в базе данных
Проверяет, есть ли пользователи, транзакции, категории и т.д.
"""
import asyncio
import asyncpg
import os
from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

async def check_data():
    """Проверяет данные в базе данных"""
    print("=" * 60)
    print("Проверка данных в базе данных")
    print("=" * 60)
    
    host = os.environ.get('POSTGRES_HOST', 'localhost')
    port = int(os.environ.get('POSTGRES_PORT', 5432))
    user = os.environ.get('POSTGRES_USER', 'postgres')
    password = os.environ.get('POSTGRES_PASSWORD', '')
    database = os.environ.get('POSTGRES_DB', 'myfinances')
    
    try:
        conn = await asyncpg.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            database=database
        )
        
        print("\n1. Пользователи:")
        users = await conn.fetch("SELECT id, email, name, created_at FROM users ORDER BY created_at DESC")
        print(f"   Всего пользователей: {len(users)}")
        for u in users[:5]:  # Показываем первых 5
            print(f"   - {u['email']} ({u['name']}) - создан: {u['created_at']}")
        if len(users) > 5:
            print(f"   ... и еще {len(users) - 5} пользователей")
        
        print("\n2. Категории:")
        categories = await conn.fetch("SELECT COUNT(*) as count FROM categories")
        cat_count = categories[0]['count']
        print(f"   Всего категорий: {cat_count}")
        if cat_count > 0:
            cats = await conn.fetch("""
                SELECT c.name, c.type, u.email 
                FROM categories c 
                JOIN users u ON c.user_id = u.id 
                ORDER BY c.created_at DESC 
                LIMIT 10
            """)
            for cat in cats:
                print(f"   - {cat['name']} ({cat['type']}) - пользователь: {cat['email']}")
        
        print("\n3. Транзакции:")
        transactions = await conn.fetch("SELECT COUNT(*) as count FROM transactions")
        tx_count = transactions[0]['count']
        print(f"   Всего транзакций: {tx_count}")
        if tx_count > 0:
            total_income = await conn.fetchval("""
                SELECT COALESCE(SUM(amount), 0) 
                FROM transactions 
                WHERE type = 'income'
            """)
            total_expense = await conn.fetchval("""
                SELECT COALESCE(SUM(amount), 0) 
                FROM transactions 
                WHERE type = 'expense'
            """)
            print(f"   Всего доходов: {total_income:.2f} ₽")
            print(f"   Всего расходов: {total_expense:.2f} ₽")
            print(f"   Баланс: {total_income - total_expense:.2f} ₽")
            
            # Последние транзакции
            recent = await conn.fetch("""
                SELECT t.amount, t.type, t.date, u.email, c.name as category_name
                FROM transactions t
                JOIN users u ON t.user_id = u.id
                LEFT JOIN categories c ON t.category_id = c.id
                ORDER BY t.date DESC
                LIMIT 5
            """)
            print("\n   Последние транзакции:")
            for tx in recent:
                sign = '+' if tx['type'] == 'income' else '-'
                cat = tx['category_name'] or 'Без категории'
                print(f"   - {sign}{tx['amount']:.2f} ₽ - {cat} ({tx['email']}) - {tx['date']}")
        
        print("\n4. Цели накоплений:")
        goals = await conn.fetch("SELECT COUNT(*) as count FROM savings_goals")
        goals_count = goals[0]['count']
        print(f"   Всего целей: {goals_count}")
        
        print("\n5. Банковские счета:")
        accounts = await conn.fetch("SELECT COUNT(*) as count FROM bank_accounts")
        acc_count = accounts[0]['count']
        print(f"   Всего счетов: {acc_count}")
        if acc_count > 0:
            total_balance = await conn.fetchval("""
                SELECT COALESCE(SUM(balance), 0) 
                FROM bank_accounts
            """)
            print(f"   Общий баланс на счетах: {total_balance:.2f} ₽")
        
        await conn.close()
        
        print("\n" + "=" * 60)
        if tx_count == 0 and cat_count == 0:
            print("⚠️  ВНИМАНИЕ: Данных нет или они были удалены!")
            print("   Возможные причины:")
            print("   1. База данных была пересоздана")
            print("   2. Пользователь был удален (ON DELETE CASCADE)")
            print("   3. Данные были удалены вручную")
        else:
            print("✅ Данные найдены")
        print("=" * 60)
        
    except Exception as e:
        print(f"\n❌ ОШИБКА: {e}")
        print("\nПроверьте:")
        print("  1. PostgreSQL запущен")
        print("  2. База данных 'myfinances' существует")
        print("  3. Параметры в backend/.env правильные")

if __name__ == "__main__":
    asyncio.run(check_data())

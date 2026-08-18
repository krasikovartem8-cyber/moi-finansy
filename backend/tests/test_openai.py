"""
Скрипт для проверки работы OpenAI API
Запустите этот скрипт, чтобы проверить, работает ли ChatGPT интеграция
"""
import asyncio
import os
import sys
from dotenv import load_dotenv
from pathlib import Path

# Устанавливаем UTF-8 кодировку для Windows
if sys.platform == 'win32':
    import codecs
    sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer, 'strict')
    sys.stderr = codecs.getwriter('utf-8')(sys.stderr.buffer, 'strict')

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env', encoding='utf-8')

async def test_openai():
    """Тестирует подключение к OpenAI API"""
    print("=" * 60)
    print("Проверка интеграции с OpenAI (ChatGPT)")
    print("=" * 60)
    
    api_key = os.environ.get('OPENAI_API_KEY')
    model = os.environ.get('OPENAI_MODEL', 'gpt-4o-mini')
    
    print(f"\nМодель: {model}")
    print(f"API ключ: {'*' * 20 + api_key[-10:] if api_key else 'НЕ УСТАНОВЛЕН'}")
    print()
    
    # Проверка библиотеки
    print("1. Проверка библиотеки openai...")
    try:
        import openai
        print(f"   ✅ Библиотека openai установлена (версия: {openai.__version__})")
    except ImportError:
        print("   ❌ Библиотека openai НЕ установлена!")
        print("\n   Установите:")
        print("   pip install openai")
        return False
    
    # Проверка ключа
    print("\n2. Проверка API ключа...")
    if not api_key:
        print("   ❌ OPENAI_API_KEY не установлен в .env")
        print("\n   Добавьте в backend/.env:")
        print("   OPENAI_API_KEY=sk-ваш_ключ")
        return False
    
    if not api_key.startswith('sk-'):
        print("   ⚠️  Ключ не начинается с 'sk-' - возможно неправильный формат")
    
    print("   ✅ API ключ найден")
    
    # Тест подключения
    print("\n3. Тест подключения к OpenAI API...")
    try:
        from openai_integration import get_openai_assistant
        
        assistant = get_openai_assistant()
        if not assistant:
            print("   ❌ Не удалось создать OpenAI клиент")
            print("   Проверьте ключ и перезапустите backend")
            return False
        
        print("   ✅ OpenAI клиент создан")
        
        # Тестовый запрос
        print("\n4. Отправка тестового сообщения...")
        test_message = "Привет! Скажи коротко, как сэкономить деньги?"
        print(f"   Сообщение: {test_message}")
        
        response = await assistant.chat(
            user_message=test_message,
            context={"name": "Тестовый пользователь", "balance": 10000},
            language="ru"
        )
        
        if response:
            print(f"\n   ✅ Ответ получен:")
            print(f"   {response[:200]}...")
            print("\n" + "=" * 60)
            print("✅ ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ УСПЕШНО!")
            print("=" * 60)
            return True
        else:
            print("   ❌ Ответ не получен")
            return False
            
    except Exception as e:
        print(f"   ❌ ОШИБКА: {type(e).__name__}: {e}")
        import traceback
        print("\n   Детали ошибки:")
        print(traceback.format_exc())
        return False

if __name__ == "__main__":
    result = asyncio.run(test_openai())
    if not result:
        print("\n" + "=" * 60)
        print("ИСПРАВЬТЕ ОШИБКИ ПЕРЕД ИСПОЛЬЗОВАНИЕМ AI ПОМОЩНИКА")
        print("=" * 60)
        exit(1)

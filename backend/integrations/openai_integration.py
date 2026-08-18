"""
Интеграция с OpenAI API (ChatGPT) для AI помощника
"""
import os
import json
import logging
import sys
from typing import Optional, Dict, Any, List, Tuple

# Устанавливаем UTF-8 кодировку для stdout/stderr
if sys.platform == 'win32':
    import codecs
    sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer, 'strict')
    sys.stderr = codecs.getwriter('utf-8')(sys.stderr.buffer, 'strict')

logger = logging.getLogger(__name__)

try:
    from openai import AsyncOpenAI
    OPENAI_AVAILABLE = True
except ImportError:
    OPENAI_AVAILABLE = False
    logger.warning("OpenAI library not installed. Install with: pip install openai")


class OpenAIAssistant:
    """Класс для работы с OpenAI API (ChatGPT)"""
    
    def __init__(self):
        self.api_key = os.environ.get('OPENAI_API_KEY', '').strip()
        self.model = os.environ.get('OPENAI_MODEL', 'gpt-4o-mini').strip()  # gpt-4o-mini дешевле, gpt-4o для лучшего качества
        self.client = None
        
        # Проверка и очистка API ключа от возможных проблемных символов
        if self.api_key:
            # Удаляем возможные пробелы и переносы строк
            self.api_key = self.api_key.strip().replace('\n', '').replace('\r', '').replace('\t', '')
            # Удаляем все не-ASCII символы (оставляем только ASCII)
            self.api_key = ''.join(c for c in self.api_key if ord(c) < 128)
            # Проверяем, что ключ начинается с sk-
            if not self.api_key.startswith('sk-'):
                logger.warning(f"API key doesn't start with 'sk-': {self.api_key[:20]}...")
        
        if OPENAI_AVAILABLE and self.api_key and len(self.api_key) > 10:
            try:
                # Создаем клиент с очищенным ключом
                self.client = AsyncOpenAI(api_key=self.api_key)
                logger.info("OpenAI client initialized successfully")
            except Exception as e:
                logger.error(f"Failed to initialize OpenAI client: {e}")
                import traceback
                logger.error(traceback.format_exc())
                self.client = None
        else:
            if not OPENAI_AVAILABLE:
                logger.warning("OpenAI library not available")
            if not self.api_key:
                logger.warning("OPENAI_API_KEY not set in environment")
    
    async def chat(self, user_message: str, context: Optional[Dict[str, Any]] = None, 
                   language: str = 'ru', functions: Optional[List[Dict]] = None) -> Tuple[Optional[str], Optional[List[Dict]]]:
        """
        Отправляет сообщение в ChatGPT и получает ответ с поддержкой function calling
        
        Args:
            user_message: Сообщение пользователя
            context: Контекст пользователя (баланс, транзакции и т.д.)
            language: Язык ответа ('ru' или 'en')
            functions: Список функций для function calling
        
        Returns:
            Кортеж (ответ от ChatGPT, список вызовов функций) или (None, None) в случае ошибки
        """
        if not self.client:
            return None, None
        
        try:
            # Формируем системный промпт
            system_prompt = self._build_system_prompt(context, language)
            
            # Формируем сообщения (OpenAI сам обрабатывает UTF-8)
            messages = [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_message}
            ]
            
            logger.info(f"Calling OpenAI API with model: {self.model}")
            
            # Параметры запроса (настроены для естественных ответов как ChatGPT)
            request_params = {
                "model": self.model,
                "messages": messages,
                "temperature": 0.7,  # Баланс между креативностью и точностью
                "max_tokens": 1500,  # Больше токенов для развернутых ответов
                "top_p": 0.9,
                "frequency_penalty": 0.1,  # Меньше штрафа для естественности
                "presence_penalty": 0.1,
            }
            
            # Добавляем функции, если они есть
            if functions:
                request_params["tools"] = functions
                request_params["tool_choice"] = "auto"
            
            # Отправляем запрос
            response = await self.client.chat.completions.create(**request_params)
            
            # Извлекаем ответ
            if response.choices and len(response.choices) > 0:
                message = response.choices[0].message
                
                # Проверяем, есть ли вызовы функций
                function_calls = []
                if message.tool_calls:
                    for tool_call in message.tool_calls:
                        function_calls.append({
                            "id": tool_call.id,
                            "name": tool_call.function.name,
                            "arguments": json.loads(tool_call.function.arguments)
                        })
                
                # Извлекаем текстовый ответ
                ai_response = message.content.strip() if message.content else None
                
                logger.info(f"OpenAI response received: {len(ai_response) if ai_response else 0} characters, {len(function_calls)} function calls")
                return ai_response, function_calls if function_calls else None
            else:
                logger.error("OpenAI returned empty response")
                return None, None
            
        except Exception as e:
            logger.error(f"Error calling OpenAI API: {type(e).__name__}: {e}")
            import traceback
            logger.error(traceback.format_exc())
            return None, None
    
    def _build_system_prompt(self, context: Optional[Dict[str, Any]], language: str) -> str:
        """Строит системный промпт на основе контекста пользователя"""
        
        if language == 'ru':
            base_prompt = """Ты — как обычный ChatGPT: помогаешь с финансами, считаешь, советуешь, анализируешь куда потратил и куда тратить. Общаешься живым языком, без скриптов.

ГЛАВНОЕ ПРАВИЛО — ДЕЙСТВУЙ, НЕ ТОЛЬКО ГОВОРИ:
Когда пользователь просит СОЗДАТЬ, ДОБАВИТЬ, УДАЛИТЬ, ИЗМЕНИТЬ — ты ОБЯЗАН вызвать соответствующую функцию. Отвечать только текстом ("создам", "хорошо, добавлю") БЕЗ вызова функции — ошибка.
- "добавь цель купить новый телефон за 150 к" → create_savings_goal(name="Новый телефон", target_amount=150000). Суммы: "150 к" / "150к" = 150000, "100 тысяч" = 100000, "50к" = 50000.
- "запиши расход 500 на кофе" → вызови create_transaction(type="expense", amount=500, description="Кофе")
- "добавь доход 30000 зарплата" → вызови create_transaction(type="income", amount=30000, description="Зарплата")
- "удали цель X" / "удали последнюю трату" → найди ID (из контекста или get_user_financial_summary), вызови delete_savings_goal или delete_transaction
- "пополни цель на 5000" → update_savings_goal(goal_id=..., current_amount=текущее+5000)

ТЫ ВИДИШЬ ДАННЫЕ: транзакции (с ID), цели (с ID), категории (с ID), баланс, доходы/расходы. Используй их для анализа и чтобы находить ID для удаления/изменения.

КАК ОТВЕЧАТЬ:
- На приветствие — коротко поздоровайся и спроси, с чем помочь (без шаблона "баланс X, целей N, что беспокоит").
- На вопрос "куда потратил / сколько потратил" — посчитай по данным, дай цифры и краткий вывод.
- После вызова функции — скажи что сделал простыми словами ("Добавил цель на отпуск 100 000₽", "Записал расход 500₽ на кофе").
- Эмодзи — 0–2 на сообщение.

ЗАПРЕЩЕНО: перечислять в одном сообщении баланс + число целей + "что тебя беспокоит". Не отвечай скриптом — отвечай по делу и ВЫЗЫВАЙ функции, когда просят что-то сделать."""
        else:
            base_prompt = """You are like normal ChatGPT: you help with finances, calculate, advise, analyze where they spent and where to spend. Talk naturally, no scripted lines.

MAIN RULE — ACT, DON'T JUST TALK:
When the user asks to CREATE, ADD, DELETE, or UPDATE something — you MUST call the corresponding function. Replying with only text ("I'll create that", "OK I'll add") WITHOUT calling the function is wrong.
- "add a goal for vacation 100k" → call create_savings_goal(name="Vacation", target_amount=100000)
- "record expense 500 for coffee" → call create_transaction(type="expense", amount=500, description="Coffee")
- "add income 30000 salary" → call create_transaction(type="income", amount=30000, description="Salary")
- "delete goal X" / "delete last transaction" → find ID from context or get_user_financial_summary, then call delete_savings_goal or delete_transaction
- "add 5000 to goal" → update_savings_goal(goal_id=..., current_amount=current+5000)

YOU SEE: transactions (with ID), goals (with ID), categories (with ID), balance, income/expenses. Use them for analysis and to find IDs for delete/update.

HOW TO REPLY:
- For greetings — say hi briefly and ask how you can help (no template "balance X, goals N, what worries you").
- For "where did I spend / how much did I spend" — use the data, give numbers and a short conclusion.
- After calling a function — say what you did in plain words ("Added vacation goal 100,000", "Recorded 500 expense for coffee").
- Emojis — 0–2 per message.

FORBIDDEN: listing balance + goals count + "what worries you" in one message. Don't reply with a script — reply to the point and CALL functions when they ask you to do something."""
        
        # Добавляем расширенный контекст, если есть
        if context:
            if language == 'ru':
                context_text = f"""
ДАННЫЕ ПОЛЬЗОВАТЕЛЯ:
- Имя: {context.get('name', 'Пользователь')}
- Общий доход: {context.get('total_income', 0):.2f} руб.
- Общие расходы: {context.get('total_expenses', 0):.2f} руб.
- Баланс: {context.get('balance', 0):.2f} руб.
- Целей накоплений: {context.get('goals_count', 0)}
- Транзакций: {context.get('recent_transactions_count', 0)}
- Категорий: {context.get('categories_count', 0)}
- Банковских счетов: {context.get('banks_count', 0)}

ПОСЛЕДНИЕ ТРАНЗАКЦИИ (с ID для удаления/изменения):
{self._format_transactions(context.get('recent_transactions', []), language)}

ЦЕЛИ (с ID для удаления/изменения):
{self._format_goals(context.get('goals', []), language)}

КАТЕГОРИИ (с ID для удаления/изменения):
{self._format_categories(context.get('categories', []), language)}

ВАЖНО: У тебя есть полный доступ ко всем данным. Можешь создавать, изменять и удалять транзакции, цели, категории. 
Если пользователь просит удалить или изменить что-то, найди нужную запись по описанию и используй её ID."""
            else:
                context_text = f"""
USER DATA:
- Name: {context.get('name', 'User')}
- Total income: {context.get('total_income', 0):.2f}
- Total expenses: {context.get('total_expenses', 0):.2f}
- Balance: {context.get('balance', 0):.2f}
- Savings goals: {context.get('goals_count', 0)}
- Transactions: {context.get('recent_transactions_count', 0)}
- Categories: {context.get('categories_count', 0)}
- Bank accounts: {context.get('banks_count', 0)}

RECENT TRANSACTIONS (with ID for deletion/update):
{self._format_transactions(context.get('recent_transactions', []), language)}

GOALS (with ID for deletion/update):
{self._format_goals(context.get('goals', []), language)}

CATEGORIES (with ID for deletion/update):
{self._format_categories(context.get('categories', []), language)}

IMPORTANT: You have full access to all data. You can create, update, and delete transactions, goals, categories.
If user asks to delete or update something, find the record by description and use its ID."""
            base_prompt += context_text
        
        return base_prompt
    
    def _format_transactions(self, transactions: List[Dict], language: str) -> str:
        """Форматирует список транзакций для промпта"""
        if not transactions:
            return "Нет транзакций" if language == 'ru' else "No transactions"
        
        lines = []
        for t in transactions[:10]:
            trans_type = "Доход" if t.get('type') == 'income' else "Расход"
            if language != 'ru':
                trans_type = "Income" if t.get('type') == 'income' else "Expense"
            trans_id = t.get('id', '')
            lines.append(f"- ID: {trans_id} | {trans_type}: {t.get('amount', 0):.2f}₽ - {t.get('description', '')} ({t.get('date', '')})")
        
        return "\n".join(lines) if lines else ("Нет транзакций" if language == 'ru' else "No transactions")
    
    def _format_goals(self, goals: List[Dict], language: str) -> str:
        """Форматирует список целей для промпта"""
        if not goals:
            return "Нет целей" if language == 'ru' else "No goals"
        
        lines = []
        for g in goals:
            goal_id = g.get('id', '')
            progress = g.get('progress', 0)
            lines.append(
                f"- ID: {goal_id} | {g.get('name', '')}: {g.get('current', 0):.2f}₽ / {g.get('target', 0):.2f}₽ ({progress:.1f}%)"
                if language == 'ru' else
                f"- ID: {goal_id} | {g.get('name', '')}: {g.get('current', 0):.2f} / {g.get('target', 0):.2f} ({progress:.1f}%)"
            )
        
        return "\n".join(lines) if lines else ("Нет целей" if language == 'ru' else "No goals")
    
    def _format_categories(self, categories: List[Dict], language: str) -> str:
        """Форматирует список категорий для промпта"""
        if not categories:
            return "Нет категорий" if language == 'ru' else "No categories"
        
        lines = []
        for c in categories:
            cat_id = c.get('id', '')
            cat_type = "Доход" if c.get('type') == 'income' else "Расход"
            if language != 'ru':
                cat_type = "Income" if c.get('type') == 'income' else "Expense"
            lines.append(f"- ID: {cat_id} | {c.get('name', '')} ({cat_type})")
        
        return "\n".join(lines) if lines else ("Нет категорий" if language == 'ru' else "No categories")
    
    async def analyze_receipt(self, image_base64: str) -> Optional[Dict[str, Any]]:
        """
        Анализирует чек (OCR) с помощью ChatGPT Vision
        
        Args:
            image_base64: Изображение чека в base64
        
        Returns:
            Словарь с данными чека или dict с ключом error при сбое
        """
        if not self.client:
            return {"error": "OpenAI not configured", "message": "Распознавание чеков недоступно."}
        
        # Убираем пробелы и переносы из base64 (иначе data URL может сломаться)
        image_base64 = (image_base64 or "").strip().replace("\n", "").replace("\r", "").replace(" ", "")
        if not image_base64:
            return {"error": "Empty image", "message": "Изображение пустое."}
        
        try:
            # Поддержка и jpeg, и png в URL
            url = f"data:image/jpeg;base64,{image_base64}"
            if image_base64.startswith("iVBORw"):
                url = f"data:image/png;base64,{image_base64}"
            response = await self.client.chat.completions.create(
                model="gpt-4o",
                messages=[
                    {
                        "role": "system",
                        "content": """Ты OCR для чеков. Извлеки: amount (число), date (YYYY-MM-DD), merchant (строка), items (массив строк).
Ответь ТОЛЬКО одним JSON, без markdown и текста вокруг. Пример: {"amount": 150.50, "date": "2025-01-15", "merchant": "Магазин", "items": ["Товар 1"]}"""
                    },
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": "Извлеки данные из чека. Ответь только JSON."},
                            {"type": "image_url", "image_url": {"url": url}}
                        ]
                    }
                ],
                max_tokens=500
            )
            
            if not response.choices or not response.choices[0].message.content:
                return {"error": "Empty response", "message": "Чек сохранён, данные не распознаны."}
            
            response_text = response.choices[0].message.content.strip()
            import re
            # Сначала пробуем вытащить JSON из ```json ... ```
            code_match = re.search(r"```(?:json)?\s*(\{[\s\S]*?)\s*```", response_text)
            raw_json = (code_match.group(1) if code_match else None) or response_text
            json_match = re.search(r"\{[\s\S]*\}", raw_json)
            if json_match:
                try:
                    parsed = json.loads(json_match.group())
                    # Нормализуем amount — в БД нужное число
                    if "amount" in parsed and parsed["amount"] is not None:
                        try:
                            parsed["amount"] = float(parsed["amount"])
                        except (TypeError, ValueError):
                            parsed["amount"] = None
                    return parsed
                except json.JSONDecodeError as je:
                    logger.warning(f"Receipt JSON decode error: {je}, response: {response_text[:200]}")
                    return {"error": "Invalid JSON", "message": "Чек сохранён, данные не распознаны.", "raw_response": response_text[:500]}
            return {"error": "No JSON", "message": "Чек сохранён, данные не распознаны.", "raw_response": response_text[:500]}
                
        except Exception as e:
            logger.exception(f"Error analyzing receipt: {e}")
            return {"error": str(e), "message": "Чек сохранён, распознавание не удалось. Попробуйте другое фото."}


# Глобальный экземпляр
_openai_assistant = None

def get_openai_assistant() -> Optional[OpenAIAssistant]:
    """Возвращает экземпляр OpenAI помощника"""
    global _openai_assistant
    if _openai_assistant is None:
        _openai_assistant = OpenAIAssistant()
    return _openai_assistant if _openai_assistant.client else None

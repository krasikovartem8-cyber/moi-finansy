"""
AI Agent с функциями для выполнения действий
"""
import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List
import asyncpg

logger = logging.getLogger(__name__)

# Определения функций для OpenAI Function Calling
AI_FUNCTIONS = [
    {
        "type": "function",
        "function": {
            "name": "create_transaction",
            "description": "Создать транзакцию (доход или расход). ВЫЗЫВАЙ когда пользователь просит добавить/записать трату, доход, расход, пополнение — не отвечай только текстом, вызови функцию.",
            "parameters": {
                "type": "object",
                "properties": {
                    "type": {
                        "type": "string",
                        "enum": ["income", "expense"],
                        "description": "Тип транзакции: 'income' для дохода, 'expense' для расхода"
                    },
                    "amount": {
                        "type": "number",
                        "description": "Сумма транзакции (положительное число)"
                    },
                    "description": {
                        "type": "string",
                        "description": "Описание транзакции (что купил, откуда доход и т.д.)"
                    },
                    "category_id": {
                        "type": "string",
                        "description": "ID категории (опционально, можно оставить пустым если категории нет)"
                    },
                    "date": {
                        "type": "string",
                        "description": "Дата транзакции в формате YYYY-MM-DD (по умолчанию сегодня)"
                    }
                },
                "required": ["type", "amount", "description"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "create_savings_goal",
            "description": "Создать цель накопления. ВЫЗЫВАЙ когда пользователь просит добавить цель, копить на что-то, создать цель — не отвечай только текстом, вызови функцию с name и target_amount.",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Название цели (например, 'Отпуск', 'Новый телефон', 'Подушка безопасности')"
                    },
                    "target_amount": {
                        "type": "number",
                        "description": "Целевая сумма для накопления"
                    },
                    "deadline": {
                        "type": "string",
                        "description": "Срок достижения цели в формате YYYY-MM-DD (опционально)"
                    },
                    "icon": {
                        "type": "string",
                        "description": "Эмодзи для цели (по умолчанию 🎯)"
                    }
                },
                "required": ["name", "target_amount"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "create_category",
            "description": "Создать категорию доходов/расходов. ВЫЗЫВАЙ когда пользователь просит добавить категорию.",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Название категории"
                    },
                    "type": {
                        "type": "string",
                        "enum": ["income", "expense"],
                        "description": "Тип категории: 'income' для доходов, 'expense' для расходов"
                    },
                    "icon": {
                        "type": "string",
                        "description": "Эмодзи для категории (по умолчанию 📁)"
                    },
                    "color": {
                        "type": "string",
                        "description": "Цвет категории в формате HEX (по умолчанию #6366F1)"
                    }
                },
                "required": ["name", "type"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_user_financial_summary",
            "description": "Получить полную сводку: транзакции, цели, категории, баланс. Вызывай когда нужны актуальные данные или ID для удаления/изменения.",
            "parameters": {
                "type": "object",
                "properties": {},
                "required": []
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "search_transactions",
            "description": "Найти транзакции по описанию, сумме или дате. Используй для поиска ID транзакции перед удалением или изменением.",
            "parameters": {
                "type": "object",
                "properties": {
                    "description": {
                        "type": "string",
                        "description": "Текст для поиска в описании транзакции"
                    },
                    "amount": {
                        "type": "number",
                        "description": "Точная сумма для поиска (опционально)"
                    }
                },
                "required": []
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "delete_transaction",
            "description": "Удалить транзакцию. Используй, когда пользователь просит удалить трату или доход.",
            "parameters": {
                "type": "object",
                "properties": {
                    "transaction_id": {
                        "type": "string",
                        "description": "ID транзакции для удаления"
                    }
                },
                "required": ["transaction_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "update_transaction",
            "description": "Изменить транзакцию (сумму, описание, дату, категорию). Используй, когда пользователь хочет исправить транзакцию.",
            "parameters": {
                "type": "object",
                "properties": {
                    "transaction_id": {
                        "type": "string",
                        "description": "ID транзакции для изменения"
                    },
                    "amount": {
                        "type": "number",
                        "description": "Новая сумма (опционально)"
                    },
                    "description": {
                        "type": "string",
                        "description": "Новое описание (опционально)"
                    },
                    "date": {
                        "type": "string",
                        "description": "Новая дата в формате YYYY-MM-DD (опционально)"
                    },
                    "category_id": {
                        "type": "string",
                        "description": "Новая категория ID (опционально)"
                    }
                },
                "required": ["transaction_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "delete_savings_goal",
            "description": "Удалить цель накопления. Используй, когда пользователь просит удалить цель.",
            "parameters": {
                "type": "object",
                "properties": {
                    "goal_id": {
                        "type": "string",
                        "description": "ID цели для удаления"
                    }
                },
                "required": ["goal_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "update_savings_goal",
            "description": "Изменить цель накопления (название, сумму, срок). Используй, когда пользователь хочет изменить цель.",
            "parameters": {
                "type": "object",
                "properties": {
                    "goal_id": {
                        "type": "string",
                        "description": "ID цели для изменения"
                    },
                    "name": {
                        "type": "string",
                        "description": "Новое название (опционально)"
                    },
                    "target_amount": {
                        "type": "number",
                        "description": "Новая целевая сумма (опционально)"
                    },
                    "current_amount": {
                        "type": "number",
                        "description": "Текущая накопленная сумма (опционально, для пополнения цели)"
                    },
                    "deadline": {
                        "type": "string",
                        "description": "Новый срок в формате YYYY-MM-DD (опционально)"
                    }
                },
                "required": ["goal_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "delete_category",
            "description": "Удалить категорию. Используй, когда пользователь просит удалить категорию.",
            "parameters": {
                "type": "object",
                "properties": {
                    "category_id": {
                        "type": "string",
                        "description": "ID категории для удаления"
                    }
                },
                "required": ["category_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "update_category",
            "description": "Изменить категорию (название, иконку, цвет). Используй, когда пользователь хочет изменить категорию.",
            "parameters": {
                "type": "object",
                "properties": {
                    "category_id": {
                        "type": "string",
                        "description": "ID категории для изменения"
                    },
                    "name": {
                        "type": "string",
                        "description": "Новое название (опционально)"
                    },
                    "icon": {
                        "type": "string",
                        "description": "Новая иконка-эмодзи (опционально)"
                    },
                    "color": {
                        "type": "string",
                        "description": "Новый цвет в формате HEX (опционально)"
                    }
                },
                "required": ["category_id"]
            }
        }
    }
]

# Английские версии функций
AI_FUNCTIONS_EN = [
    {
        "type": "function",
        "function": {
            "name": "create_transaction",
            "description": "Create a new transaction (income or expense). Use when user wants to add a transaction.",
            "parameters": {
                "type": "object",
                "properties": {
                    "type": {
                        "type": "string",
                        "enum": ["income", "expense"],
                        "description": "Transaction type: 'income' for income, 'expense' for expense"
                    },
                    "amount": {
                        "type": "number",
                        "description": "Transaction amount (positive number)"
                    },
                    "description": {
                        "type": "string",
                        "description": "Transaction description (what was bought, source of income, etc.)"
                    },
                    "category_id": {
                        "type": "string",
                        "description": "Category ID (optional, can be empty if category doesn't exist)"
                    },
                    "date": {
                        "type": "string",
                        "description": "Transaction date in YYYY-MM-DD format (default: today)"
                    }
                },
                "required": ["type", "amount", "description"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "create_savings_goal",
            "description": "Create a new savings goal. Use when user wants to start saving for something.",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Goal name (e.g., 'Vacation', 'New Phone', 'Emergency Fund')"
                    },
                    "target_amount": {
                        "type": "number",
                        "description": "Target amount to save"
                    },
                    "deadline": {
                        "type": "string",
                        "description": "Goal deadline in YYYY-MM-DD format (optional)"
                    },
                    "icon": {
                        "type": "string",
                        "description": "Emoji for goal (default: 🎯)"
                    }
                },
                "required": ["name", "target_amount"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "create_category",
            "description": "Create a new category for transactions. Use when user wants to add a category.",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Category name"
                    },
                    "type": {
                        "type": "string",
                        "enum": ["income", "expense"],
                        "description": "Category type: 'income' for income, 'expense' for expenses"
                    },
                    "icon": {
                        "type": "string",
                        "description": "Emoji for category (default: 📁)"
                    },
                    "color": {
                        "type": "string",
                        "description": "Category color in HEX format (default: #6366F1)"
                    }
                },
                "required": ["name", "type"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_user_financial_summary",
            "description": "Get full financial summary of user (transactions, goals, categories, banks). Use for analyzing user's finances or finding transaction/goal IDs by description.",
            "parameters": {
                "type": "object",
                "properties": {},
                "required": []
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "search_transactions",
            "description": "Find transactions by description, amount, or date. Use to find transaction ID before deleting or updating.",
            "parameters": {
                "type": "object",
                "properties": {
                    "description": {
                        "type": "string",
                        "description": "Text to search in transaction description"
                    },
                    "amount": {
                        "type": "number",
                        "description": "Exact amount to search for (optional)"
                    }
                },
                "required": []
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "delete_transaction",
            "description": "Delete a transaction. Use when user asks to delete a transaction.",
            "parameters": {
                "type": "object",
                "properties": {
                    "transaction_id": {
                        "type": "string",
                        "description": "Transaction ID to delete"
                    }
                },
                "required": ["transaction_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "update_transaction",
            "description": "Update a transaction (amount, description, date, category). Use when user wants to modify a transaction.",
            "parameters": {
                "type": "object",
                "properties": {
                    "transaction_id": {
                        "type": "string",
                        "description": "Transaction ID to update"
                    },
                    "amount": {
                        "type": "number",
                        "description": "New amount (optional)"
                    },
                    "description": {
                        "type": "string",
                        "description": "New description (optional)"
                    },
                    "date": {
                        "type": "string",
                        "description": "New date in YYYY-MM-DD format (optional)"
                    },
                    "category_id": {
                        "type": "string",
                        "description": "New category ID (optional)"
                    }
                },
                "required": ["transaction_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "delete_savings_goal",
            "description": "Delete a savings goal. Use when user asks to delete a goal.",
            "parameters": {
                "type": "object",
                "properties": {
                    "goal_id": {
                        "type": "string",
                        "description": "Goal ID to delete"
                    }
                },
                "required": ["goal_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "update_savings_goal",
            "description": "Update a savings goal (name, amount, deadline). Use when user wants to modify a goal.",
            "parameters": {
                "type": "object",
                "properties": {
                    "goal_id": {
                        "type": "string",
                        "description": "Goal ID to update"
                    },
                    "name": {
                        "type": "string",
                        "description": "New name (optional)"
                    },
                    "target_amount": {
                        "type": "number",
                        "description": "New target amount (optional)"
                    },
                    "current_amount": {
                        "type": "number",
                        "description": "Current saved amount (optional, for adding to goal)"
                    },
                    "deadline": {
                        "type": "string",
                        "description": "New deadline in YYYY-MM-DD format (optional)"
                    }
                },
                "required": ["goal_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "delete_category",
            "description": "Delete a category. Use when user asks to delete a category.",
            "parameters": {
                "type": "object",
                "properties": {
                    "category_id": {
                        "type": "string",
                        "description": "Category ID to delete"
                    }
                },
                "required": ["category_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "update_category",
            "description": "Update a category (name, icon, color). Use when user wants to modify a category.",
            "parameters": {
                "type": "object",
                "properties": {
                    "category_id": {
                        "type": "string",
                        "description": "Category ID to update"
                    },
                    "name": {
                        "type": "string",
                        "description": "New name (optional)"
                    },
                    "icon": {
                        "type": "string",
                        "description": "New emoji icon (optional)"
                    },
                    "color": {
                        "type": "string",
                        "description": "New color in HEX format (optional)"
                    }
                },
                "required": ["category_id"]
            }
        }
    }
]


class AIAgent:
    """AI Agent с функциями для выполнения действий"""
    
    def __init__(self, db_pool: asyncpg.Pool, user_id: uuid.UUID):
        self.db_pool = db_pool
        self.user_id = user_id
    
    async def execute_function(self, function_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
        """Выполняет функцию агента"""
        try:
            if function_name == "create_transaction":
                return await self._create_transaction(arguments)
            elif function_name == "update_transaction":
                return await self._update_transaction(arguments)
            elif function_name == "delete_transaction":
                return await self._delete_transaction(arguments)
            elif function_name == "create_savings_goal":
                return await self._create_savings_goal(arguments)
            elif function_name == "update_savings_goal":
                return await self._update_savings_goal(arguments)
            elif function_name == "delete_savings_goal":
                return await self._delete_savings_goal(arguments)
            elif function_name == "create_category":
                return await self._create_category(arguments)
            elif function_name == "update_category":
                return await self._update_category(arguments)
            elif function_name == "delete_category":
                return await self._delete_category(arguments)
            elif function_name == "get_user_financial_summary":
                return await self._get_user_financial_summary()
            elif function_name == "search_transactions":
                return await self._search_transactions(arguments)
            else:
                return {"error": f"Unknown function: {function_name}"}
        except Exception as e:
            logger.error(f"Error executing function {function_name}: {e}")
            import traceback
            logger.error(traceback.format_exc())
            return {"error": str(e)}
    
    async def _create_transaction(self, args: Dict[str, Any]) -> Dict[str, Any]:
        """Создает транзакцию"""
        trans_id = uuid.uuid4()
        trans_date = datetime.now(timezone.utc)
        if args.get("date"):
            try:
                trans_date = datetime.fromisoformat(args["date"].replace('Z', '+00:00'))
            except:
                pass
        
        category_id = None
        if args.get("category_id"):
            try:
                category_id = uuid.UUID(args["category_id"])
            except:
                pass
        
        async with self.db_pool.acquire() as conn:
            await conn.execute(
                """INSERT INTO transactions (id, user_id, type, amount, category_id, description, date, created_at)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8)""",
                trans_id, self.user_id, args["type"], float(args["amount"]),
                category_id, args.get("description", ""), trans_date, datetime.now(timezone.utc)
            )
        
        return {
            "success": True,
            "message": f"Транзакция создана: {args['type']} {args['amount']}₽ - {args.get('description', '')}",
            "transaction_id": str(trans_id)
        }
    
    async def _create_savings_goal(self, args: Dict[str, Any]) -> Dict[str, Any]:
        """Создает цель накопления"""
        goal_id = uuid.uuid4()
        deadline = None
        if args.get("deadline"):
            try:
                deadline = datetime.fromisoformat(args["deadline"].replace('Z', '+00:00'))
            except:
                pass
        
        async with self.db_pool.acquire() as conn:
            await conn.execute(
                """INSERT INTO savings_goals (id, user_id, name, target_amount, current_amount, deadline, icon)
                   VALUES ($1, $2, $3, $4, $5, $6, $7)""",
                goal_id, self.user_id, args["name"], float(args["target_amount"]), 
                0.0, deadline, args.get("icon", "🎯")
            )
        
        return {
            "success": True,
            "message": f"Цель создана: {args['name']} - {args['target_amount']}₽",
            "goal_id": str(goal_id)
        }
    
    async def _create_category(self, args: Dict[str, Any]) -> Dict[str, Any]:
        """Создает категорию"""
        cat_id = uuid.uuid4()
        
        async with self.db_pool.acquire() as conn:
            try:
                await conn.execute(
                    """INSERT INTO categories (id, user_id, name, type, icon, color)
                       VALUES ($1, $2, $3, $4, $5, $6)""",
                    cat_id, self.user_id, args["name"], args["type"],
                    args.get("icon", "📁"), args.get("color", "#6366F1")
                )
            except asyncpg.exceptions.UniqueViolationError:
                return {
                    "error": "Категория с таким названием уже существует"
                }
        
        return {
            "success": True,
            "message": f"Категория создана: {args['name']}",
            "category_id": str(cat_id)
        }
    
    async def _get_user_financial_summary(self) -> Dict[str, Any]:
        """Получает полную финансовую сводку"""
        async with self.db_pool.acquire() as conn:
            # Транзакции (с ID для удаления/обновления)
            transactions = await conn.fetch(
                "SELECT id, type, amount, description, date FROM transactions WHERE user_id = $1 ORDER BY date DESC LIMIT 50",
                self.user_id
            )
            
            # Цели (с ID для удаления/обновления)
            goals = await conn.fetch(
                "SELECT id, name, target_amount, current_amount, deadline FROM savings_goals WHERE user_id = $1",
                self.user_id
            )
            
            # Категории
            categories = await conn.fetch(
                "SELECT id, name, type, icon FROM categories WHERE user_id = $1",
                self.user_id
            )
            
            # Банки (3NF: используем JOIN для получения bank_name)
            banks = await conn.fetch(
                """SELECT COALESCE(b.display_name_ru, b.display_name_en, b.name) as bank_name, 
                          ba.balance, ba.currency 
                   FROM bank_accounts ba
                   LEFT JOIN banks b ON ba.bank_id = b.id
                   WHERE ba.user_id = $1""",
                self.user_id
            )
        
        total_income = sum(float(t["amount"]) for t in transactions if t["type"] == "income")
        total_expenses = sum(float(t["amount"]) for t in transactions if t["type"] == "expense")
        balance = total_income - total_expenses
        
        return {
            "total_income": total_income,
            "total_expenses": total_expenses,
            "balance": balance,
            "transactions_count": len(transactions),
            "goals_count": len(goals),
            "categories_count": len(categories),
            "banks_count": len(banks),
            "recent_transactions": [
                {
                    "id": str(t["id"]),
                    "type": t["type"],
                    "amount": float(t["amount"]),
                    "description": t["description"],
                    "date": t["date"].isoformat() if hasattr(t["date"], 'isoformat') else str(t["date"])
                }
                for t in transactions[:10]
            ],
            "goals": [
                {
                    "id": str(g["id"]),
                    "name": g["name"],
                    "target": float(g["target_amount"]),
                    "current": float(g["current_amount"]),
                    "progress": float(g["current_amount"]) / float(g["target_amount"]) * 100 if g["target_amount"] > 0 else 0
                }
                for g in goals
            ],
            "categories": [
                {
                    "id": str(c["id"]),
                    "name": c["name"],
                    "type": c["type"]
                }
                for c in categories
            ]
        }
    
    async def _search_transactions(self, args: Dict[str, Any]) -> Dict[str, Any]:
        """Ищет транзакции по описанию или сумме"""
        async with self.db_pool.acquire() as conn:
            query = "SELECT id, type, amount, description, date FROM transactions WHERE user_id = $1"
            params = [self.user_id]
            param_num = 2
            
            if args.get("description"):
                query += f" AND description ILIKE ${param_num}"
                params.append(f"%{args['description']}%")
                param_num += 1
            
            if args.get("amount"):
                query += f" AND amount = ${param_num}"
                params.append(float(args["amount"]))
                param_num += 1
            
            query += " ORDER BY date DESC LIMIT 20"
            
            transactions = await conn.fetch(query, *params)
        
        return {
            "transactions": [
                {
                    "id": str(t["id"]),
                    "type": t["type"],
                    "amount": float(t["amount"]),
                    "description": t["description"],
                    "date": t["date"].isoformat() if hasattr(t["date"], 'isoformat') else str(t["date"])
                }
                for t in transactions
            ],
            "count": len(transactions)
        }
    
    async def _delete_transaction(self, args: Dict[str, Any]) -> Dict[str, Any]:
        """Удаляет транзакцию"""
        try:
            trans_id = uuid.UUID(args["transaction_id"])
        except:
            return {"error": "Неверный ID транзакции"}
        
        async with self.db_pool.acquire() as conn:
            result = await conn.execute(
                "DELETE FROM transactions WHERE id = $1 AND user_id = $2",
                trans_id, self.user_id
            )
            
            if result == "DELETE 0":
                return {"error": "Транзакция не найдена или не принадлежит пользователю"}
        
        return {
            "success": True,
            "message": "Транзакция удалена"
        }
    
    async def _update_transaction(self, args: Dict[str, Any]) -> Dict[str, Any]:
        """Обновляет транзакцию"""
        try:
            trans_id = uuid.UUID(args["transaction_id"])
        except:
            return {"error": "Неверный ID транзакции"}
        
        updates = []
        values = []
        param_num = 1
        
        if "amount" in args:
            updates.append(f"amount = ${param_num}")
            values.append(float(args["amount"]))
            param_num += 1
        
        if "description" in args:
            updates.append(f"description = ${param_num}")
            values.append(args["description"])
            param_num += 1
        
        if "date" in args:
            try:
                trans_date = datetime.fromisoformat(args["date"].replace('Z', '+00:00'))
                updates.append(f"date = ${param_num}")
                values.append(trans_date)
                param_num += 1
            except:
                pass
        
        if "category_id" in args and args["category_id"]:
            try:
                category_id = uuid.UUID(args["category_id"])
                updates.append(f"category_id = ${param_num}")
                values.append(category_id)
                param_num += 1
            except:
                pass
        
        if not updates:
            return {"error": "Не указано, что изменить"}
        
        values.append(trans_id)
        values.append(self.user_id)
        
        async with self.db_pool.acquire() as conn:
            result = await conn.execute(
                f"UPDATE transactions SET {', '.join(updates)} WHERE id = ${param_num} AND user_id = ${param_num + 1}",
                *values
            )
            
            if result == "UPDATE 0":
                return {"error": "Транзакция не найдена или не принадлежит пользователю"}
        
        return {
            "success": True,
            "message": "Транзакция обновлена"
        }
    
    async def _delete_savings_goal(self, args: Dict[str, Any]) -> Dict[str, Any]:
        """Удаляет цель накопления"""
        try:
            goal_id = uuid.UUID(args["goal_id"])
        except:
            return {"error": "Неверный ID цели"}
        
        async with self.db_pool.acquire() as conn:
            result = await conn.execute(
                "DELETE FROM savings_goals WHERE id = $1 AND user_id = $2",
                goal_id, self.user_id
            )
            
            if result == "DELETE 0":
                return {"error": "Цель не найдена или не принадлежит пользователю"}
        
        return {
            "success": True,
            "message": "Цель удалена"
        }
    
    async def _update_savings_goal(self, args: Dict[str, Any]) -> Dict[str, Any]:
        """Обновляет цель накопления"""
        try:
            goal_id = uuid.UUID(args["goal_id"])
        except:
            return {"error": "Неверный ID цели"}
        
        updates = []
        values = []
        param_num = 1
        
        if "name" in args:
            updates.append(f"name = ${param_num}")
            values.append(args["name"])
            param_num += 1
        
        if "target_amount" in args:
            updates.append(f"target_amount = ${param_num}")
            values.append(float(args["target_amount"]))
            param_num += 1
        
        if "current_amount" in args:
            updates.append(f"current_amount = ${param_num}")
            values.append(float(args["current_amount"]))
            param_num += 1
        
        if "deadline" in args:
            try:
                deadline = datetime.fromisoformat(args["deadline"].replace('Z', '+00:00'))
                updates.append(f"deadline = ${param_num}")
                values.append(deadline)
                param_num += 1
            except:
                pass
        
        if not updates:
            return {"error": "Не указано, что изменить"}
        
        values.append(goal_id)
        values.append(self.user_id)
        
        async with self.db_pool.acquire() as conn:
            result = await conn.execute(
                f"UPDATE savings_goals SET {', '.join(updates)} WHERE id = ${param_num} AND user_id = ${param_num + 1}",
                *values
            )
            
            if result == "UPDATE 0":
                return {"error": "Цель не найдена или не принадлежит пользователю"}
        
        return {
            "success": True,
            "message": "Цель обновлена"
        }
    
    async def _delete_category(self, args: Dict[str, Any]) -> Dict[str, Any]:
        """Удаляет категорию"""
        try:
            cat_id = uuid.UUID(args["category_id"])
        except:
            return {"error": "Неверный ID категории"}
        
        async with self.db_pool.acquire() as conn:
            result = await conn.execute(
                "DELETE FROM categories WHERE id = $1 AND user_id = $2",
                cat_id, self.user_id
            )
            
            if result == "DELETE 0":
                return {"error": "Категория не найдена или не принадлежит пользователю"}
        
        return {
            "success": True,
            "message": "Категория удалена"
        }
    
    async def _update_category(self, args: Dict[str, Any]) -> Dict[str, Any]:
        """Обновляет категорию"""
        try:
            cat_id = uuid.UUID(args["category_id"])
        except:
            return {"error": "Неверный ID категории"}
        
        updates = []
        values = []
        param_num = 1
        
        if "name" in args:
            updates.append(f"name = ${param_num}")
            values.append(args["name"])
            param_num += 1
        
        if "icon" in args:
            updates.append(f"icon = ${param_num}")
            values.append(args["icon"])
            param_num += 1
        
        if "color" in args:
            updates.append(f"color = ${param_num}")
            values.append(args["color"])
            param_num += 1
        
        if not updates:
            return {"error": "Не указано, что изменить"}
        
        values.append(cat_id)
        values.append(self.user_id)
        
        async with self.db_pool.acquire() as conn:
            try:
                result = await conn.execute(
                    f"UPDATE categories SET {', '.join(updates)} WHERE id = ${param_num} AND user_id = ${param_num + 1}",
                    *values
                )
                
                if result == "UPDATE 0":
                    return {"error": "Категория не найдена или не принадлежит пользователю"}
            except asyncpg.exceptions.UniqueViolationError:
                return {"error": "Категория с таким названием уже существует"}
        
        return {
            "success": True,
            "message": "Категория обновлена"
        }

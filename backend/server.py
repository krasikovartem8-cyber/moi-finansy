from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.gzip import GZipMiddleware
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import asyncpg
import asyncpg.exceptions
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import jwt
import bcrypt
import base64
import json
import random
from enum import Enum
from functools import lru_cache
from time import time
import asyncio

ROOT_DIR = Path(__file__).parent
# Загружаем .env с правильной кодировкой
load_dotenv(ROOT_DIR / '.env', encoding='utf-8')

# PostgreSQL connection pool
db_pool: Optional[asyncpg.Pool] = None

async def get_db_pool():
    """Get database connection pool (optimized for performance)"""
    global db_pool
    if db_pool is None:
        try:
            # Оптимизированный pool: больше соединений для параллельных запросов
            db_pool = await asyncpg.create_pool(
                host=os.environ.get('POSTGRES_HOST', 'localhost'),
                port=int(os.environ.get('POSTGRES_PORT', 5432)),
                user=os.environ.get('POSTGRES_USER', 'postgres'),
                password=os.environ.get('POSTGRES_PASSWORD', ''),
                database=os.environ.get('POSTGRES_DB', 'myfinances'),
                min_size=2,  # Минимум 2 соединения для быстрого старта
                max_size=20,  # Увеличено до 20 для параллельных запросов
                max_queries=50000,  # Лимит запросов на соединение
                max_inactive_connection_lifetime=300,  # Закрывать неактивные соединения через 5 минут
                timeout=30  # Таймаут получения соединения
            )
            logger.info("Database connection pool created successfully (optimized)")
        except asyncpg.InvalidPasswordError:
            logger.error("❌ ОШИБКА: Неверный пароль PostgreSQL. Проверьте backend/.env")
            raise
        except asyncpg.InvalidCatalogNameError:
            logger.error("❌ ОШИБКА: База данных не существует. Создайте БД и примените схему из database/schema.sql")
            raise
        except asyncpg.ConnectionRefusedError:
            logger.error("❌ ОШИБКА: Не удалось подключиться к PostgreSQL. Убедитесь, что PostgreSQL запущен.")
            raise
        except Exception as e:
            logger.error(f"❌ ОШИБКА подключения к БД: {type(e).__name__}: {e}")
            raise
    return db_pool

# JWT Settings
JWT_SECRET = os.environ.get('JWT_SECRET_KEY', 'default_secret')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 24

# Create the main app
app = FastAPI(title="Мои финансы / My Finances API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

# Добавляем сжатие ответов для экономии трафика и ускорения загрузки
app.add_middleware(GZipMiddleware, minimum_size=1000)  # Сжимать ответы больше 1KB

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ===== ENUMS =====
class TransactionType(str, Enum):
    INCOME = "income"
    EXPENSE = "expense"

class UserRole(str, Enum):
    GUEST = "guest"
    REGISTERED = "registered"
    PREMIUM = "premium"

class SubscriptionPlan(str, Enum):
    BASIC = "basic"  # Базовый: все кроме чеков, полной аналитики, ИИ 5 запросов/день
    STANDARD = "standard"  # Стандартный: чеки, полная аналитика, ИИ 10 запросов/день
    PREMIUM = "premium"  # Премиум: все без ограничений

# ===== MODELS =====
class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    language: str = "ru"

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    role: str
    subscription_plan: str = "basic"
    language: str
    created_at: str

class UserUpdate(BaseModel):
    name: Optional[str] = None
    language: Optional[str] = None
    theme: Optional[str] = None

class PlanUpgradeRequest(BaseModel):
    plan: str

class TokenResponse(BaseModel):
    token: str
    user: UserResponse

class CategoryCreate(BaseModel):
    name: str
    type: str  # Принимаем строку для гибкости
    icon: str = "📁"
    color: str = "#6366F1"

class CategoryResponse(BaseModel):
    id: str
    name: str
    type: str
    icon: str
    color: str

class TransactionCreate(BaseModel):
    type: TransactionType
    amount: float
    category_id: str
    description: Optional[str] = ""
    date: Optional[str] = None

class TransactionResponse(BaseModel):
    id: str
    user_id: str
    type: str
    amount: float
    category_id: str
    category_name: Optional[str] = None
    description: str
    date: str
    created_at: str

class SavingsGoalCreate(BaseModel):
    name: str
    target_amount: float
    deadline: Optional[str] = None
    icon: str = "🎯"

class SavingsGoalResponse(BaseModel):
    id: str
    user_id: str
    name: str
    target_amount: float
    current_amount: float
    deadline: Optional[str]
    icon: str
    progress: float

class SavingsGoalUpdate(BaseModel):
    name: Optional[str] = None
    target_amount: Optional[float] = None
    current_amount: Optional[float] = None
    deadline: Optional[str] = None
    icon: Optional[str] = None


class FundGoalRequest(BaseModel):
    amount: float

class BankAccountCreate(BaseModel):
    bank_name: str
    account_number: str
    balance: float = 0.0
    currency: str = "RUB"
    card_type: str = "debit"

class BankAccountResponse(BaseModel):
    id: str
    user_id: str
    bank_name: str
    account_number: str
    balance: float
    currency: str
    card_type: str
    last_updated: str

class AIMessageRequest(BaseModel):
    message: str
    context: Optional[Dict[str, Any]] = None

class AIMessageResponse(BaseModel):
    id: str
    user_message: str
    ai_response: str
    timestamp: str

class PaymentCreateRequest(BaseModel):
    plan_id: str  # standard | premium
    success_url: Optional[str] = None
    cancel_url: Optional[str] = None

class PaymentCreateResponse(BaseModel):
    confirmation_url: str
    payment_id: str

class ReceiptUpload(BaseModel):
    image_base64: str
    filename: Optional[str] = "receipt.jpg"
    is_pdf: Optional[bool] = False  # True = данные в base64 это PDF, конвертируем в изображение на сервере

class ReceiptResponse(BaseModel):
    id: str
    user_id: str
    image_url: str
    parsed_data: Dict[str, Any]
    category_id: Optional[str]
    amount: Optional[float]
    merchant: Optional[str]
    date: str
    created_at: str

class NotificationResponse(BaseModel):
    id: str
    user_id: str
    type: str
    message: str
    read: bool
    timestamp: str

class PushSubscribeRequest(BaseModel):
    endpoint: str
    keys: Dict[str, str]  # p256dh, auth

class AnalyticsResponse(BaseModel):
    total_income: float
    total_expenses: float
    balance: float
    expenses_by_category: List[Dict[str, Any]]
    income_vs_expenses: List[Dict[str, Any]]
    monthly_trends: List[Dict[str, Any]]
    savings_progress: float

# ===== HELPER FUNCTIONS =====
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_token(user_id: str, email: str) -> str:
    payload = {
        "user_id": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload["user_id"]
        
        pool = await get_db_pool()
        async with pool.acquire() as conn:
            # Проверяем, существует ли колонка subscription_plan
            try:
                user = await conn.fetchrow(
                    "SELECT id, email, name, role, subscription_plan, language, created_at FROM users WHERE id = $1",
                    uuid.UUID(user_id)
                )
                subscription_plan = user.get("subscription_plan", "basic") if user else "basic"
            except asyncpg.exceptions.UndefinedColumnError:
                # Если колонка не существует, делаем запрос без неё
                user = await conn.fetchrow(
                    "SELECT id, email, name, role, language, created_at FROM users WHERE id = $1",
                    uuid.UUID(user_id)
                )
                subscription_plan = "basic"  # Значение по умолчанию
        
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        
        return {
            "id": str(user["id"]),
            "email": user["email"],
            "name": user["name"],
            "role": user["role"],
            "subscription_plan": subscription_plan,
            "language": user["language"],
            "created_at": user["created_at"].isoformat() if user["created_at"] else datetime.now(timezone.utc).isoformat()
        }
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# ===== AUTH ROUTES =====
@api_router.post("/auth/register", response_model=TokenResponse)
async def register(user_data: UserCreate):
    pool = await get_db_pool()
    
    async with pool.acquire() as conn:
        # Check if user exists
        existing = await conn.fetchrow("SELECT id FROM users WHERE email = $1", user_data.email)
        if existing:
            raise HTTPException(status_code=400, detail="Email already registered")
        
        user_id = uuid.uuid4()
        password_hash = hash_password(user_data.password)
        created_at = datetime.now(timezone.utc)
        
        # Insert user
        await conn.execute(
            """INSERT INTO users (id, email, password_hash, name, role, language, theme, created_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)""",
            user_id, user_data.email, password_hash, user_data.name,
            UserRole.REGISTERED.value, user_data.language, "dark", created_at
        )
        
        # Create default categories
        default_categories = [
            ("Продукты", "Groceries", "expense", "🛒", "#EF4444"),
            ("Транспорт", "Transport", "expense", "🚗", "#F59E0B"),
            ("Развлечения", "Entertainment", "expense", "🎬", "#8B5CF6"),
            ("Рестораны", "Restaurants", "expense", "🍽️", "#EC4899"),
            ("Здоровье", "Health", "expense", "💊", "#10B981"),
            ("Одежда", "Clothing", "expense", "👕", "#3B82F6"),
            ("Зарплата", "Salary", "income", "💰", "#22C55E"),
            ("Фриланс", "Freelance", "income", "💻", "#06B6D4"),
            ("Инвестиции", "Investments", "income", "📈", "#6366F1"),
        ]
        
        for name, name_en, cat_type, icon, color in default_categories:
            cat_id = uuid.uuid4()
            await conn.execute(
                """INSERT INTO categories (id, user_id, name, type, icon, color)
                   VALUES ($1, $2, $3, $4, $5, $6)""",
                cat_id, user_id, name, cat_type, icon, color
            )
        
        # Create welcome notification
        notif_id = uuid.uuid4()
        await conn.execute(
            """INSERT INTO notifications (id, user_id, type, message, read, timestamp)
               VALUES ($1, $2, $3, $4, $5, $6)""",
            notif_id, user_id, "welcome",
            "Добро пожаловать в Мои Финансы! Начните управлять своими деньгами уже сегодня.",
            False, created_at
        )
    
    token = create_token(str(user_id), user_data.email)
    return TokenResponse(
        token=token,
        user=UserResponse(
            id=str(user_id),
            email=user_data.email,
            name=user_data.name,
            role=UserRole.REGISTERED.value,
            language=user_data.language,
            created_at=created_at.isoformat()
        )
    )

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    pool = await get_db_pool()
    
    async with pool.acquire() as conn:
        try:
            user = await conn.fetchrow(
                "SELECT id, email, name, role, subscription_plan, language, password_hash, created_at FROM users WHERE email = $1",
                credentials.email
            )
        except asyncpg.exceptions.UndefinedColumnError:
            user = await conn.fetchrow(
                "SELECT id, email, name, role, language, password_hash, created_at FROM users WHERE email = $1",
                credentials.email
            )
    
    if not user or not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    token = create_token(str(user["id"]), user["email"])
    return TokenResponse(
        token=token,
        user=UserResponse(
            id=str(user["id"]),
            email=user["email"],
            name=user["name"],
            role=user["role"],
            subscription_plan=user.get("subscription_plan", "basic") if hasattr(user, 'get') else (user["subscription_plan"] if "subscription_plan" in user.keys() else "basic"),
            language=user["language"],
            created_at=user["created_at"].isoformat() if user["created_at"] else datetime.now(timezone.utc).isoformat()
        )
    )

# ===== USER ROUTES =====
@api_router.get("/user/profile", response_model=UserResponse)
async def get_profile(user: dict = Depends(get_current_user)):
    return UserResponse(**user)

@api_router.put("/user/profile")
async def update_profile(update_data: UserUpdate, user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    
    update_fields = {k: v for k, v in update_data.model_dump().items() if v is not None}
    if not update_fields:
        return user
    
    set_clause = ", ".join([f"{k} = ${i+1}" for i, k in enumerate(update_fields.keys())])
    values = list(update_fields.values()) + [user_id]
    
    async with pool.acquire() as conn:
        await conn.execute(
            f"UPDATE users SET {set_clause} WHERE id = ${len(update_fields) + 1}",
            *values
        )
        updated_user = await conn.fetchrow(
            "SELECT id, email, name, role, subscription_plan, language, created_at FROM users WHERE id = $1",
            user_id
        )
    
    return {
        "id": str(updated_user["id"]),
        "email": updated_user["email"],
        "name": updated_user["name"],
        "role": updated_user["role"],
        "subscription_plan": updated_user.get("subscription_plan", "basic") if hasattr(updated_user, 'get') else "basic",
        "language": updated_user["language"],
        "created_at": updated_user["created_at"].isoformat() if updated_user["created_at"] else datetime.now(timezone.utc).isoformat()
    }

@api_router.post("/user/upgrade-premium")
async def upgrade_to_premium(user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    
    async with pool.acquire() as conn:
        await conn.execute(
            "UPDATE users SET role = $1, subscription_plan = $2 WHERE id = $3",
            UserRole.PREMIUM.value, SubscriptionPlan.PREMIUM.value, user_id
        )
        
        notif_id = uuid.uuid4()
        msg = "Поздравляем! Вы теперь Premium пользователь!"
        await conn.execute(
            """INSERT INTO notifications (id, user_id, type, message, read, timestamp)
               VALUES ($1, $2, $3, $4, $5, $6)""",
            notif_id, user_id, "premium", msg, False, datetime.now(timezone.utc)
        )
    asyncio.create_task(send_push_to_user(user_id, msg))
    return {"success": True, "role": UserRole.PREMIUM.value, "subscription_plan": SubscriptionPlan.PREMIUM.value}

@api_router.post("/user/upgrade-plan")
async def upgrade_plan(request: PlanUpgradeRequest, user: dict = Depends(get_current_user)):
    """Обновление тарифного плана"""
    plan = request.plan
    if plan not in ["basic", "standard", "premium"]:
        raise HTTPException(status_code=400, detail="Invalid plan")
    
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    language = user.get("language", "ru")
    
    async with pool.acquire() as conn:
        await conn.execute(
            "UPDATE users SET subscription_plan = $1 WHERE id = $2",
            plan, user_id
        )
        
        plan_names = {
            "basic": "Базовый" if language == "ru" else "Basic",
            "standard": "Стандартный" if language == "ru" else "Standard",
            "premium": "Премиум" if language == "ru" else "Premium"
        }
        plan_label = plan_names.get(plan, plan)
        msg = f"Ваш тариф обновлён до {plan_label}" if language == "ru" else f"Your plan updated to {plan_label}"
        notif_id = uuid.uuid4()
        await conn.execute(
            """INSERT INTO notifications (id, user_id, type, message, read, timestamp)
               VALUES ($1, $2, $3, $4, $5, $6)""",
            notif_id, user_id, "subscription", msg, False, datetime.now(timezone.utc)
        )
    asyncio.create_task(send_push_to_user(user_id, msg))
    return {"success": True, "subscription_plan": plan}

# ===== CATEGORIES ROUTES =====
@api_router.get("/categories", response_model=List[CategoryResponse])
async def get_categories(user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    
    async with pool.acquire() as conn:
        categories = await conn.fetch(
            "SELECT id, name, type, icon, color FROM categories WHERE user_id = $1 ORDER BY name",
            user_id
        )
    
    return [CategoryResponse(
        id=str(cat["id"]),
        name=cat["name"],
        type=cat["type"],
        icon=cat["icon"],
        color=cat["color"]
    ) for cat in categories]

@api_router.post("/categories", response_model=CategoryResponse)
async def create_category(category: CategoryCreate, user: dict = Depends(get_current_user)):
    try:
        pool = await get_db_pool()
        user_id = uuid.UUID(user["id"])
        cat_id = uuid.uuid4()
        
        # Валидация типа категории
        category_type = str(category.type).lower()
        if category_type not in ['income', 'expense']:
            raise HTTPException(
                status_code=400,
                detail="Тип категории должен быть 'income' или 'expense'" if user.get("language") == "ru" else "Category type must be 'income' or 'expense'"
            )
        
        async with pool.acquire() as conn:
            try:
                await conn.execute(
                    """INSERT INTO categories (id, user_id, name, type, icon, color)
                       VALUES ($1, $2, $3, $4, $5, $6)""",
                    cat_id, user_id, category.name, category_type, category.icon, category.color
                )
            except asyncpg.exceptions.UniqueViolationError:
                raise HTTPException(
                    status_code=400,
                    detail="Категория с таким названием уже существует" if user.get("language") == "ru" else "Category with this name already exists"
                )
            except Exception as e:
                logger.error(f"Database error creating category: {e}")
                raise HTTPException(
                    status_code=500,
                    detail=f"Ошибка при создании категории: {str(e)}" if user.get("language") == "ru" else f"Error creating category: {str(e)}"
                )
        
        return CategoryResponse(
            id=str(cat_id),
            name=category.name,
            type=category_type,
            icon=category.icon,
            color=category.color
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Unexpected error creating category: {e}")
        raise HTTPException(
            status_code=500,
            detail="Неожиданная ошибка при создании категории" if user.get("language") == "ru" else "Unexpected error creating category"
        )

# ===== TRANSACTIONS ROUTES =====
@api_router.get("/transactions", response_model=List[TransactionResponse])
async def get_transactions(
    limit: int = 50,
    type: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    
    query = "SELECT id, user_id, type, amount, category_id, description, date, created_at FROM transactions WHERE user_id = $1"
    params = [user_id]
    
    if type:
        query += " AND type = $2"
        params.append(type)
    
    query += " ORDER BY date DESC LIMIT $2" if not type else " ORDER BY date DESC LIMIT $3"
    if not type:
        params.append(limit)
    else:
        params.append(limit)
    
    async with pool.acquire() as conn:
        # Оптимизированный запрос с JOIN вместо двух отдельных запросов
        if type:
            optimized_query = """
                SELECT t.id, t.user_id, t.type, t.amount, t.category_id, t.description, t.date, t.created_at,
                       c.name as category_name
                FROM transactions t
                LEFT JOIN categories c ON t.category_id = c.id
                WHERE t.user_id = $1 AND t.type = $2
                ORDER BY t.date DESC
                LIMIT $3
            """
            transactions = await conn.fetch(optimized_query, user_id, type, limit)
        else:
            optimized_query = """
                SELECT t.id, t.user_id, t.type, t.amount, t.category_id, t.description, t.date, t.created_at,
                       c.name as category_name
                FROM transactions t
                LEFT JOIN categories c ON t.category_id = c.id
                WHERE t.user_id = $1
                ORDER BY t.date DESC
                LIMIT $2
            """
            transactions = await conn.fetch(optimized_query, user_id, limit)
    
    # Оптимизированное создание результата (без лишних проверок)
    return [
        TransactionResponse(
            id=str(t["id"]),
            user_id=str(t["user_id"]),
            type=t["type"],
            amount=float(t["amount"]),
            category_id=str(t["category_id"]) if t["category_id"] else "",
            category_name=t.get("category_name") or None,
            description=t["description"] or "",
            date=t["date"].isoformat() if t["date"] else datetime.now(timezone.utc).isoformat(),
            created_at=t["created_at"].isoformat() if t["created_at"] else datetime.now(timezone.utc).isoformat()
        )
        for t in transactions
    ]

@api_router.post("/transactions", response_model=TransactionResponse)
async def create_transaction(transaction: TransactionCreate, user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    trans_id = uuid.uuid4()
    category_id = uuid.UUID(transaction.category_id) if transaction.category_id else None
    trans_date = datetime.fromisoformat(transaction.date.replace('Z', '+00:00')) if transaction.date else datetime.now(timezone.utc)
    created_at = datetime.now(timezone.utc)
    
    language = user.get("language", "ru")
    async with pool.acquire() as conn:
        await conn.execute(
            """INSERT INTO transactions (id, user_id, type, amount, category_id, description, date, created_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)""",
            trans_id, user_id, transaction.type.value, transaction.amount,
            category_id, transaction.description or "", trans_date, created_at
        )
        
        # Get category name
        category_name = "Без категории" if language == "ru" else "Uncategorized"
        if category_id:
            cat = await conn.fetchrow("SELECT name FROM categories WHERE id = $1", category_id)
            if cat:
                category_name = cat["name"]
        
        # Уведомление о пополнении/списании
        amount_str = f"{transaction.amount:,.0f}".replace(",", " ")
        if transaction.type.value == "income":
            msg = f"Пополнение +{amount_str} ₽" if language == "ru" else f"Income +{amount_str}"
        else:
            msg = f"Списание −{amount_str} ₽" if language == "ru" else f"Expense −{amount_str}"
        if category_name and category_name not in ("Без категории", "Uncategorized"):
            msg += f" · {category_name}"
        notif_id = uuid.uuid4()
        await conn.execute(
            """INSERT INTO notifications (id, user_id, type, message, read, timestamp)
               VALUES ($1, $2, $3, $4, $5, $6)""",
            notif_id, user_id, "transaction", msg, False, created_at
        )
    
    asyncio.create_task(send_push_to_user(user_id, msg))
    return TransactionResponse(
        id=str(trans_id),
        user_id=str(user_id),
        type=transaction.type.value,
        amount=transaction.amount,
        category_id=transaction.category_id,
        category_name=category_name,
        description=transaction.description or "",
        date=trans_date.isoformat(),
        created_at=created_at.isoformat()
    )

@api_router.delete("/transactions/{transaction_id}")
async def delete_transaction(transaction_id: str, user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    trans_id = uuid.UUID(transaction_id)
    
    async with pool.acquire() as conn:
        result = await conn.execute(
            "DELETE FROM transactions WHERE id = $1 AND user_id = $2",
            trans_id, user_id
        )
    
    if result == "DELETE 0":
        raise HTTPException(status_code=404, detail="Transaction not found")
    return {"success": True}

# ===== SAVINGS GOALS ROUTES =====
@api_router.get("/savings-goals", response_model=List[SavingsGoalResponse])
async def get_savings_goals(user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    
    async with pool.acquire() as conn:
        goals = await conn.fetch(
            "SELECT id, user_id, name, target_amount, current_amount, deadline, icon FROM savings_goals WHERE user_id = $1",
            user_id
        )
    
    result = []
    for g in goals:
        progress = (float(g["current_amount"]) / float(g["target_amount"]) * 100) if g["target_amount"] > 0 else 0
        result.append(SavingsGoalResponse(
            id=str(g["id"]),
            user_id=str(g["user_id"]),
            name=g["name"],
            target_amount=float(g["target_amount"]),
            current_amount=float(g["current_amount"]),
            deadline=g["deadline"].isoformat() if g["deadline"] else None,
            icon=g["icon"],
            progress=min(progress, 100)
        ))
    return result

@api_router.post("/savings-goals", response_model=SavingsGoalResponse)
async def create_savings_goal(goal: SavingsGoalCreate, user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    goal_id = uuid.uuid4()
    deadline = datetime.fromisoformat(goal.deadline.replace('Z', '+00:00')) if goal.deadline else None
    
    async with pool.acquire() as conn:
        await conn.execute(
            """INSERT INTO savings_goals (id, user_id, name, target_amount, current_amount, deadline, icon)
               VALUES ($1, $2, $3, $4, $5, $6, $7)""",
            goal_id, user_id, goal.name, goal.target_amount, 0.0, deadline, goal.icon
        )
    
    return SavingsGoalResponse(
        id=str(goal_id),
        user_id=str(user_id),
        name=goal.name,
        target_amount=goal.target_amount,
        current_amount=0.0,
        deadline=goal.deadline,
        icon=goal.icon,
        progress=0
    )

@api_router.put("/savings-goals/{goal_id}", response_model=SavingsGoalResponse)
async def update_savings_goal(goal_id: str, update: SavingsGoalUpdate, user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    g_id = uuid.UUID(goal_id)
    
    update_fields = {k: v for k, v in update.model_dump().items() if v is not None}
    
    # Оптимизация: используем одно соединение для UPDATE и SELECT
    async with pool.acquire() as conn:
        if update_fields:
            # Handle deadline conversion
            if "deadline" in update_fields and update_fields["deadline"]:
                update_fields["deadline"] = datetime.fromisoformat(update_fields["deadline"].replace('Z', '+00:00'))
            
            set_clause = ", ".join([f"{k} = ${i+2}" for i, k in enumerate(update_fields.keys())])
            values = [g_id, user_id] + list(update_fields.values())
            
            await conn.execute(
                f"UPDATE savings_goals SET {set_clause} WHERE id = $1 AND user_id = $2",
                *values
            )
        
        goal = await conn.fetchrow(
            "SELECT id, user_id, name, target_amount, current_amount, deadline, icon FROM savings_goals WHERE id = $1 AND user_id = $2",
            g_id, user_id
        )
    
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    
    progress = (float(goal["current_amount"]) / float(goal["target_amount"]) * 100) if goal["target_amount"] > 0 else 0
    if progress >= 100:
        language = user.get("language", "ru")
        msg = f"Цель достигнута: {goal['name']}" if language == "ru" else f"Goal completed: {goal['name']}"
        async with pool.acquire() as conn:
            notif_id = uuid.uuid4()
            await conn.execute(
                """INSERT INTO notifications (id, user_id, type, message, read, timestamp)
                   VALUES ($1, $2, $3, $4, $5, $6)""",
                notif_id, user_id, "goal_completed", msg, False, datetime.now(timezone.utc)
            )
        asyncio.create_task(send_push_to_user(user_id, msg))
    return SavingsGoalResponse(
        id=str(goal["id"]),
        user_id=str(goal["user_id"]),
        name=goal["name"],
        target_amount=float(goal["target_amount"]),
        current_amount=float(goal["current_amount"]),
        deadline=goal["deadline"].isoformat() if goal["deadline"] else None,
        icon=goal["icon"],
        progress=min(progress, 100)
    )

@api_router.delete("/savings-goals/{goal_id}")
async def delete_savings_goal(goal_id: str, user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    g_id = uuid.UUID(goal_id)
    
    async with pool.acquire() as conn:
        result = await conn.execute(
            "DELETE FROM savings_goals WHERE id = $1 AND user_id = $2",
            g_id, user_id
        )
    
    if result == "DELETE 0":
        raise HTTPException(status_code=404, detail="Goal not found")
    return {"success": True}


@api_router.post("/savings-goals/{goal_id}/fund", response_model=SavingsGoalResponse)
async def fund_goal(goal_id: str, body: FundGoalRequest, user: dict = Depends(get_current_user)):
    """Пополнение цели: списание с баланса (создаётся расход) и увеличение current_amount цели."""
    if body.amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    g_id = uuid.UUID(goal_id)
    language = user.get("language", "ru")
    goal_completed_msg = None

    async with pool.acquire() as conn:
        goal = await conn.fetchrow(
            "SELECT id, user_id, name, target_amount, current_amount, deadline, icon FROM savings_goals WHERE id = $1 AND user_id = $2",
            g_id, user_id
        )
        if not goal:
            raise HTTPException(status_code=404, detail="Goal not found")

        rows = await conn.fetch(
            """SELECT type, amount FROM transactions WHERE user_id = $1""",
            user_id
        )
        total_income = sum(float(r["amount"]) for r in rows if r["type"] == "income")
        total_expenses = sum(float(r["amount"]) for r in rows if r["type"] == "expense")
        balance = total_income - total_expenses

        if balance < body.amount:
            raise HTTPException(
                status_code=400,
                detail="Недостаточно средств на балансе" if language == "ru" else "Insufficient balance"
            )

        trans_id = uuid.uuid4()
        now = datetime.now(timezone.utc)
        desc_ru = f"Перевод в цель: {goal['name']}"
        desc_en = f"Transfer to goal: {goal['name']}"
        description = desc_ru if language == "ru" else desc_en

        await conn.execute(
            """INSERT INTO transactions (id, user_id, type, amount, category_id, description, date, created_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)""",
            trans_id, user_id, "expense", body.amount, None, description, now, now
        )
        new_current = float(goal["current_amount"]) + body.amount
        await conn.execute(
            "UPDATE savings_goals SET current_amount = $1, updated_at = $2 WHERE id = $3 AND user_id = $4",
            new_current, now, g_id, user_id
        )
        goal = await conn.fetchrow(
            "SELECT id, user_id, name, target_amount, current_amount, deadline, icon FROM savings_goals WHERE id = $1 AND user_id = $2",
            g_id, user_id
        )
        progress = (float(goal["current_amount"]) / float(goal["target_amount"]) * 100) if goal["target_amount"] > 0 else 0
        # Уведомление о достижении цели (100%)
        if progress >= 100:
            msg_ru = f"Цель достигнута: {goal['name']}"
            msg_en = f"Goal completed: {goal['name']}"
            goal_completed_msg = msg_ru if language == "ru" else msg_en
            notif_id = uuid.uuid4()
            await conn.execute(
                """INSERT INTO notifications (id, user_id, type, message, read, timestamp)
                   VALUES ($1, $2, $3, $4, $5, $6)""",
                notif_id, user_id, "goal_completed", goal_completed_msg, False, now
            )

    progress = (float(goal["current_amount"]) / float(goal["target_amount"]) * 100) if goal["target_amount"] > 0 else 0
    if goal_completed_msg:
        asyncio.create_task(send_push_to_user(user_id, goal_completed_msg))
    return SavingsGoalResponse(
        id=str(goal["id"]),
        user_id=str(goal["user_id"]),
        name=goal["name"],
        target_amount=float(goal["target_amount"]),
        current_amount=float(goal["current_amount"]),
        deadline=goal["deadline"].isoformat() if goal["deadline"] else None,
        icon=goal["icon"],
        progress=min(progress, 100)
    )


@api_router.get("/user/balance")
async def get_user_balance(user: dict = Depends(get_current_user)):
    """Текущий баланс пользователя (доходы − расходы по всем транзакциям)."""
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT type, amount FROM transactions WHERE user_id = $1",
            user_id
        )
    total_income = sum(float(r["amount"]) for r in rows if r["type"] == "income")
    total_expenses = sum(float(r["amount"]) for r in rows if r["type"] == "expense")
    balance = total_income - total_expenses
    return {"balance": balance}

# ===== HELPER FUNCTIONS FOR BANKS (3NF) =====
async def get_bank_id_by_name(pool, bank_name: str) -> Optional[uuid.UUID]:
    """Получает bank_id по bank_name (для обратной совместимости)"""
    async with pool.acquire() as conn:
        # Сначала ищем существующий банк
        result = await conn.fetchrow(
            """SELECT id FROM banks 
               WHERE LOWER(name) = LOWER($1) 
                  OR LOWER(display_name_ru) = LOWER($1) 
                  OR LOWER(display_name_en) = LOWER($1)""",
            bank_name
        )
        if result:
            return result["id"]
        
        # Если не найдено, создаем запись в справочнике
        bank_id = uuid.uuid4()
        normalized_name = bank_name.lower().replace(' ', '_').replace('-', '_').replace('.', '')
        
        result = await conn.fetchrow(
            """INSERT INTO banks (id, name, display_name_ru, display_name_en, logo_emoji, api_supported)
               VALUES ($1, $2, $3, $4, $5, $6)
               ON CONFLICT (name) DO UPDATE SET name = banks.name
               RETURNING id""",
            bank_id, normalized_name, bank_name, bank_name, '🏦', False
        )
        return result["id"] if result else bank_id

async def get_bank_name_by_id(pool, bank_id: uuid.UUID, language: str = "ru") -> str:
    """Получает bank_name по bank_id для отображения"""
    async with pool.acquire() as conn:
        bank = await conn.fetchrow(
            "SELECT display_name_ru, display_name_en FROM banks WHERE id = $1",
            bank_id
        )
        if bank:
            return bank["display_name_ru"] if language == "ru" else bank["display_name_en"]
        return "Unknown Bank"

# ===== BANK ACCOUNTS ROUTES =====
@api_router.get("/banks", response_model=List[BankAccountResponse])
async def get_bank_accounts(user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    language = user.get("language", "ru")
    
    async with pool.acquire() as conn:
        # Используем JOIN для получения bank_name из справочника (3NF)
        accounts = await conn.fetch(
            """SELECT ba.id, ba.user_id, ba.account_number, ba.balance, ba.currency, ba.card_type, ba.last_updated,
                      COALESCE(b.display_name_ru, b.display_name_en, b.name) as bank_name
               FROM bank_accounts ba
               LEFT JOIN banks b ON ba.bank_id = b.id
               WHERE ba.user_id = $1""",
            user_id
        )
    
    return [BankAccountResponse(
        id=str(acc["id"]),
        user_id=str(acc["user_id"]),
        bank_name=acc["bank_name"] or "Unknown",
        account_number=acc["account_number"],
        balance=float(acc["balance"]),
        currency=acc["currency"],
        card_type=acc["card_type"],
        last_updated=acc["last_updated"].isoformat() if acc["last_updated"] else datetime.now(timezone.utc).isoformat()
    ) for acc in accounts]

@api_router.post("/banks", response_model=BankAccountResponse)
async def create_bank_account(account: BankAccountCreate, user: dict = Depends(get_current_user)):
    try:
        pool = await get_db_pool()
        user_id = uuid.UUID(user["id"])
        acc_id = uuid.uuid4()
        last_updated = datetime.now(timezone.utc)
        
        # Validate balance
        balance = float(account.balance) if account.balance else 0.0
        
        # Получаем bank_id по bank_name (3NF)
        bank_id = await get_bank_id_by_name(pool, account.bank_name)
        
        async with pool.acquire() as conn:
            try:
                # Используем bank_id вместо bank_name (3NF)
                await conn.execute(
                    """INSERT INTO bank_accounts (id, user_id, bank_id, account_number, balance, currency, card_type, last_updated)
                       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)""",
                    acc_id, user_id, bank_id, account.account_number,
                    balance, account.currency, account.card_type, last_updated
                )
            except asyncpg.exceptions.UniqueViolationError as e:
                logger.error(f"Unique violation error: {e}")
                raise HTTPException(
                    status_code=400,
                    detail="Счёт с таким номером уже существует для этого пользователя" if user.get("language") == "ru" else "Account with this number already exists for this user"
                )
            except Exception as e:
                logger.error(f"Database error creating bank account: {e}")
                raise HTTPException(
                    status_code=500,
                    detail=f"Ошибка при создании счёта: {str(e)}" if user.get("language") == "ru" else f"Error creating account: {str(e)}"
                )
        
        return BankAccountResponse(
            id=str(acc_id),
            user_id=str(user_id),
            bank_name=account.bank_name,
            account_number=account.account_number,
            balance=balance,
            currency=account.currency,
            card_type=account.card_type,
            last_updated=last_updated.isoformat()
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Unexpected error creating bank account: {e}")
        raise HTTPException(
            status_code=500,
            detail="Неожиданная ошибка при создании счёта" if user.get("language") == "ru" else "Unexpected error creating account"
        )

@api_router.post("/banks/{account_id}/refresh")
async def refresh_bank_account(account_id: str, user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    acc_id = uuid.UUID(account_id)
    
    async with pool.acquire() as conn:
        # Используем JOIN для получения bank_name (3NF)
        account = await conn.fetchrow(
            """SELECT ba.id, ba.account_number, ba.balance, ba.access_token,
                      COALESCE(b.display_name_ru, b.display_name_en, b.name) as bank_name
               FROM bank_accounts ba
               LEFT JOIN banks b ON ba.bank_id = b.id
               WHERE ba.id = $1 AND ba.user_id = $2""",
            acc_id, user_id
        )
        
        if not account:
            raise HTTPException(status_code=404, detail="Account not found")
        
        # Если есть access_token - используем реальный API
        if account["access_token"]:
            try:
                from integrations.bank_integration import get_bank_api
                bank_api = get_bank_api(account["bank_name"] or "")
                
                if bank_api:
                    # Получаем реальный баланс
                    real_balance = await bank_api.get_balance(
                        account["access_token"],
                        str(account["id"])
                    )
                    
                    if real_balance is not None:
                        old_balance = float(account["balance"])
                        change = real_balance - old_balance
                        
                        await conn.execute(
                            "UPDATE bank_accounts SET balance = $1, last_updated = $2 WHERE id = $3",
                            real_balance, datetime.now(timezone.utc), acc_id
                        )
                        
                        return {
                            "success": True,
                            "new_balance": real_balance,
                            "change": change,
                            "source": "bank_api"
                        }
            except Exception as e:
                logger.error(f"Error refreshing from bank API: {e}")
                # Fallback to mock if API fails
        
        # Mock: simulate balance update (если нет токена или API не работает)
        import random
        change = random.uniform(-500, 1000)
        new_balance = max(0, float(account["balance"]) + change)
        
        await conn.execute(
            "UPDATE bank_accounts SET balance = $1, last_updated = $2 WHERE id = $3",
            new_balance, datetime.now(timezone.utc), acc_id
        )
    
    return {
        "success": True,
        "new_balance": new_balance,
        "change": change,
        "source": "demo"
    }

# ===== BANK OAUTH ROUTES =====
@api_router.get("/banks/oauth/{bank_name}/authorize")
async def bank_oauth_authorize(bank_name: str, user: dict = Depends(get_current_user)):
    """Генерирует URL для OAuth авторизации банка"""
    try:
        from integrations.bank_integration import get_bank_api
        
        bank_api = get_bank_api(bank_name)
        if not bank_api:
            raise HTTPException(
                status_code=400,
                detail=f"Банк {bank_name} не поддерживается" if user.get("language") == "ru" else f"Bank {bank_name} not supported"
            )
        
        # Генерируем state для безопасности
        state = str(uuid.uuid4())
        
        # Сохраняем state в БД
        pool = await get_db_pool()
        user_id = uuid.UUID(user["id"])
        
        # Получаем bank_id по bank_name (3NF)
        pool = await get_db_pool()
        bank_id = await get_bank_id_by_name(pool, bank_name)
        
        async with pool.acquire() as conn:
            await conn.execute(
                """INSERT INTO bank_connections (user_id, bank_id, state, status)
                   VALUES ($1, $2, $3, 'pending')
                   ON CONFLICT (state) DO UPDATE SET user_id = $1, bank_id = $2, status = 'pending'""",
                user_id, bank_id, state
            )
        
        # Генерируем URL авторизации
        auth_url = bank_api.get_authorization_url(state)
        
        return {"authorization_url": auth_url, "state": state}
        
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="Интеграция с банками не настроена" if user.get("language") == "ru" else "Bank integration not configured"
        )
    except Exception as e:
        logger.error(f"Error generating OAuth URL: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Ошибка при генерации URL авторизации: {str(e)}" if user.get("language") == "ru" else f"Error generating auth URL: {str(e)}"
        )

@api_router.get("/banks/oauth/callback")
async def bank_oauth_callback(
    code: str,
    state: str,
    user: dict = Depends(get_current_user)
):
    """Обрабатывает callback от банка после OAuth авторизации"""
    try:
        from integrations.bank_integration import get_bank_api
        
        pool = await get_db_pool()
        user_id = uuid.UUID(user["id"])
        
        async with pool.acquire() as conn:
            # Проверяем state и получаем bank_name через JOIN (3NF)
            connection = await conn.fetchrow(
                """SELECT bc.user_id, 
                          COALESCE(b.display_name_ru, b.display_name_en, b.name) as bank_name
                   FROM bank_connections bc
                   LEFT JOIN banks b ON bc.bank_id = b.id
                   WHERE bc.state = $1""",
                state
            )
            
            if not connection:
                raise HTTPException(status_code=400, detail="Invalid state")
            
            if str(connection["user_id"]) != user["id"]:
                raise HTTPException(status_code=403, detail="State mismatch")
            
            bank_name = connection["bank_name"]
            bank_api = get_bank_api(bank_name or "")
            
            if not bank_api:
                raise HTTPException(status_code=400, detail="Bank not supported")
            
            # Обмениваем код на токен
            token_data = await bank_api.exchange_code_for_token(code)
            
            if not token_data:
                raise HTTPException(status_code=400, detail="Failed to exchange token")
            
            access_token = token_data.get("access_token")
            refresh_token = token_data.get("refresh_token")
            
            # Сохраняем токены
            await conn.execute(
                """UPDATE bank_connections 
                   SET access_token = $1, refresh_token = $2, status = 'connected', connected_at = $3
                   WHERE state = $4""",
                access_token, refresh_token, datetime.now(timezone.utc), state
            )
            
            # Получаем счета из банка
            accounts = await bank_api.get_accounts(access_token)
            
            if accounts:
                # Получаем bank_id по bank_name (3NF)
                bank_id = await get_bank_id_by_name(pool, bank_name)
                
                # Сохраняем счета
                for acc in accounts:
                    acc_id = uuid.uuid4()
                    await conn.execute(
                        """INSERT INTO bank_accounts 
                           (id, user_id, bank_id, account_number, balance, currency, card_type, access_token, last_updated)
                           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                           ON CONFLICT (user_id, account_number) 
                           DO UPDATE SET balance = $5, access_token = $8, last_updated = $9""",
                        acc_id, user_id, bank_id,
                        acc.get("accountNumber", ""),
                        float(acc.get("balance", 0)),
                        acc.get("currency", "RUB"),
                        acc.get("cardType", "debit"),
                        access_token,
                        datetime.now(timezone.utc)
                    )
        
        return {
            "success": True,
            "message": "Банк успешно подключен" if user.get("language") == "ru" else "Bank connected successfully"
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error processing OAuth callback: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Ошибка при подключении банка: {str(e)}" if user.get("language") == "ru" else f"Error connecting bank: {str(e)}"
        )

# ===== AI ASSISTANT ROUTES =====
@api_router.post("/ai-assistant", response_model=AIMessageResponse)
async def chat_with_ai(request: AIMessageRequest, user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    language = user.get("language", "ru")
    subscription_plan = user.get("subscription_plan", "basic")
    
    # Проверка лимита ИИ запросов (только если таблица существует)
    today = datetime.now(timezone.utc).date()
    try:
        async with pool.acquire() as conn:
            # Проверяем, существует ли таблица
            table_exists = await conn.fetchval("""
                SELECT EXISTS (
                    SELECT 1 FROM information_schema.tables 
                    WHERE table_name = 'ai_requests_daily'
                )
            """)
            
            if table_exists:
                daily_request = await conn.fetchrow(
                    "SELECT request_count FROM ai_requests_daily WHERE user_id = $1 AND request_date = $2",
                    user_id, today
                )
                
                current_count = daily_request["request_count"] if daily_request else 0
                
                # Лимиты по планам
                limits = {
                    "basic": 5,
                    "standard": 10,
                    "premium": 999999  # Без ограничений
                }
                limit = limits.get(subscription_plan, 5)
                
                if current_count >= limit:
                    raise HTTPException(
                        status_code=403,
                        detail=f"Достигнут лимит ИИ запросов ({limit}/день). Обновите план для большего количества запросов." if language == "ru" 
                        else f"AI request limit reached ({limit}/day). Upgrade your plan for more requests."
                    )
                
                # Увеличиваем счетчик
                if daily_request:
                    await conn.execute(
                        "UPDATE ai_requests_daily SET request_count = request_count + 1, updated_at = $1 WHERE user_id = $2 AND request_date = $3",
                        datetime.now(timezone.utc), user_id, today
                    )
                else:
                    await conn.execute(
                        "INSERT INTO ai_requests_daily (id, user_id, request_date, request_count) VALUES ($1, $2, $3, 1)",
                        uuid.uuid4(), user_id, today
                    )
    except asyncpg.exceptions.UndefinedTableError:
        # Таблица не существует - пропускаем проверку лимита (для обратной совместимости)
        logger.warning("Table ai_requests_daily does not exist, skipping limit check")
    except HTTPException:
        raise
    except Exception as e:
        # Если ошибка при проверке лимита, логируем и продолжаем (для обратной совместимости)
        logger.warning(f"Error checking AI request limit: {e}, continuing without limit check")

    # Оптимизированный запрос: получаем только необходимые данные и меньше транзакций
    async with pool.acquire() as conn:
        # Уменьшено до 30 транзакций для AI контекста (было 50)
        transactions = await conn.fetch(
            "SELECT id, type, amount, description, date FROM transactions WHERE user_id = $1 ORDER BY date DESC LIMIT 30",
            user_id
        )
        goals = await conn.fetch(
            "SELECT id, name, target_amount, current_amount, deadline FROM savings_goals WHERE user_id = $1",
            user_id
        )
        categories = await conn.fetch(
            "SELECT id, name, type, icon FROM categories WHERE user_id = $1",
            user_id
        )
        banks = await conn.fetch(
            """SELECT COALESCE(b.display_name_ru, b.display_name_en, b.name) as bank_name, 
                      ba.balance, ba.currency 
               FROM bank_accounts ba
               LEFT JOIN banks b ON ba.bank_id = b.id
               WHERE ba.user_id = $1""",
            user_id
        )
    
    total_income = sum(float(t["amount"]) for t in transactions if t["type"] == "income")
    total_expenses = sum(float(t["amount"]) for t in transactions if t["type"] == "expense")
    balance = total_income - total_expenses
    
    # Подготовка расширенного контекста для AI (с ID для удаления/обновления)
    context = {
        "name": user["name"],
        "total_income": total_income,
        "total_expenses": total_expenses,
        "balance": balance,
        "goals_count": len(goals),
        "recent_transactions_count": len(transactions),
        "categories_count": len(categories),
        "banks_count": len(banks),
        "recent_transactions": [
            {
                "id": str(t["id"]),
                "type": t["type"],
                "amount": float(t["amount"]),
                "description": (t["description"] or "")[:100],  # Ограничиваем длину описания
                "date": t["date"].isoformat() if hasattr(t["date"], 'isoformat') else str(t["date"])
            }
            for t in transactions[:15]  # Уменьшено до 15 для контекста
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
    
    # Попытка использовать OpenAI (ChatGPT) с function calling
    ai_response = None
    function_results = []
    
    try:
        from integrations.openai_integration import get_openai_assistant
        from integrations.ai_agent import AIAgent, AI_FUNCTIONS, AI_FUNCTIONS_EN
        
        assistant = get_openai_assistant()
        if assistant:
            logger.info(f"Calling OpenAI API with message: {request.message[:50]}...")
            
            # Выбираем функции в зависимости от языка
            functions = AI_FUNCTIONS if language == 'ru' else AI_FUNCTIONS_EN
            
            # Первый запрос к AI
            ai_response, function_calls = await assistant.chat(
                user_message=request.message,
                context=context,
                language=language,
                functions=functions
            )
            
            # Если AI вызвал функции, выполняем их
            if function_calls:
                agent = AIAgent(pool, user_id)
                all_results = []
                
                for func_call in function_calls:
                    func_name = func_call["name"]
                    func_args = func_call["arguments"]
                    
                    logger.info(f"Executing function: {func_name} with args: {func_args}")
                    result = await agent.execute_function(func_name, func_args)
                    function_results.append({
                        "function": func_name,
                        "result": result
                    })
                    all_results.append({
                        "function": func_name,
                        "message": result.get("message") or result.get("error", f"Function {func_name} executed"),
                        "success": result.get("success", False)
                    })
                
                # Оптимизированное обновление контекста после выполнения функций (меньше данных)
                async with pool.acquire() as conn:
                    transactions = await conn.fetch(
                        "SELECT id, type, amount, description, date FROM transactions WHERE user_id = $1 ORDER BY date DESC LIMIT 30",
                        user_id
                    )
                    goals = await conn.fetch(
                        "SELECT id, name, target_amount, current_amount, deadline FROM savings_goals WHERE user_id = $1",
                        user_id
                    )
                    categories = await conn.fetch(
                        "SELECT id, name, type, icon FROM categories WHERE user_id = $1",
                        user_id
                    )
                
                total_income = sum(float(t["amount"]) for t in transactions if t["type"] == "income")
                total_expenses = sum(float(t["amount"]) for t in transactions if t["type"] == "expense")
                balance = total_income - total_expenses
                
                context.update({
                    "total_income": total_income,
                    "total_expenses": total_expenses,
                    "balance": balance,
                    "recent_transactions": [
                        {
                            "id": str(t["id"]),
                            "type": t["type"],
                            "amount": float(t["amount"]),
                            "description": (t["description"] or "")[:100],  # Ограничиваем длину
                            "date": t["date"].isoformat() if hasattr(t["date"], 'isoformat') else str(t["date"])
                        }
                        for t in transactions[:15]  # Уменьшено до 15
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
                })
                
                # Формируем сообщение о результатах для AI
                results_summary = "\n".join([
                    f"- {r['function']}: {r.get('message', 'Выполнено')}" 
                    for r in all_results
                ])
                
                follow_up_message = (
                    f"Ты только что выполнил действия:\n{results_summary}\n\n"
                    f"Сообщи пользователю об этом естественно, как в обычном разговоре. "
                    f"НЕ используй формальные фразы типа 'Транзакция создана' или 'Функция выполнена'. "
                    f"Просто скажи что сделал, как будто помогаешь другу. Будь кратким и дружелюбным."
                    if language == 'ru' else
                    f"You just executed actions:\n{results_summary}\n\n"
                    f"Tell the user about this naturally, like in a normal conversation. "
                    f"DON'T use formal phrases like 'Transaction created' or 'Function executed'. "
                    f"Just say what you did, like you're helping a friend. Be brief and friendly."
                )
                
                # Второй запрос к AI с результатами функций
                follow_up_response, _ = await assistant.chat(
                    user_message=follow_up_message,
                    context=context,
                    language=language,
                    functions=functions
                )
                
                if follow_up_response:
                    ai_response = follow_up_response
            
            if ai_response:
                logger.info(f"Successfully got response from OpenAI: {ai_response[:50]}...")
                # Убираем заскриптованный шаблон: баланс + целей накоплений + "продолжай/беспокоит"
                _lower = ai_response.lower()
                if ("баланс" in _lower or "balance" in _lower) and ("целей" in _lower or "goals" in _lower) and ("продолжай" in _lower or "беспокоит" in _lower or "what worries" in _lower or "keep it up" in _lower):
                    import random
                    if language == "ru":
                        ai_response = random.choice([
                            "Привет! Чем помочь — траты, цели, совет?",
                            "Привет! Что хочешь сделать?",
                            "Здравствуй, пиши что нужно.",
                        ])
                    else:
                        ai_response = random.choice([
                            "Hi! What do you need?",
                            "Hi! Spending, goals, or advice?",
                            "Hey, what's up?",
                        ])
                    logger.info("Replaced scripted AI reply with natural greeting")
            else:
                logger.warning("OpenAI returned None response")
        else:
            logger.warning("OpenAI assistant not available (no client)")
    except ImportError as e:
        logger.error(f"Failed to import modules: {e}")
        logger.error("Make sure 'openai' package is installed: pip install openai")
    except Exception as e:
        logger.error(f"Error calling OpenAI API: {type(e).__name__}: {e}")
        import traceback
        logger.error(traceback.format_exc())
    
    # ── Fallback с парсингом команд (когда OpenAI недоступен) ──
    if not ai_response:
        import random, re as _re
        logger.info("Using fallback AI (local command parser)")
        msg = request.message.strip()
        msg_low = msg.lower()

        # --- Утилита: распарсить сумму из текста ---
        def _parse_amount(text: str) -> Optional[float]:
            """Парсит '150к', '150 000', '150000', '1.5 млн', '50 тысяч' и т.д."""
            text = text.lower().replace(" ", "").replace("\u00a0", "")
            m = _re.search(r'(\d[\d.,]*)\s*(к|тыс|тысяч|k|млн|m|мил)?', text)
            if not m:
                return None
            num_str = m.group(1).replace(",", ".")
            try:
                num = float(num_str)
            except ValueError:
                return None
            suffix = (m.group(2) or "").lower()
            if suffix in ("к", "тыс", "тысяч", "k"):
                num *= 1000
            elif suffix in ("млн", "m", "мил"):
                num *= 1_000_000
            return num

        # --- Утилита: извлечь название из кавычек или после ключевых слов ---
        def _extract_name(text: str, keywords: list) -> str:
            # Из кавычек
            q = _re.search(r'[«"\'](.*?)[»"\']', text)
            if q:
                return q.group(1).strip()
            # После ключевого слова «название / name / на»
            for kw in keywords:
                idx = text.lower().find(kw)
                if idx >= 0:
                    rest = text[idx + len(kw):].strip()
                    # Берём до «сумма / на сумму / и сумма / за» или до конца
                    cut = _re.split(r'\b(?:сумм|за\s+\d|и\s+сумм|target|amount)\b', rest, flags=_re.I)
                    name = cut[0].strip(' ,.-—:')
                    if name:
                        return name
            return ""

        fallback_handled = False
        from integrations.ai_agent import AIAgent
        agent = AIAgent(pool, user_id)

        # ─── 1. СОЗДАНИЕ ЦЕЛИ НАКОПЛЕНИЯ ───
        if any(w in msg_low for w in ['накоплени', 'копить', 'коплю', 'цель', 'создай цель', 'добавь цель', 'новая цель',
                                       'save for', 'saving goal', 'create goal', 'add goal', 'new goal']):
            amount = _parse_amount(msg)
            name_keywords_ru = ['название ', 'назван ', 'на ', 'коплю на ', 'копить на ', 'цель ']
            name_keywords_en = ['name ', 'for ', 'goal ']
            goal_name = _extract_name(msg, name_keywords_ru + name_keywords_en)
            # Если имя не нашли, пытаемся взять фразу целиком без цифр
            if not goal_name:
                cleaned = _re.sub(r'(сделай|создай|добавь|новое?|накопление|цель|мне|и|на|сумм[аы]?\s*\d[\d\s,.кktысяч]*)', '', msg, flags=_re.I).strip(' ,.-—:')
                if cleaned:
                    goal_name = cleaned[:60]
            if amount and amount > 0:
                if not goal_name:
                    goal_name = "Накопление" if language == "ru" else "Savings goal"
                result = await agent.execute_function("create_savings_goal", {
                    "name": goal_name[:100],
                    "target_amount": amount
                })
                if result.get("success"):
                    ai_response = f"Готово! Создал цель «{goal_name}» на {amount:,.0f}₽. Удачи в накоплении!" if language == "ru" else f"Done! Created goal '{goal_name}' for {amount:,.0f}. Good luck saving!"
                else:
                    ai_response = result.get("error") or result.get("message", "Ошибка")
                fallback_handled = True
            elif any(w in msg_low for w in ['сделай', 'создай', 'добавь', 'create', 'add', 'make']):
                ai_response = ("Напиши название и сумму цели. Например: «Создай цель Айфон на 150к»"
                               if language == "ru" else "Tell me the goal name and amount. Example: 'Create goal iPhone for 150k'")
                fallback_handled = True

        # ─── 2. СОЗДАНИЕ ТРАНЗАКЦИИ (расход) ───
        if not fallback_handled and any(w in msg_low for w in ['расход', 'потратил', 'трата', 'запиши расход', 'записать расход',
                                                                'купил', 'заплатил', 'оплатил',
                                                                'expense', 'spent', 'paid', 'bought']):
            amount = _parse_amount(msg)
            desc_kw = ['на ', 'за ', 'for ', 'on ']
            desc = _extract_name(msg, desc_kw)
            if not desc:
                cleaned = _re.sub(r'(запиши|добавь|расход|потратил|трата|купил|заплатил|оплатил|сумм[аы]?\s*\d[\d\s,.кktысяч]*|\d[\d\s,.кktысяч]*)', '', msg, flags=_re.I).strip(' ,.-—:')
                desc = cleaned[:100] if cleaned else ""
            if amount and amount > 0:
                if not desc:
                    desc = "Расход" if language == "ru" else "Expense"
                result = await agent.execute_function("create_transaction", {
                    "type": "expense",
                    "amount": amount,
                    "description": desc[:200]
                })
                if result.get("success"):
                    ai_response = f"Записал расход {amount:,.0f}₽ — {desc}." if language == "ru" else f"Recorded expense {amount:,.0f} — {desc}."
                else:
                    ai_response = result.get("error") or "Ошибка"
                fallback_handled = True

        # ─── 3. СОЗДАНИЕ ТРАНЗАКЦИИ (доход) ───
        if not fallback_handled and any(w in msg_low for w in ['доход', 'зарплат', 'получил', 'пополнение', 'заработал', 'запиши доход',
                                                                'income', 'salary', 'earned', 'received']):
            amount = _parse_amount(msg)
            desc_kw = ['за ', 'от ', 'from ', 'for ']
            desc = _extract_name(msg, desc_kw)
            if not desc:
                cleaned = _re.sub(r'(запиши|добавь|доход|зарплат[аеу]?|получил|пополнение|заработал|сумм[аы]?\s*\d[\d\s,.кktысяч]*|\d[\d\s,.кktысяч]*)', '', msg, flags=_re.I).strip(' ,.-—:')
                desc = cleaned[:100] if cleaned else ""
            if amount and amount > 0:
                if not desc:
                    desc = "Доход" if language == "ru" else "Income"
                result = await agent.execute_function("create_transaction", {
                    "type": "income",
                    "amount": amount,
                    "description": desc[:200]
                })
                if result.get("success"):
                    ai_response = f"Записал доход {amount:,.0f}₽ — {desc}." if language == "ru" else f"Recorded income {amount:,.0f} — {desc}."
                else:
                    ai_response = result.get("error") or "Ошибка"
                fallback_handled = True

        # ─── 4. ПОПОЛНЕНИЕ ЦЕЛИ ───
        if not fallback_handled and any(w in msg_low for w in ['пополни цель', 'добавь к цели', 'внести в цель', 'add to goal', 'fund goal']):
            amount = _parse_amount(msg)
            if amount and amount > 0 and goals:
                # Пытаемся найти цель по имени в сообщении
                target_goal = None
                for g in goals:
                    if g["name"].lower() in msg_low:
                        target_goal = g
                        break
                if not target_goal:
                    target_goal = goals[0]  # Первая цель по умолчанию
                new_current = float(target_goal["current_amount"]) + amount
                result = await agent.execute_function("update_savings_goal", {
                    "goal_id": str(target_goal["id"]),
                    "current_amount": new_current
                })
                if result.get("success"):
                    progress = new_current / float(target_goal["target_amount"]) * 100 if target_goal["target_amount"] > 0 else 0
                    ai_response = (f"Пополнил цель «{target_goal['name']}» на {amount:,.0f}₽. Прогресс: {progress:.0f}%."
                                   if language == "ru" else f"Added {amount:,.0f} to '{target_goal['name']}'. Progress: {progress:.0f}%.")
                else:
                    ai_response = result.get("error") or "Ошибка"
                fallback_handled = True

        # ─── 5. УДАЛЕНИЕ ЦЕЛИ ───
        if not fallback_handled and any(w in msg_low for w in ['удали цель', 'убери цель', 'delete goal', 'remove goal']):
            target_goal = None
            for g in goals:
                if g["name"].lower() in msg_low:
                    target_goal = g
                    break
            if target_goal:
                result = await agent.execute_function("delete_savings_goal", {"goal_id": str(target_goal["id"])})
                if result.get("success"):
                    ai_response = f"Удалил цель «{target_goal['name']}»." if language == "ru" else f"Deleted goal '{target_goal['name']}'."
                else:
                    ai_response = result.get("error") or "Ошибка"
                fallback_handled = True
            elif goals:
                goals_list = ", ".join([f"«{g['name']}»" for g in goals[:5]])
                ai_response = f"Какую цель удалить? У тебя есть: {goals_list}" if language == "ru" else f"Which goal? You have: {goals_list}"
                fallback_handled = True

        # ─── 6. УДАЛЕНИЕ ТРАНЗАКЦИИ ───
        if not fallback_handled and any(w in msg_low for w in ['удали трат', 'удали расход', 'удали доход', 'удали транзакц',
                                                                'delete transaction', 'remove transaction', 'delete expense']):
            # Пытаемся найти по описанию
            target_tx = None
            for t in transactions[:15]:
                if t["description"] and t["description"].lower() in msg_low:
                    target_tx = t
                    break
            if any(w in msg_low for w in ['последн', 'last']):
                if transactions:
                    target_tx = transactions[0]
            if target_tx:
                result = await agent.execute_function("delete_transaction", {"transaction_id": str(target_tx["id"])})
                if result.get("success"):
                    ai_response = f"Удалил транзакцию: {target_tx['description']} ({float(target_tx['amount']):,.0f}₽)." if language == "ru" else f"Deleted: {target_tx['description']} ({float(target_tx['amount']):,.0f})."
                else:
                    ai_response = result.get("error") or "Ошибка"
                fallback_handled = True

        # ─── 7. АНАЛИТИКА / БАЛАНС ───
        if not fallback_handled and any(w in msg_low for w in ['баланс', 'сколько', 'сколько потратил', 'сколько заработал', 'итог', 'статистик',
                                                                'balance', 'how much', 'summary', 'statistics', 'total']):
            if language == "ru":
                ai_response = f"Баланс: {balance:,.0f}₽\nДоходы: {total_income:,.0f}₽\nРасходы: {total_expenses:,.0f}₽\nЦелей: {len(goals)}, транзакций: {len(transactions)}."
            else:
                ai_response = f"Balance: {balance:,.0f}\nIncome: {total_income:,.0f}\nExpenses: {total_expenses:,.0f}\nGoals: {len(goals)}, transactions: {len(transactions)}."
            fallback_handled = True

        # ─── 8. СПИСОК ЦЕЛЕЙ ───
        if not fallback_handled and any(w in msg_low for w in ['мои цели', 'покажи цели', 'список целей', 'my goals', 'show goals', 'list goals']):
            if goals:
                lines = []
                for g in goals:
                    progress = float(g["current_amount"]) / float(g["target_amount"]) * 100 if g["target_amount"] > 0 else 0
                    lines.append(f"• {g['name']}: {float(g['current_amount']):,.0f} / {float(g['target_amount']):,.0f}₽ ({progress:.0f}%)")
                ai_response = "Твои цели:\n" + "\n".join(lines) if language == "ru" else "Your goals:\n" + "\n".join(lines)
            else:
                ai_response = "У тебя пока нет целей. Напиши, например: «Создай цель Айфон на 150к»" if language == "ru" else "No goals yet. Try: 'Create goal iPhone for 150k'"
            fallback_handled = True

        # ─── 9. РАСЧЁТЫ И ФИНАНСОВЫЕ ВОПРОСЫ ───
        if not fallback_handled and any(w in msg_low for w in ['расчита', 'рассчита', 'посчитай', 'сколько откладыва',
                                                                'сколько нужно', 'как накопить', 'как копить',
                                                                'через', 'за месяц', 'за год', 'в месяц',
                                                                'calculate', 'how much to save', 'how long']):
            # Пытаемся извлечь цель и сроки из сообщения
            target_amount = _parse_amount(msg)
            
            # Извлекаем зарплату / доход
            salary = None
            salary_match = _re.search(r'(?:зп|зарплат[аеу]?|доход|income|salary|earn)\s*(\d[\d\s.,кktысяч]*)', msg_low)
            if salary_match:
                salary = _parse_amount(salary_match.group(1))
            
            # Извлекаем срок в месяцах
            months = None
            months_match = _re.search(r'(\d+)\s*(?:месяц|мес|month)', msg_low)
            if months_match:
                months = int(months_match.group(1))
            years_match = _re.search(r'(\d+)\s*(?:год|лет|year)', msg_low)
            if years_match:
                months = int(years_match.group(1)) * 12
            weeks_match = _re.search(r'(\d+)\s*(?:недел|week)', msg_low)
            if weeks_match:
                months = max(1, int(weeks_match.group(1)) // 4)

            if target_amount and months:
                monthly_save = target_amount / months
                if salary:
                    percent_of_salary = (monthly_save / salary) * 100
                    remaining = salary - monthly_save
                    ai_response = (
                        f"Чтобы накопить {target_amount:,.0f}₽ за {months} мес.:\n\n"
                        f"💰 Откладывать: {monthly_save:,.0f}₽/мес\n"
                        f"📊 Это {percent_of_salary:.1f}% от зарплаты ({salary:,.0f}₽)\n"
                        f"💳 Останется на жизнь: {remaining:,.0f}₽/мес\n\n"
                    )
                    if percent_of_salary > 50:
                        ai_response += "⚠️ Это больше половины зарплаты — будет тяжело. Попробуй увеличить срок."
                    elif percent_of_salary > 30:
                        ai_response += "Реально, но придётся экономить. Попробуй сократить необязательные расходы."
                    else:
                        ai_response += "Вполне реально! Рекомендую настроить автоперевод на накопительный счёт."
                else:
                    ai_response = (
                        f"Чтобы накопить {target_amount:,.0f}₽ за {months} мес.:\n\n"
                        f"💰 Нужно откладывать: {monthly_save:,.0f}₽ в месяц\n"
                        f"📅 Это ~{monthly_save / 30:,.0f}₽ в день\n\n"
                        f"Напиши свою зарплату — рассчитаю подробнее."
                    )
                fallback_handled = True
            elif target_amount and salary:
                # Знаем сумму и зп, но не срок — считаем рекомендуемый срок
                save_rate = salary * 0.2  # 20% от зарплаты
                needed_months = int(target_amount / save_rate) + 1
                ai_response = (
                    f"При зарплате {salary:,.0f}₽ и откладывании 20% ({save_rate:,.0f}₽/мес):\n\n"
                    f"📅 Накопишь {target_amount:,.0f}₽ за ~{needed_months} мес.\n"
                    f"💡 Если откладывать 30% ({salary * 0.3:,.0f}₽/мес) — за ~{int(target_amount / (salary * 0.3)) + 1} мес.\n\n"
                    f"Хочешь создать цель? Напиши: «Создай цель на {target_amount:,.0f}»"
                )
                fallback_handled = True
            elif target_amount:
                ai_response = (
                    f"Хочешь накопить {target_amount:,.0f}₽? Напиши за сколько месяцев или свою зарплату — рассчитаю план.\n"
                    f"Например: «Рассчитай зп 80к за 4 месяца сумма {target_amount:,.0f}»"
                )
                fallback_handled = True

        # ─── 10. СОВЕТЫ ПО ФИНАНСАМ ───
        if not fallback_handled and any(w in msg_low for w in ['совет', 'подскаж', 'рекоменд', 'как эконом', 'как сэконом',
                                                                'как сберечь', 'как меньше тратить', 'лайфхак',
                                                                'advice', 'recommend', 'tips', 'how to save']):
            tips = [
                f"📊 Твой баланс: {balance:,.0f}₽ (доходы {total_income:,.0f}₽, расходы {total_expenses:,.0f}₽).\n\nСоветы:\n"
                "1. Правило 50/30/20: 50% — необходимое, 30% — желания, 20% — накопления\n"
                "2. Записывай ВСЕ траты — даже кофе и мелочи\n"
                "3. Откладывай сразу после зарплаты, а не «что останется»\n"
                "4. Поставь цель — с конкретной целью копить легче",
                
                f"💡 Анализ: расходы {total_expenses:,.0f}₽ из доходов {total_income:,.0f}₽.\n\n"
                + ("✅ Ты тратишь меньше, чем зарабатываешь — отлично!\n" if balance > 0 else "⚠️ Расходы превышают доходы!\n")
                + "Советы:\n"
                "1. Заведи «подушку безопасности» — 3-6 зарплат\n"
                "2. Перед покупкой дороже 1000₽ подожди 24 часа\n"
                "3. Готовь дома — экономия 30-50% на еде\n"
                "4. Отпишись от ненужных подписок",
            ]
            ai_response = random.choice(tips)
            fallback_handled = True

        # ─── 11. ОБЩИЕ ВОПРОСЫ И РАЗГОВОР ───
        if not fallback_handled:
            if language == "ru":
                greetings_kw = ['привет', 'здравствуй', 'хай', 'hello', 'hi', 'добрый', 'здарова', 'прив']
                if any(w in msg_low for w in greetings_kw):
                    ai_response = random.choice([
                        f"Привет, {context['name']}! Чем помочь? Могу записать траты, посчитать бюджет, создать цель или дать финансовый совет.",
                        f"Привет! Баланс: {balance:,.0f}₽. Что хочешь сделать — записать расход, создать цель, рассчитать бюджет?",
                        f"Здравствуй! Готов помочь с финансами. Спроси что угодно или дай команду.",
                    ])
                elif any(w in msg_low for w in ['как дела', 'как ты', 'как жизнь', 'how are you', 'what\'s up']):
                    ai_response = random.choice([
                        f"Отлично, работаю! У тебя баланс {balance:,.0f}₽, {len(goals)} целей. Чем помочь?",
                        f"Всё хорошо! Слежу за твоими финансами. Баланс {balance:,.0f}₽. Что хочешь узнать?",
                    ])
                elif any(w in msg_low for w in ['что умеешь', 'что можешь', 'помощь', 'help', 'что ты', 'функции']):
                    ai_response = ("Я умею многое! Вот что могу:\n\n"
                                   "💰 **Транзакции:**\n"
                                   "• «Потратил 500 на кофе» — запишу расход\n"
                                   "• «Зарплата 80000» — запишу доход\n\n"
                                   "🎯 **Цели:**\n"
                                   "• «Создай цель Айфон на 150к» — создам цель\n"
                                   "• «Мои цели» — покажу прогресс\n\n"
                                   "📊 **Аналитика:**\n"
                                   "• «Баланс» — покажу финансы\n"
                                   "• «Рассчитай зп 80к за 4 месяца сумма 150к» — составлю план\n\n"
                                   "💡 **Советы:**\n"
                                   "• «Дай совет» — финансовые рекомендации\n"
                                   "• «Как экономить?» — лайфхаки по экономии")
                elif any(w in msg_low for w in ['бюджет', 'планирование', 'budget', 'план']):
                    ai_response = f"📊 Твои финансы:\n\nДоходы: {total_income:,.0f}₽\nРасходы: {total_expenses:,.0f}₽\nБаланс: {balance:,.0f}₽\n\n"
                    if balance > 0:
                        save_suggest = balance * 0.3
                        ai_response += (f"💡 Рекомендация: откладывай ~{save_suggest:,.0f}₽/мес (30% от остатка).\n"
                                        "Правило 50/30/20: необходимое/желания/накопления.\n\n"
                                        "Хочешь рассчитать план накоплений? Напиши сумму и срок.")
                    else:
                        ai_response += ("⚠️ Расходы превышают доходы. Рекомендую:\n"
                                        "1. Записать все траты за неделю\n"
                                        "2. Найти, где можно сократить\n"
                                        "3. Поставить лимит на категории")
                elif any(w in msg_low for w in ['спасибо', 'благодар', 'thanks', 'thank you']):
                    ai_response = random.choice([
                        "Пожалуйста! Обращайся, если что — всегда помогу с финансами.",
                        "Не за что! Если нужна помощь — пиши.",
                    ])
                elif any(w in msg_low for w in ['пока', 'до свидания', 'bye', 'goodbye']):
                    ai_response = random.choice([
                        "Пока! Удачи с финансами! 💰",
                        "До встречи! Не забывай записывать расходы.",
                    ])
                else:
                    # Умный fallback — пытаемся дать полезный ответ вместо "не понял"
                    # Если есть числа — возможно это финансовый вопрос
                    has_numbers = bool(_re.search(r'\d', msg))
                    if has_numbers:
                        amount = _parse_amount(msg)
                        if amount:
                            ai_response = (
                                f"Ты упомянул сумму {amount:,.0f}₽. Что с ней сделать?\n\n"
                                f"• «Потратил {amount:,.0f} на ...» — запишу расход\n"
                                f"• «Доход {amount:,.0f}» — запишу доход\n"
                                f"• «Создай цель на {amount:,.0f}» — создам цель\n"
                                f"• «Рассчитай за 6 месяцев сумма {amount:,.0f}» — составлю план"
                            )
                        else:
                            ai_response = (
                                f"Чем помочь? Вот что я могу:\n"
                                f"• Записать расход/доход\n"
                                f"• Создать цель накопления\n"
                                f"• Рассчитать план накоплений\n"
                                f"• Показать баланс и статистику\n"
                                f"• Дать финансовый совет\n\n"
                                f"Просто опиши, что тебе нужно!"
                            )
                    else:
                        ai_response = (
                            f"Я — твой финансовый помощник! Вот что умею:\n\n"
                            f"💰 Записать расходы и доходы\n"
                            f"🎯 Создавать цели накоплений\n"
                            f"📊 Рассчитывать бюджет и планы\n"
                            f"💡 Давать финансовые советы\n\n"
                            f"Попробуй: «Потратил 500 на кофе», «Создай цель Отпуск на 100к», «Рассчитай зп 80к за 4 месяца 150к», или «Дай совет»."
                        )
            else:
                greetings_kw = ['hello', 'hi', 'hey', 'good morning', 'good evening']
                if any(w in msg_low for w in greetings_kw):
                    ai_response = f"Hi, {context['name']}! Balance: {balance:,.0f}. What can I help with?"
                elif any(w in msg_low for w in ['how are you', 'what\'s up']):
                    ai_response = f"Doing great! Your balance: {balance:,.0f}. How can I help?"
                elif any(w in msg_low for w in ['what can you', 'help', 'what do you']):
                    ai_response = ("I can help with:\n"
                                   "• Record expenses/income\n"
                                   "• Create savings goals\n"
                                   "• Calculate budgets and savings plans\n"
                                   "• Give financial advice\n\n"
                                   "Try: 'Spent 500 on coffee', 'Create goal Vacation 5000', or 'Budget advice'")
                elif any(w in msg_low for w in ['budget', 'planning']):
                    ai_response = f"Income {total_income:,.0f}, expenses {total_expenses:,.0f}, balance {balance:,.0f}. " + (
                        "Try 50/30/20 or save 10% from each paycheck." if balance > 0
                        else "Spending exceeds income — track every expense for a week.")
                elif any(w in msg_low for w in ['thanks', 'thank']):
                    ai_response = "You're welcome! Let me know if you need anything else."
                else:
                    ai_response = (
                        f"I'm your finance assistant! I can:\n"
                        f"• Track expenses & income\n"
                        f"• Create savings goals\n"
                        f"• Calculate budget plans\n"
                        f"• Give financial tips\n\n"
                        f"Try: 'Spent 500 on coffee', 'Create goal 5000', or 'Give advice'."
                    )
    
    # Save to database
    message_id = uuid.uuid4()
    timestamp = datetime.now(timezone.utc)
    
    async with pool.acquire() as conn:
        await conn.execute(
            """INSERT INTO ai_messages (id, user_id, user_message, ai_response, timestamp)
               VALUES ($1, $2, $3, $4, $5)""",
            message_id, user_id, request.message, ai_response, timestamp
        )
    
    return AIMessageResponse(
        id=str(message_id),
        user_message=request.message,
        ai_response=ai_response,
        timestamp=timestamp.isoformat()
    )

@api_router.get("/ai-assistant/history", response_model=List[AIMessageResponse])
async def get_ai_history(limit: int = 20, user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    
    async with pool.acquire() as conn:
        messages = await conn.fetch(
            "SELECT id, user_message, ai_response, timestamp FROM ai_messages WHERE user_id = $1 ORDER BY timestamp DESC LIMIT $2",
            user_id, limit
        )
    
    return [AIMessageResponse(
        id=str(m["id"]),
        user_message=m["user_message"],
        ai_response=m["ai_response"],
        timestamp=m["timestamp"].isoformat() if m["timestamp"] else datetime.now(timezone.utc).isoformat()
    ) for m in reversed(messages)]

# ===== RECEIPTS ROUTES =====
def _pdf_base64_to_png_base64(pdf_base64: str) -> str:
    """Конвертировать PDF (base64) в PNG первой страницы (base64)."""
    try:
        import fitz  # PyMuPDF
        raw = base64.b64decode(pdf_base64.replace("\n", "").replace("\r", ""))
        doc = fitz.open(stream=raw, filetype="pdf")
        if doc.page_count == 0:
            doc.close()
            raise ValueError("PDF не содержит страниц")
        page = doc.load_page(0)
        mat = fitz.Matrix(2, 2)  # scale 2x для чёткости
        pix = page.get_pixmap(matrix=mat, alpha=False)
        png_bytes = pix.tobytes(output="png")
        doc.close()
        return base64.b64encode(png_bytes).decode("ascii")
    except Exception as e:
        logger.warning("PDF to image conversion failed: %s", e)
        raise ValueError(f"Не удалось обработать PDF: {e}") from e

async def _background_analyze_receipt(receipt_id: uuid.UUID, user_id: uuid.UUID, image_base64: str):
    """Распознавание чека в фоне — EasyOCR (основной) → Tesseract → OCR.space → OpenAI (fallback)."""
    parsed_data = {}

    # ── 1. EasyOCR — основной метод (бесплатно, локально, русский язык) ──
    try:
        from integrations.easyocr_integration import is_available as easyocr_ok, ocr_receipt_base64 as easyocr_recognize
        if easyocr_ok():
            logger.info("Trying EasyOCR for receipt %s", receipt_id)
            easyocr_result = await asyncio.get_event_loop().run_in_executor(
                None, easyocr_recognize, image_base64
            )
            if isinstance(easyocr_result, dict) and easyocr_result.get("amount") and "error" not in easyocr_result:
                parsed_data = easyocr_result
                logger.info("EasyOCR success for receipt %s: amount=%s", receipt_id, easyocr_result.get("amount"))
            else:
                logger.info("EasyOCR incomplete for receipt %s: %s", receipt_id, easyocr_result.get("error", "no amount"))
    except Exception as e:
        logger.warning("EasyOCR import/exec error: %s", e)

    # ── 2. Локальный Tesseract (если EasyOCR не дал результата) ──
    if not parsed_data or "error" in parsed_data:
        try:
            from integrations.local_ocr import is_available as tesseract_ok, ocr_receipt_base64
            if tesseract_ok():
                logger.info("Trying local Tesseract OCR for receipt %s", receipt_id)
                local_result = await asyncio.get_event_loop().run_in_executor(
                    None, ocr_receipt_base64, image_base64
                )
                if isinstance(local_result, dict) and local_result.get("amount") and "error" not in local_result:
                    parsed_data = local_result
                    parsed_data["ocr_method"] = "tesseract"
                    logger.info("Tesseract OCR success for receipt %s: amount=%s", receipt_id, local_result.get("amount"))
                else:
                    logger.info("Tesseract OCR incomplete for receipt %s", receipt_id)
        except Exception as e:
            logger.warning("Local OCR import/exec error: %s", e)

    # ── 3. OCR.space — облачный сервис (если настроен API ключ) ──
    if not parsed_data or "error" in parsed_data:
        try:
            from integrations.ocr_space import is_available as ocr_space_ok, ocr_receipt_base64 as ocr_space_recognize
            if ocr_space_ok():
                logger.info("Trying OCR.space for receipt %s", receipt_id)
                cloud_result = await ocr_space_recognize(image_base64)
                if isinstance(cloud_result, dict) and cloud_result.get("amount") and "error" not in cloud_result:
                    parsed_data = cloud_result
                    logger.info("OCR.space success for receipt %s: amount=%s", receipt_id, cloud_result.get("amount"))
        except Exception as e:
            logger.warning("OCR.space error: %s", e)

    # ── 4. OpenAI Vision (последний fallback) ──
    if not parsed_data or "error" in parsed_data:
        try:
            from integrations.openai_integration import get_openai_assistant
            assistant = get_openai_assistant()
            if assistant:
                try:
                    openai_result = await asyncio.wait_for(
                        assistant.analyze_receipt(image_base64),
                        timeout=25.0
                    )
                except asyncio.TimeoutError:
                    logger.warning("Receipt OCR (OpenAI) timed out after 25s: %s", receipt_id)
                    openai_result = {"error": "Timeout", "message": "OpenAI не ответил. Чек сохранён."}
                if isinstance(openai_result, dict) and "error" not in openai_result:
                    parsed_data = openai_result
                    parsed_data["ocr_method"] = "openai"
                    logger.info("OpenAI OCR success for receipt %s", receipt_id)
                elif not parsed_data or "amount" not in parsed_data:
                    parsed_data = openai_result if isinstance(openai_result, dict) else parsed_data
            else:
                if not parsed_data:
                    parsed_data = {"error": "OCR unavailable", "message": "EasyOCR не найден. Установите: pip install easyocr"}
        except Exception as e:
            logger.warning("OpenAI OCR error: %s", e, exc_info=True)
            if not parsed_data:
                parsed_data = {"error": str(e)[:200], "message": "Чек сохранён, распознавание не удалось."}

    if not isinstance(parsed_data, dict):
        parsed_data = {"error": "OCR failed", "message": "Чек сохранён, но не распознан."}
    amount_val = parsed_data.get("amount")
    if amount_val is not None:
        try:
            amount_val = float(amount_val)
        except (TypeError, ValueError):
            amount_val = None
    receipt_date_str = parsed_data.get("date") or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if isinstance(receipt_date_str, str) and len(receipt_date_str) >= 10:
        try:
            receipt_date = datetime.strptime(receipt_date_str[:10], "%Y-%m-%d").date()
        except ValueError:
            receipt_date = datetime.now(timezone.utc).date()
    else:
        receipt_date = datetime.now(timezone.utc).date()
    pool = await get_db_pool()
    async with pool.acquire() as conn:
        await conn.execute(
            """UPDATE receipts SET parsed_data = $1, amount = $2, merchant = $3, date = $4
               WHERE id = $5 AND user_id = $6""",
            json.dumps(parsed_data), amount_val, parsed_data.get("merchant"), receipt_date, receipt_id, user_id
        )

        # ── Автоматически создаём транзакцию (расход) из распознанного чека ──
        if amount_val and amount_val > 0 and "error" not in parsed_data:
            try:
                merchant = parsed_data.get("merchant", "")
                items = parsed_data.get("items", [])
                # Формируем описание
                if merchant and items:
                    desc = f"{merchant}: {', '.join(items[:3])}"
                elif merchant:
                    desc = merchant
                elif items:
                    desc = ', '.join(items[:3])
                else:
                    desc = "Покупка по чеку"
                desc = desc[:200]

                # Ищем категорию "Покупки" или первую расходную категорию
                category_id = None
                categories = await conn.fetch(
                    "SELECT id, name FROM categories WHERE user_id = $1 AND type = 'expense'", user_id
                )
                # Пытаемся найти подходящую категорию по ключевым словам
                merchant_low = (merchant or "").lower()
                category_map = {
                    'продукт': ['продукт', 'магазин', 'супермаркет', 'пятёрочка', 'пятерочка', 'магнит', 'перекрёсток', 'перекресток', 'ашан', 'лента', 'дикси', 'вкусвилл', 'metro', 'spar'],
                    'кафе': ['кафе', 'ресторан', 'фастфуд', 'бургер', 'пицц', 'суши', 'кофе', 'coffee', 'mcdonald', 'kfc', 'burger'],
                    'транспорт': ['транспорт', 'такси', 'метро', 'бензин', 'азс', 'топливо', 'uber', 'яндекс.такси', 'bolt'],
                    'здоровь': ['аптека', 'здоровь', 'медицин', 'клиника', 'pharmacy'],
                    'одежд': ['одежд', 'обувь', 'zara', 'h&m', 'uniqlo', 'магазин одежды'],
                }
                for cat in categories:
                    cat_name_low = cat["name"].lower()
                    for key, keywords in category_map.items():
                        if any(kw in cat_name_low for kw in [key]):
                            if any(kw in merchant_low or kw in desc.lower() for kw in keywords):
                                category_id = cat["id"]
                                break
                    if category_id:
                        break

                # Если не нашли — берём первую расходную категорию
                if not category_id and categories:
                    category_id = categories[0]["id"]

                tx_id = uuid.uuid4()
                await conn.execute(
                    """INSERT INTO transactions (id, user_id, type, amount, description, category_id, date)
                       VALUES ($1, $2, 'expense', $3, $4, $5, $6)""",
                    tx_id, user_id, amount_val, desc, category_id, receipt_date
                )
                logger.info("Auto-created expense transaction %s from receipt %s: %s (%.2f)",
                            tx_id, receipt_id, desc, amount_val)

                # Обновляем parsed_data с ID транзакции
                parsed_data["transaction_id"] = str(tx_id)
                await conn.execute(
                    "UPDATE receipts SET parsed_data = $1 WHERE id = $2 AND user_id = $3",
                    json.dumps(parsed_data), receipt_id, user_id
                )
            except Exception as e:
                logger.warning("Failed to auto-create transaction from receipt %s: %s", receipt_id, e)

@api_router.post("/receipts", response_model=ReceiptResponse)
async def upload_receipt(receipt: ReceiptUpload, user: dict = Depends(get_current_user)):
    language = user.get("language", "ru")
    
    try:
        if not receipt.image_base64 or len((receipt.image_base64 or "").strip()) < 50:
            raise HTTPException(
                status_code=400,
                detail="Изображение пустое или слишком маленькое. Выберите фото или PDF чека." if language == "ru"
                else "Image is empty or too small. Select a receipt photo or PDF."
            )
        
        pool = await get_db_pool()
        user_id = uuid.UUID(user["id"])
        subscription_plan = (user.get("subscription_plan") or "basic").lower()
        role = (user.get("role") or "").lower()
        can_upload_receipts = subscription_plan in ("standard", "premium") or role == "premium"
        if not can_upload_receipts:
            raise HTTPException(
                status_code=403,
                detail="Загрузка чеков доступна только в планах Standard и Premium." if language == "ru"
                else "Receipt upload is available only in Standard and Premium plans."
            )
        
        receipt_id = uuid.uuid4()
        created_at = datetime.now(timezone.utc)
        raw_base64 = (receipt.image_base64 or "").strip().replace("\n", "").replace("\r", "")
        
        # Если прислали PDF — конвертируем первую страницу в PNG на сервере
        if getattr(receipt, "is_pdf", False) or (getattr(receipt, "filename", "") or "").lower().endswith(".pdf"):
            try:
                raw_base64 = _pdf_base64_to_png_base64(raw_base64)
            except ValueError as e:
                raise HTTPException(
                    status_code=400,
                    detail=str(e) if language == "ru" else ("Failed to process PDF: " + str(e))
                )
        
        mime = "image/png"
        full_image_url = f"data:{mime};base64,{raw_base64}"
        
        # Сохраняем чек сразу — распознавание пойдёт в фоне
        initial_parsed = {"status": "processing", "message": "Распознавание..." if language == "ru" else "Recognizing..."}
        
        async with pool.acquire() as conn:
            await conn.execute(
                """INSERT INTO receipts (id, user_id, image_url, parsed_data, category_id, amount, merchant, date, created_at)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)""",
                receipt_id, user_id, full_image_url,
                json.dumps(initial_parsed), None, None, None,
                created_at.date(), created_at
            )
        
        # Запускаем распознавание в фоне (передаём уже конвертированный PNG base64)
        asyncio.create_task(_background_analyze_receipt(receipt_id, user_id, raw_base64))
        
        return ReceiptResponse(
            id=str(receipt_id),
            user_id=str(user_id),
            image_url=full_image_url,
            parsed_data=initial_parsed,
            category_id=None,
            amount=None,
            merchant=None,
            date=created_at.date().isoformat(),
            created_at=created_at.isoformat()
        )
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        logger.exception(f"Upload receipt failed: {e}")
        msg = str(e)[:300] if str(e) else "Unknown error"
        raise HTTPException(
            status_code=500,
            detail=("Ошибка при загрузке чека: " + msg) if language == "ru" else ("Receipt upload error: " + msg)
        )

@api_router.get("/receipts", response_model=List[ReceiptResponse])
async def get_receipts(limit: int = 30, offset: int = 0, user: dict = Depends(get_current_user)):
    """Получить чеки с пагинацией (оптимизировано)"""
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    
    # Ограничиваем максимальный лимит для защиты от перегрузки
    limit = min(limit, 50)
    
    async with pool.acquire() as conn:
        receipts = await conn.fetch(
            "SELECT id, user_id, image_url, parsed_data, category_id, amount, merchant, date, created_at FROM receipts WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3",
            user_id, limit, offset
        )
    
    result = []
    for r in receipts:
        parsed_data = r["parsed_data"] if isinstance(r["parsed_data"], dict) else json.loads(r["parsed_data"]) if r["parsed_data"] else {}
        result.append(ReceiptResponse(
            id=str(r["id"]),
            user_id=str(r["user_id"]),
            image_url=r["image_url"],
            parsed_data=parsed_data,
            category_id=str(r["category_id"]) if r["category_id"] else None,
            amount=float(r["amount"]) if r["amount"] else None,
            merchant=r["merchant"],
            date=r["date"].isoformat() if hasattr(r["date"], 'isoformat') else str(r["date"]),
            created_at=r["created_at"].isoformat() if r["created_at"] else datetime.now(timezone.utc).isoformat()
        ))
    return result

@api_router.delete("/receipts/{receipt_id}")
async def delete_receipt(receipt_id: str, user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    r_id = uuid.UUID(receipt_id)
    
    async with pool.acquire() as conn:
        result = await conn.execute(
            "DELETE FROM receipts WHERE id = $1 AND user_id = $2",
            r_id, user_id
        )
    
    if result == "DELETE 0":
        raise HTTPException(status_code=404, detail="Receipt not found")
    return {"success": True}

# ===== PAYMENTS (ЮKassa) ROUTES =====
YOOKASSA_SHOP_ID = os.environ.get("YOOKASSA_SHOP_ID", "").strip()
YOOKASSA_SECRET_KEY = os.environ.get("YOOKASSA_SECRET_KEY", "").strip()
YOOKASSA_API = "https://api.yookassa.ru/v3/payments"

def _yookassa_auth():
    import base64 as b64
    raw = f"{YOOKASSA_SHOP_ID}:{YOOKASSA_SECRET_KEY}"
    return b64.b64encode(raw.encode()).decode()

@api_router.post("/payments/create", response_model=PaymentCreateResponse)
async def create_payment(req: PaymentCreateRequest, user: dict = Depends(get_current_user)):
    """Создать платёж ЮKassa и вернуть ссылку на оплату (редирект на кассу)."""
    if req.plan_id not in ("standard", "premium"):
        raise HTTPException(status_code=400, detail="plan_id must be standard or premium")
    if not YOOKASSA_SHOP_ID or not YOOKASSA_SECRET_KEY:
        raise HTTPException(
            status_code=503,
            detail="ЮKassa не настроена. Укажите YOOKASSA_SHOP_ID и YOOKASSA_SECRET_KEY в .env"
        )
    plan_prices = {"standard": "299.00", "premium": "599.00"}
    amount = plan_prices.get(req.plan_id, "299.00")
    base_url = os.environ.get("FRONTEND_URL", "http://localhost:3000").rstrip("/")
    success_url = req.success_url or f"{base_url}/pricing/success?plan={req.plan_id}"
    cancel_url = req.cancel_url or f"{base_url}/pricing"
    idempotence_key = str(uuid.uuid4())
    payload = {
        "amount": {"value": amount, "currency": "RUB"},
        "description": f"Подписка {req.plan_id} — Мои финансы",
        "confirmation": {"type": "redirect", "return_url": success_url},
        "capture": True,
        "metadata": {"user_id": user["id"], "plan_id": req.plan_id},
    }
    headers = {
        "Idempotence-Key": idempotence_key,
        "Content-Type": "application/json",
        "Authorization": f"Basic {_yookassa_auth()}",
    }
    async with __import__("httpx").AsyncClient(timeout=15.0) as client:
        resp = await client.post(YOOKASSA_API, json=payload, headers=headers)
    if resp.status_code >= 400:
        logger.warning(f"YooKassa create payment error: {resp.status_code} {resp.text}")
        raise HTTPException(status_code=502, detail="Ошибка создания платежа ЮKassa")
    data = resp.json()
    confirmation_url = (data.get("confirmation") or {}).get("confirmation_url")
    if not confirmation_url:
        raise HTTPException(status_code=502, detail="ЮKassa не вернула ссылку на оплату")
    payment_id_yookassa = data.get("id", "")
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    pay_id = uuid.uuid4()
    try:
        async with pool.acquire() as conn:
            await conn.execute(
                """INSERT INTO payments (id, user_id, plan_id, yookassa_payment_id, amount_rub, status)
                   VALUES ($1, $2, $3, $4, $5, 'pending')""",
                pay_id, user_id, req.plan_id, payment_id_yookassa, float(amount)
            )
    except asyncpg.exceptions.UndefinedTableError:
        logger.warning("Table payments not found; run migration add_payments_yookassa.sql")
    return PaymentCreateResponse(confirmation_url=confirmation_url, payment_id=str(pay_id))

@api_router.get("/payments/confirm-return")
async def confirm_payment_return(plan: str, user: dict = Depends(get_current_user)):
    """После возврата с ЮKassa: проверить статус платежа и при успехе обновить план пользователя."""
    if plan not in ("standard", "premium"):
        raise HTTPException(status_code=400, detail="Invalid plan")
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    try:
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                """SELECT id, yookassa_payment_id FROM payments
                   WHERE user_id = $1 AND plan_id = $2 AND status = 'pending'
                   ORDER BY created_at DESC LIMIT 1""",
                user_id, plan
            )
        if not row or not row["yookassa_payment_id"]:
            return {"success": False, "message": "Платёж не найден"}
        yookassa_id = row["yookassa_payment_id"]
        async with __import__("httpx").AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"{YOOKASSA_API}/{yookassa_id}",
                headers={"Authorization": f"Basic {_yookassa_auth()}"},
            )
        if r.status_code != 200:
            return {"success": False, "message": "Не удалось проверить платёж"}
        pay_data = r.json()
        if pay_data.get("status") != "succeeded":
            return {"success": False, "message": "Платёж ещё не проведён", "status": pay_data.get("status")}
        async with pool.acquire() as conn:
            await conn.execute(
                "UPDATE payments SET status = 'succeeded' WHERE id = $1", row["id"]
            )
            await conn.execute(
                "UPDATE users SET subscription_plan = $1, updated_at = $2 WHERE id = $3",
                plan, datetime.now(timezone.utc), user_id
            )
        return {"success": True, "plan": plan}
    except Exception as e:
        logger.exception(f"confirm_payment_return: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# ===== PUSH NOTIFICATIONS HELPER =====
def _send_web_push_sync(subscription_info: dict, payload: str, vapid_private_key: str, vapid_claims: dict):
    """Синхронная отправка одного push (вызывается в executor)."""
    try:
        from pywebpush import webpush
        webpush(
            subscription_info=subscription_info,
            data=payload,
            vapid_private_key=vapid_private_key,
            vapid_claims=vapid_claims,
        )
    except Exception as e:
        logger.warning("Web push send failed: %s", e)

async def send_push_to_user(user_id: uuid.UUID, message: str, title: str = "Мои финансы"):
    """Отправить push-уведомление на все подписки пользователя (не блокирует ответ)."""
    vapid_private = os.environ.get("VAPID_PRIVATE_KEY")
    if not vapid_private:
        return
    pool = await get_db_pool()
    try:
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1",
                user_id
            )
    except Exception as e:
        logger.warning("Failed to fetch push subscriptions: %s", e)
        return
    if not rows:
        return
    import json
    payload = json.dumps({"title": title, "body": message})
    vapid_claims = {"sub": "mailto:" + (os.environ.get("VAPID_EMAIL", "admin@example.com"))}
    loop = asyncio.get_event_loop()
    for row in rows:
        sub_info = {
            "endpoint": row["endpoint"],
            "keys": {"p256dh": row["p256dh"], "auth": row["auth"]}
        }
        try:
            await asyncio.to_thread(_send_web_push_sync, sub_info, payload, vapid_private, vapid_claims)
        except Exception as e:
            logger.warning("Push send failed for subscription: %s", e)

# ===== NOTIFICATIONS ROUTES =====
@api_router.get("/notifications", response_model=List[NotificationResponse])
async def get_notifications(user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    
    async with pool.acquire() as conn:
        notifications = await conn.fetch(
            "SELECT id, user_id, type, message, read, timestamp FROM notifications WHERE user_id = $1 ORDER BY timestamp DESC LIMIT 50",
            user_id
        )
    
    return [NotificationResponse(
        id=str(n["id"]),
        user_id=str(n["user_id"]),
        type=n["type"],
        message=n["message"],
        read=n["read"],
        timestamp=n["timestamp"].isoformat() if n["timestamp"] else datetime.now(timezone.utc).isoformat()
    ) for n in notifications]

@api_router.put("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str, user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    notif_id = uuid.UUID(notification_id)
    
    async with pool.acquire() as conn:
        await conn.execute(
            "UPDATE notifications SET read = TRUE WHERE id = $1 AND user_id = $2",
            notif_id, user_id
        )
    
    return {"success": True}

@api_router.put("/notifications/read-all")
async def mark_all_notifications_read(user: dict = Depends(get_current_user)):
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    
    async with pool.acquire() as conn:
        await conn.execute(
            "UPDATE notifications SET read = TRUE WHERE user_id = $1",
            user_id
        )
    
    return {"success": True}

@api_router.get("/notifications/vapid-public")
async def get_vapid_public(user: dict = Depends(get_current_user)):
    """Вернуть публичный VAPID ключ для подписки на push (нужен для PushManager.subscribe)."""
    public_key = os.environ.get("VAPID_PUBLIC_KEY")
    if not public_key:
        return {"vapid_public_key": None}
    return {"vapid_public_key": public_key}

@api_router.post("/notifications/push-subscribe")
async def push_subscribe(body: PushSubscribeRequest, user: dict = Depends(get_current_user)):
    """Сохранить подписку на push-уведомления (endpoint + keys от PushSubscription)."""
    p256dh = (body.keys or {}).get("p256dh") or ""
    auth = (body.keys or {}).get("auth") or ""
    if not body.endpoint or not p256dh or not auth:
        raise HTTPException(status_code=400, detail="endpoint and keys.p256dh, keys.auth required")
    try:
        pool = await get_db_pool()
        user_id = uuid.UUID(user["id"])
        async with pool.acquire() as conn:
            await conn.execute(
                """INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth)
                   VALUES ($1, $2, $3, $4, $5)
                   ON CONFLICT (user_id, endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth""",
                uuid.uuid4(), user_id, body.endpoint, p256dh, auth
            )
        return {"success": True}
    except Exception as e:
        if "push_subscriptions" in str(e).lower() or "does not exist" in str(e).lower():
            raise HTTPException(
                status_code=503,
                detail="Push notifications not configured. Apply migration add_push_subscriptions.sql"
            )
        raise

# ===== ANALYTICS ROUTES =====
@api_router.get("/analytics", response_model=AnalyticsResponse)
async def get_analytics(period: str = "month", user: dict = Depends(get_current_user)):
    """Аналитика для дашборда и страницы Аналитики. Доступна всем планам (графики на главном экране)."""
    pool = await get_db_pool()
    user_id = uuid.UUID(user["id"])
    
    # Calculate date range; "all" = все транзакции без ограничения по дате
    now = datetime.now(timezone.utc)
    if period == "week":
        start_date = now - timedelta(days=7)
    elif period == "year":
        start_date = now - timedelta(days=365)
    elif period == "all":
        start_date = None  # все время
    else:  # month
        start_date = now - timedelta(days=30)
    
    async with pool.acquire() as conn:
        if start_date is not None:
            transactions = await conn.fetch(
                "SELECT type, amount, category_id, date FROM transactions WHERE user_id = $1 AND date >= $2 ORDER BY date",
                user_id, start_date
            )
        else:
            transactions = await conn.fetch(
                "SELECT type, amount, category_id, date FROM transactions WHERE user_id = $1 ORDER BY date",
                user_id
            )
        
        # If no transactions (and not "all"), generate mock data for demo
        if not transactions and period != "all":
            categories = await conn.fetch(
                "SELECT id, type FROM categories WHERE user_id = $1",
                user_id
            )
            expense_cats = [c for c in categories if c["type"] == "expense"]
            income_cats = [c for c in categories if c["type"] == "income"]
            
            import random
            for i in range(30):
                trans_date = now - timedelta(days=random.randint(0, 29))
                if random.random() < 0.3 and income_cats:
                    cat = random.choice(income_cats)
                    amount = random.uniform(30000, 80000)
                    trans_type = "income"
                elif expense_cats:
                    cat = random.choice(expense_cats)
                    amount = random.uniform(100, 5000)
                    trans_type = "expense"
                else:
                    continue
                
                trans_id = uuid.uuid4()
                await conn.execute(
                    """INSERT INTO transactions (id, user_id, type, amount, category_id, description, date, created_at)
                       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)""",
                    trans_id, user_id, trans_type, round(amount, 2), cat["id"],
                    f"Demo transaction {i+1}", trans_date, trans_date
                )
            
            transactions = await conn.fetch(
                "SELECT type, amount, category_id, date FROM transactions WHERE user_id = $1 ORDER BY date",
                user_id
            )
    
    total_income = sum(float(t["amount"]) for t in transactions if t["type"] == "income")
    total_expenses = sum(float(t["amount"]) for t in transactions if t["type"] == "expense")
    
    # Expenses by category
    pool2 = await get_db_pool()
    async with pool2.acquire() as conn:
        categories = await conn.fetch(
            "SELECT id, name, color FROM categories WHERE user_id = $1",
            user_id
        )
    
    categories_dict = {str(c["id"]): c for c in categories}
    expenses_by_cat = {}
    for t in transactions:
        if t["type"] == "expense":
            cat_id = str(t.get("category_id", ""))
            cat = categories_dict.get(cat_id, {"name": "Другое", "color": "#6B7280"})
            if cat["name"] not in expenses_by_cat:
                expenses_by_cat[cat["name"]] = {"name": cat["name"], "value": 0, "color": cat.get("color", "#6B7280")}
            expenses_by_cat[cat["name"]]["value"] += float(t["amount"])
    
    # Monthly trends — последние 6 календарных месяцев (доходы и расходы по месяцам)
    monthly_trends = []
    for i in range(6):
        # i=0 — 5 месяцев назад, i=5 — текущий месяц
        n_months_ago = 5 - i
        d = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        for _ in range(n_months_ago):
            d = (d - timedelta(days=1)).replace(day=1)
        month_start = d
        if month_start.month == 12:
            next_start = month_start.replace(year=month_start.year + 1, month=1)
        else:
            next_start = month_start.replace(month=month_start.month + 1)
        month_end = next_start - timedelta(microseconds=1)
        month_trans = [t for t in transactions if month_start <= t["date"] <= month_end]
        income = sum(float(t["amount"]) for t in month_trans if t["type"] == "income")
        expenses = sum(float(t["amount"]) for t in month_trans if t["type"] == "expense")
        month_label = month_start.strftime("%b %y")
        monthly_trends.append({
            "month": month_label,
            "income": round(income, 2),
            "expenses": round(expenses, 2)
        })
    
    # Savings progress
    pool3 = await get_db_pool()
    async with pool3.acquire() as conn:
        goals = await conn.fetch(
            "SELECT target_amount, current_amount FROM savings_goals WHERE user_id = $1",
            user_id
        )
    
    total_target = sum(float(g["target_amount"]) for g in goals) if goals else 0
    total_saved = sum(float(g["current_amount"]) for g in goals) if goals else 0
    savings_progress = (total_saved / total_target * 100) if total_target > 0 else 0
    
    return AnalyticsResponse(
        total_income=round(total_income, 2),
        total_expenses=round(total_expenses, 2),
        balance=round(total_income - total_expenses, 2),
        expenses_by_category=list(expenses_by_cat.values()),
        income_vs_expenses=[
            {"name": "Доходы", "value": round(total_income, 2), "color": "#22C55E"},
            {"name": "Расходы", "value": round(total_expenses, 2), "color": "#EF4444"}
        ],
        monthly_trends=monthly_trends,
        savings_progress=round(savings_progress, 2)
    )

# ===== STRIPE ROUTES =====
@api_router.post("/payments/create-checkout")
async def create_checkout_session(user: dict = Depends(get_current_user)):
    try:
        import stripe
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="Stripe не установлен. Установите: pip install stripe" if user.get("language") == "ru" else "Stripe not installed. Install: pip install stripe"
        )
    stripe.api_key = os.environ.get("STRIPE_SECRET_KEY")
    
    try:
        session = stripe.checkout.Session.create(
            payment_method_types=["card"],
            line_items=[{
                "price_data": {
                    "currency": "rub",
                    "product_data": {
                        "name": "Premium подписка / Premium Subscription",
                        "description": "Полный доступ ко всем функциям / Full access to all features"
                    },
                    "unit_amount": 29900,  # 299 RUB
                },
                "quantity": 1,
            }],
            mode="payment",
            success_url=f"{os.environ.get('FRONTEND_URL', 'http://localhost:3000')}/dashboard?payment=success",
            cancel_url=f"{os.environ.get('FRONTEND_URL', 'http://localhost:3000')}/pricing?payment=cancelled",
            metadata={"user_id": user["id"]}
        )
        return {"checkout_url": session.url, "session_id": session.id}
    except Exception as e:
        logger.error(f"Stripe error: {e}")
        # Mock response for demo
        return {"checkout_url": None, "demo_mode": True, "message": "Stripe в демо-режиме. Для теста нажмите 'Активировать Premium'."}

@api_router.get("/")
async def api_root():
    return {"message": "Мои финансы API / My Finances API", "version": "1.0.0"}

# Include router and add middleware
app.include_router(api_router)

@app.get("/")
async def root():
    return {
        "message": "Мои финансы API / My Finances API",
        "version": "1.0.0",
        "docs": "/docs",
        "api": "/api"
    }

# CORS: при allow_credentials=True браузер не принимает origin "*" — нужны явные адреса
_default_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
_cors_origins = os.environ.get("CORS_ORIGINS", "").strip()
CORS_ORIGINS_LIST = [o.strip() for o in _cors_origins.split(",") if o.strip()] if _cors_origins else _default_origins

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=CORS_ORIGINS_LIST,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup_db():
    """Initialize database connection pool on startup (не падаем при недоступной БД — пул создастся при первом запросе)"""
    try:
        await get_db_pool()
        logger.info("✅ Database connection pool initialized successfully")
    except Exception as e:
        logger.warning(f"⚠️ Database not available at startup: {e}")
        logger.warning("Сервер запущен. БД будет подключена при первом запросе. Проверьте PostgreSQL и backend/.env")

@app.on_event("shutdown")
async def shutdown_db():
    """Close database connection pool on shutdown"""
    global db_pool
    if db_pool:
        await db_pool.close()
        logger.info("Database connection pool closed")

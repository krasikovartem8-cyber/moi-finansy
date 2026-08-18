# Мои финансы / My Finances

Приложение для управления личными финансами с AI-ассистентом, аналитикой и интеграцией с банками.

## 🚀 Быстрый старт

### ⚡ Запуск всего одной командой:

**Просто запустите скрипт `start-all.ps1` двойным кликом или через PowerShell:**

```powershell
.\start-all.ps1
```

Это автоматически запустит Backend и Frontend в отдельных окнах!

**👉 Подробнее:** **[docs/setup/КАК_ЗАПУСТИТЬ_ВСЕ.md](docs/setup/КАК_ЗАПУСТИТЬ_ВСЕ.md)**

---

## 📁 Структура проекта

```
диплом/
├── backend/                    # Backend API (FastAPI + PostgreSQL)
│   ├── server.py              # Основной файл сервера
│   ├── requirements.txt       # Python зависимости
│   ├── .env                   # Конфигурация (пароли, ключи)
│   ├── Procfile               # Для деплоя на Heroku
│   ├── runtime.txt            # Версия Python
│   │
│   ├── database/              # Работа с базой данных
│   │   ├── schema.sql         # Схема БД (3NF)
│   │   ├── apply_schema.py    # Скрипт применения схемы
│   │   └── migrations/        # Миграции БД
│   │       ├── migrate_to_3nf.sql
│   │       └── migrate_to_3nf.py
│   │
│   ├── integrations/          # Интеграции с внешними сервисами
│   │   ├── ai_agent.py        # AI агент с функциями
│   │   ├── openai_integration.py  # OpenAI API
│   │   └── bank_integration.py    # Банковские API
│   │
│   ├── utils/                 # Вспомогательные утилиты
│   │
│   └── tests/                 # Тесты
│       ├── test_db_connection.py
│       ├── test_openai.py
│       └── check_data.py
│
├── frontend/                   # Frontend (React)
│   ├── src/                   # Исходный код React
│   │   ├── pages/            # Страницы приложения
│   │   ├── components/       # Компоненты UI
│   │   ├── context/          # React Context (Auth)
│   │   ├── lib/              # Утилиты и API
│   │   └── hooks/            # Custom hooks
│   ├── public/               # Публичные файлы
│   ├── package.json          # Node.js зависимости
│   └── .env                  # Конфигурация
│
├── docs/                      # Документация
│   ├── setup/                # Инструкции по запуску
│   │   ├── START_HERE.md
│   │   ├── КАК_ЗАПУСТИТЬ_ВСЕ.md
│   │   └── ЗАПУСК_И_ПРОВЕРКА.md
│   ├── database/             # Документация БД
│   │   ├── ПРИМЕНИТЬ_3NF.md
│   │   └── КАСКАДНЫЕ_ОПЕРАЦИИ_3NF.md
│   ├── integrations/         # Настройка интеграций
│   │   ├── OPENAI_SETUP.md
│   │   ├── BANK_SETUP_GUIDE.md
│   │   └── BANK_API_SETUP.md
│   └── optimization/         # Оптимизация
│       └── ОПТИМИЗАЦИЯ.md
│
├── venv/                      # Python виртуальное окружение
├── start-all.ps1              # Скрипт запуска всего
└── README.md                  # Этот файл
```

## 📚 Документация

**👉 НАЧНИТЕ ЗДЕСЬ:** **[docs/setup/START_HERE.md](docs/setup/START_HERE.md)** - пошаговая инструкция по запуску

**Дополнительные инструкции:**
- **[docs/setup/КАК_ЗАПУСТИТЬ_ВСЕ.md](docs/setup/КАК_ЗАПУСТИТЬ_ВСЕ.md)** - автоматический запуск
- **[docs/integrations/OPENAI_SETUP.md](docs/integrations/OPENAI_SETUP.md)** - настройка OpenAI API
- **[docs/integrations/BANK_SETUP_GUIDE.md](docs/integrations/BANK_SETUP_GUIDE.md)** - настройка банковских API
- **[docs/database/ПРИМЕНИТЬ_3NF.md](docs/database/ПРИМЕНИТЬ_3NF.md)** - применение нормализации БД
- **[docs/optimization/ОПТИМИЗАЦИЯ.md](docs/optimization/ОПТИМИЗАЦИЯ.md)** - оптимизация производительности

## ⚙️ Требования

- Python 3.8+
- Node.js 16+
- PostgreSQL 12+
- Yarn или npm

## 🛠️ Установка и запуск

### 1. Настройка PostgreSQL

**Создание базы данных:**
```sql
CREATE DATABASE myfinances;
```

**Применение схемы (выберите один способ):**

**Способ 1: Python скрипт (рекомендуется)**
```powershell
cd backend/database
python apply_schema.py
```

**Способ 2: Через psql**
```bash
psql -U postgres -d myfinances -f backend/database/schema.sql
```

**Способ 3: Через pgAdmin**
1. Откройте pgAdmin
2. Создайте базу данных `myfinances`
3. Откройте Query Tool и выполните SQL из `backend/database/schema.sql`

### 2. Настройка Backend

1. **Создайте виртуальное окружение:**
```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
```

2. **Установите зависимости:**
```bash
pip install -r requirements.txt
```

3. **Настройте `.env` файл:**
```env
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=postgres
POSTGRES_PASSWORD=ваш_пароль
POSTGRES_DB=myfinances

CORS_ORIGINS=http://localhost:3000
JWT_SECRET_KEY=ваш_секретный_ключ
FRONTEND_URL=http://localhost:3000

# Опционально (для AI функций)
OPENAI_API_KEY=ваш_ключ_openai
OPENAI_MODEL=gpt-4o-mini
```

4. **Запустите сервер:**
```bash
uvicorn server:app --reload --port 8000
```

### 3. Настройка Frontend

1. **Установите зависимости:**
```bash
cd frontend
npm install --legacy-peer-deps
```

2. **Настройте `.env` файл:**
```env
REACT_APP_BACKEND_URL=http://localhost:8000
```

3. **Запустите приложение:**
```bash
npm start
```

## 🎯 Основные функции

- ✅ Управление транзакциями (доходы и расходы)
- ✅ Категории транзакций
- ✅ Цели накоплений с прогрессом
- ✅ Аналитика и красивые графики
- ✅ AI-ассистент (полный агент с функциями)
- ✅ Загрузка и распознавание чеков (PDF/фото)
- ✅ Интеграция с банками (Tinkoff, Sberbank)
- ✅ Уведомления

## 🏗️ Архитектура

### Backend
- **FastAPI** - современный веб-фреймворк
- **PostgreSQL** (asyncpg) - база данных
- **JWT** - аутентификация
- **BCrypt** - хеширование паролей
- **OpenAI API** - AI функции

### Frontend
- **React 19** - UI библиотека
- **React Router** - маршрутизация
- **Tailwind CSS** - стилизация
- **Radix UI** - компоненты
- **Recharts** - графики
- **Framer Motion** - анимации

### База данных
- **PostgreSQL** - реляционная БД
- **3NF** - нормализация до третьей нормальной формы
- **Каскадные операции** - автоматическое управление зависимостями
- **Индексы** - оптимизация запросов

## 📊 API Документация

После запуска backend, документация API доступна по адресу:
- **Swagger UI:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`

## 🔧 Решение проблем

### Ошибка подключения к БД
- Убедитесь, что PostgreSQL запущен
- Проверьте данные в `backend/.env`
- Убедитесь, что база данных `myfinances` создана

### CORS ошибки
- Проверьте `CORS_ORIGINS` в `backend/.env`
- Убедитесь, что frontend на порту 3000

### Порт занят
- Измените порт: `uvicorn server:app --port 8001`
- Обновите `REACT_APP_BACKEND_URL` в `frontend/.env`

## 📝 Лицензия

Этот проект создан для дипломной работы.
